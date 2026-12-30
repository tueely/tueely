/**
 * "Sign in with Google", with the authorization code flow and PKCE. The
 * site sends the browser to Google; Google sends it back with a code; the
 * Worker swaps the code for an ID token straight from Google's token
 * endpoint, over HTTPS, and reads whose account it is from that.
 *
 * What the round trip needs to remember (state, nonce, PKCE verifier, where
 * to go after) is in a short-lived cookie that only this site can set.
 */
import type { RouterContextProvider } from "react-router";
import { getTueely } from "./context.js";
import { base64url, fromBase64url, randomToken, safeEqual } from "./crypto.js";
import { cookieName, isTooMany, readCookie, safeNext, secureFlag, signInWay, signInWithGoogleAccount, staffSecrets, type GoogleAccount, type SignInProblem } from "./staff.js";

const COOKIE = "tueely_google";
const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const MAX_AGE = 600;

interface Pending {
  readonly state: string;
  readonly nonce: string;
  readonly verifier: string;
  readonly next: string;
  readonly at: number;
}

/** Where Google sends people back: the same page that sent them. */
function callbackUrl(request: Request): string {
  const url = new URL(request.url);
  return `${url.origin}${url.pathname}`;
}

/** Sends the browser to Google. Returns null when Google sign-in isn't set up. */
export async function startGoogleSignIn(context: Readonly<RouterContextProvider>, request: Request, next: string | null): Promise<Response | null> {
  const tueely = getTueely(context);
  const { googleClientId } = staffSecrets(tueely.env);
  if (signInWay(tueely, request) !== "google" || !googleClientId) return null;
  const pending: Pending = {
    state: randomToken(16),
    nonce: randomToken(16),
    verifier: randomToken(32),
    next: safeNext(next, tueely.site.href("core.admin")),
    at: Date.now(),
  };
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pending.verifier))));
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: callbackUrl(request),
    response_type: "code",
    scope: "openid email",
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  const value = base64url(new TextEncoder().encode(JSON.stringify(pending)));
  return new Response(null, { status: 302, headers: { Location: url.toString(), "Set-Cookie": cookie(request, value, MAX_AGE) } });
}

export type GoogleResult =
  | { readonly ok: true; readonly headers: Headers; readonly next: string }
  | { readonly ok: false; readonly problem: SignInProblem | "expired" | "failed"; readonly email?: string; readonly next: string };

/** Finishes the round trip when Google sends the browser back with ?code= and ?state=. */
export async function finishGoogleSignIn(context: Readonly<RouterContextProvider>, request: Request): Promise<GoogleResult> {
  const tueely = getTueely(context);
  const { googleClientId, googleClientSecret } = staffSecrets(tueely.env);
  const fallback = tueely.site.href("core.admin");
  if (!googleClientId || !googleClientSecret) return { ok: false, problem: "notSetUp", next: fallback };
  if (await isTooMany(tueely, request)) return { ok: false, problem: "tooMany", next: fallback };

  const pending = readPending(request);
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!pending || Date.now() - pending.at > MAX_AGE * 1000 || !state || !safeEqual(state, pending.state)) {
    return { ok: false, problem: "expired", next: fallback };
  }
  const next = safeNext(pending.next, fallback);
  if (!code) return { ok: false, problem: "failed", next };

  const response = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: googleClientId,
      client_secret: googleClientSecret,
      redirect_uri: callbackUrl(request),
      grant_type: "authorization_code",
      code_verifier: pending.verifier,
    }),
  });
  const tokens = response.ok ? ((await response.json()) as { id_token?: unknown }) : {};
  const account = typeof tokens.id_token === "string" ? googleAccount(tokens.id_token, googleClientId, pending.nonce) : null;
  if (!account) {
    if (!response.ok) console.error(`Google didn't take the sign-in's code (${response.status}): check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, and that ${callbackUrl(request)} is one of the client's redirect addresses.`);
    await isTooMany(tueely, request, { add: true });
    return { ok: false, problem: "failed", next };
  }
  const result = await signInWithGoogleAccount(tueely, request, account);
  if (!result.ok) {
    await isTooMany(tueely, request, { add: true });
    return { ok: false, problem: result.problem, email: account.email, next };
  }
  result.headers.append("Set-Cookie", cookie(request, "", 0));
  return { ok: true, headers: result.headers, next };
}

/**
 * The account in an ID token that came straight from Google's token endpoint
 * over HTTPS, which OpenID Connect allows in place of checking its
 * signature. Its claims are still checked: who issued it, for which app,
 * that it's current, that it answers this sign-in, and that Google
 * verified the address.
 */
export function googleAccount(idToken: string, clientId: string, nonce: string, now = Date.now()): GoogleAccount | null {
  const payload = idToken.split(".")[1];
  if (!payload) return null;
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as Record<string, unknown>;
  } catch {
    return null;
  }
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (typeof claims.iss !== "string" || !ISSUERS.has(claims.iss)) return null;
  if (!audience.includes(clientId)) return null;
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now) return null;
  if (claims.nonce !== nonce) return null;
  if (claims.email_verified !== true && claims.email_verified !== "true") return null;
  if (typeof claims.sub !== "string" || !claims.sub || typeof claims.email !== "string") return null;
  return { id: claims.sub, email: claims.email.toLowerCase() };
}

function readPending(request: Request): Pending | null {
  const value = readCookie(request, cookieName(request, COOKIE));
  if (!value) return null;
  try {
    const pending = JSON.parse(new TextDecoder().decode(fromBase64url(value))) as Partial<Pending> | null;
    const { state, nonce, verifier, next, at } = pending ?? {};
    if (typeof state !== "string" || typeof nonce !== "string" || typeof verifier !== "string" || typeof next !== "string" || typeof at !== "number") return null;
    return { state, nonce, verifier, next, at };
  } catch {
    return null;
  }
}

function cookie(request: Request, value: string, seconds: number): string {
  return `${cookieName(request, COOKIE)}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${secureFlag(request)}`;
}
