import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../core/index.js";
import { rows, testContext, testDatabase } from "../testing/index.js";
import type { Database } from "./database.js";
import { finishGoogleSignIn, googleAccount, startGoogleSignIn } from "./google.js";

const ENV = { GOOGLE_CLIENT_ID: "client-id.example", GOOGLE_CLIENT_SECRET: "client-secret", SITE_ENV: "prod", ADMIN_EMAILS: "owner@rocketmail.example" };
const CONFIG: SiteConfig = { site: { name: "Demo" }, modules: [], admin: true };
const PAGE = "https://demo.example/admin/auth/google";

let db: Database;
let sqlite: DatabaseSync;
beforeEach(() => {
  ({ db, sqlite } = testDatabase());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const context = (env: Record<string, unknown> = ENV) => testContext(CONFIG, { db, env }).context;
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (claims: Record<string, unknown>) => `${encode({ alg: "RS256" })}.${encode(claims)}.signature`;
const claims = (nonce: string, more: Record<string, unknown> = {}) => ({
  iss: "https://accounts.google.com",
  aud: "client-id.example",
  sub: "1234567890",
  email: "Owner@Rocketmail.example",
  email_verified: true,
  nonce,
  exp: Math.floor(Date.now() / 1000) + 600,
  ...more,
});

/** Presses the button: where Google is asked to go, and the cookie to come back with. */
async function leave(next: string | null = "/admin/hours") {
  const answer = await startGoogleSignIn(context(), new Request(PAGE), next);
  const asked = new URL(answer?.headers.get("Location") ?? "").searchParams;
  return { asked, cookie: answer?.headers.get("Set-Cookie") ?? "", state: asked.get("state") ?? "", nonce: asked.get("nonce") ?? "" };
}
/** Comes back from Google with a code, or whatever else is in the address. */
const comeBack = (query: Record<string, string>, cookie: string, env?: Record<string, unknown>) =>
  finishGoogleSignIn(context(env), new Request(`${PAGE}?${new URLSearchParams(query).toString()}`, { headers: { Cookie: cookie.split(";")[0] ?? "" } }));
/** Google's answer to the code, and what it was asked. */
function google(answer: () => Response) {
  const asked: URLSearchParams[] = [];
  vi.stubGlobal("fetch", async (url: string, init: { body: URLSearchParams }) => {
    expect(url).toBe("https://oauth2.googleapis.com/token");
    asked.push(init.body);
    return answer();
  });
  return asked;
}

describe("signing in with Google", () => {
  it("asks Google who it is and for nothing else, and lets whoever it is choose the account", async () => {
    const { asked, cookie } = await leave();
    expect(Object.fromEntries(asked)).toMatchObject({ client_id: "client-id.example", redirect_uri: PAGE, response_type: "code", scope: "openid email", prompt: "select_account", code_challenge_method: "S256" });
    expect(cookie).toMatch(/^__Host-tueely_google=[\w-]+; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/);
  });

  it("signs in the account Google gives back, and goes on to the page they wanted", async () => {
    const { cookie, state, nonce, asked } = await leave();
    const sent = google(() => Response.json({ id_token: token(claims(nonce)) }));
    const result = await comeBack({ code: "the-code", state }, cookie);
    expect(result).toMatchObject({ ok: true, next: "/admin/hours" });
    expect(result.ok && result.headers.getSetCookie().map((line) => line.split("=")[0])).toEqual(["__Host-tueely_session", "__Host-tueely_google"]);
    expect(rows(sqlite, "SELECT email, google_id FROM core_staff")).toEqual([{ email: "owner@rocketmail.example", google_id: "1234567890" }]);
    // The code is of no use to anyone without the other half of what Google was shown.
    const verifier = sent[0]?.get("code_verifier") ?? "";
    expect(Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))).toString("base64url")).toBe(asked.get("code_challenge"));
    expect(sent[0]?.get("client_secret")).toBe("client-secret");
  });

  it("says who it was when they aren't on the team", async () => {
    const { cookie, state, nonce } = await leave();
    google(() => Response.json({ id_token: token(claims(nonce, { sub: "42", email: "stranger@example.com" })) }));
    expect(await comeBack({ code: "the-code", state }, cookie)).toEqual({ ok: false, problem: "notStaff", email: "stranger@example.com", next: "/admin/hours" });
    expect(rows(sqlite, "SELECT email FROM core_access_requests")).toEqual([{ email: "stranger@example.com" }]);
  });

  it("takes only an answer to its own question, and doesn't ask Google otherwise", async () => {
    const { cookie, state } = await leave();
    const sent = google(() => Response.json({}));
    expect(await comeBack({ code: "the-code", state: "another" }, cookie)).toMatchObject({ ok: false, problem: "expired" });
    expect(await comeBack({ code: "the-code", state }, "")).toMatchObject({ ok: false, problem: "expired" });
    expect(await comeBack({ code: "the-code", state }, "__Host-tueely_google=nonsense")).toMatchObject({ ok: false, problem: "expired" });
    // They pressed Cancel on Google's page.
    expect(await comeBack({ error: "access_denied", state }, cookie)).toEqual({ ok: false, problem: "failed", next: "/admin/hours" });
    expect(sent).toEqual([]);
  });

  it("says in the log what to look at when Google refuses the site itself", async () => {
    const { cookie, state } = await leave();
    google(() => new Response("{}", { status: 401 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await comeBack({ code: "the-code", state }, cookie)).toMatchObject({ ok: false, problem: "failed" });
    expect(log).toHaveBeenCalledWith(expect.stringContaining(PAGE));
  });

  it("goes nowhere outside the site afterwards, and isn't there without its secrets", async () => {
    const { cookie, state, nonce } = await leave("https://elsewhere.example/");
    google(() => Response.json({ id_token: token(claims(nonce)) }));
    expect(await comeBack({ code: "the-code", state }, cookie)).toMatchObject({ ok: true, next: "/admin" });
    expect(await startGoogleSignIn(context({ GOOGLE_CLIENT_ID: "only-half" }), new Request(PAGE), null)).toBeNull();
  });
});

describe("googleAccount", () => {
  const read = (more: Record<string, unknown>) => googleAccount(token(claims("n1", more)), "client-id.example", "n1");

  it("reads whose account it is", () => {
    expect(read({})).toEqual({ id: "1234567890", email: "owner@rocketmail.example" });
  });

  it("takes nothing that isn't Google's current answer to this site about a checked address", () => {
    expect(read({ iss: "https://elsewhere.example" })).toBeNull();
    expect(read({ aud: "another-site" })).toBeNull();
    expect(read({ nonce: "n2" })).toBeNull();
    expect(read({ exp: Math.floor(Date.now() / 1000) - 5 })).toBeNull();
    expect(read({ email_verified: false })).toBeNull();
    expect(read({ sub: "" })).toBeNull();
    expect(googleAccount("not-a-token", "client-id.example", "n1")).toBeNull();
    expect(googleAccount("a.b.c", "client-id.example", "n1")).toBeNull();
  });
});
