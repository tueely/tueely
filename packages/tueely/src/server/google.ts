/**
 * "Sign in with Google", with the authorization code flow and PKCE. The
 * site sends the browser to Google; Google sends it back with a code; the
 * Worker swaps the code for an ID token straight from Google's token
 * endpoint, over HTTPS, and reads the verified email from it.
 *
 * What the round trip needs to remember (state, nonce, PKCE verifier, where
 * to go after) is in a short-lived cookie signed with SESSION_SECRET.
 */
import type { RouterContextProvider } from "react-router";
import { getTueely } from "./context.js";
import { base64url, fromBase64url, hmac, randomToken, safeEqual } from "./crypto.js";
import { clientIp, isLimited, recordAttempt } from "./rate-limit.js";
import { safeNext, signInOptions, signInWithEmail, staffSecrets, type SignInResult } from "./staff.js";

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
  const secrets = staffSecrets(tueely.env);
  if (!signInOptions(tueely, request).google || !secrets.sessionSecret || !secrets.googleClientId) return null;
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
    client_id: secrets.googleClientId,
    redirect_uri: callbackUrl(request),
    response_type: "code",
    scope: "openid email profile",
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  const payload = base64url(new TextEncoder().encode(JSON.stringify(pending)));
  const signature = await hmac(secrets.sessionSecret, `google:${payload}`);
  const path = new URL(request.url).pathname;
  return new Response(null, {
    status: 302,
    headers: {
      Location: url.toString(),
      "Set-Cookie": `${COOKIE}=${payload}.${signature}; Path=${path}; Max-Age=${MAX_AGE}; HttpOnly; SameSite=Lax${secure(request)}`,
    },
  });
}

export type GoogleResult = (SignInResult & { readonly next: string }) | { readonly ok: false; readonly problem: "expired" | "failed" | "notStaff" | "tooMany" | "notSetUp"; readonly email?: string; readonly next: string };

/** Finishes the round trip when Google sends the browser back with ?code= and ?state=. */
export async function finishGoogleSignIn(context: Readonly<RouterContextProvider>, request: Request): Promise<GoogleResult> {
  const tueely = getTueely(context);
  const secrets = staffSecrets(tueely.env);
  const fallback = tueely.site.href("core.admin");
  if (!signInOptions(tueely, request).google || !secrets.sessionSecret || !secrets.googleClientId || !secrets.googleClientSecret) {
    return { ok: false, problem: "notSetUp", next: fallback };
  }
  const ip = clientIp(request);
  if (await isLimited(tueely.db, { bucket: "core.signIn", key: ip, limit: 10, windowMinutes: 15 })) return { ok: false, problem: "tooMany", next: fallback };

  const pending = await readPending(request, secrets.sessionSecret);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!pending || Date.now() - pending.at > MAX_AGE * 1000 || !state || !safeEqual(state, pending.state)) {
    return { ok: false, problem: "expired", next: fallback };
  }
  if (!code) return { ok: false, problem: "failed", next: pending.next };

  const response = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: secrets.googleClientId,
      client_secret: secrets.googleClientSecret,
      redirect_uri: callbackUrl(request),
      grant_type: "authorization_code",
      code_verifier: pending.verifier,
    }),
  });
  if (!response.ok) return { ok: false, problem: "failed", next: pending.next };
  const tokens = (await response.json()) as { id_token?: unknown };
  const email = typeof tokens.id_token === "string" ? verifiedEmail(tokens.id_token, secrets.googleClientId, pending.nonce) : null;
  if (!email) {
    await recordAttempt(tueely.db, { bucket: "core.signIn", key: ip });
    return { ok: false, problem: "failed", next: pending.next };
  }
  const result = await signInWithEmail(tueely, request, email);
  if (!result.ok) {
    await recordAttempt(tueely.db, { bucket: "core.signIn", key: ip });
    return { ok: false, problem: "notStaff", email, next: pending.next };
  }
  result.headers.append("Set-Cookie", `${COOKIE}=; Path=${url.pathname}; Max-Age=0; HttpOnly; SameSite=Lax${secure(request)}`);
  return { ...result, next: pending.next };
}

/**
 * The email in an ID token that came straight from Google's token endpoint
 * over HTTPS, which OpenID Connect allows in place of checking its
 * signature. Its claims are still checked: who issued it, for which app,
 * that it's current, that it answers this sign-in, and that Google
 * verified the email.
 */
export function verifiedEmail(idToken: string, clientId: string, nonce: string, now = Date.now()): string | null {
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
  return typeof claims.email === "string" ? claims.email.toLowerCase() : null;
}

async function readPending(request: Request, secret: string): Promise<Pending | null> {
  const cookie = (request.headers.get("Cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE}=`));
  const value = cookie?.slice(COOKIE.length + 1) ?? "";
  const [payload, signature] = value.split(".");
  if (!payload || !signature || !safeEqual(signature, await hmac(secret, `google:${payload}`))) return null;
  try {
    return JSON.parse(new TextDecoder().decode(fromBase64url(payload))) as Pending;
  } catch {
    return null;
  }
}

function secure(request: Request): string {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

