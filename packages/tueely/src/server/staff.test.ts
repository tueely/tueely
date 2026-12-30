import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../core/index.js";
import { rows, testContext, testDatabase } from "../testing/index.js";
import { sha256 } from "./crypto.js";
import type { Database } from "./database.js";
import { clientIp, overLimit, recentAttempts, recordAttempt } from "./rate-limit.js";
import {
  getStaff,
  isSameOrigin,
  publicName,
  requireStaff,
  safeNext,
  shortAddress,
  signInOnOwnComputer,
  signInWay,
  signInWithGoogleAccount,
  signOut,
  staffSecrets,
  type SignInResult,
} from "./staff.js";
import { siteEnv } from "../core/index.js";

const GOOGLE = { GOOGLE_CLIENT_ID: "client-id.example", GOOGLE_CLIENT_SECRET: "client-secret" };
const REAL = { ...GOOGLE, SITE_ENV: "prod", ADMIN_EMAILS: "owner@example.com" };
const TEST = { ...GOOGLE, SITE_ENV: "dev" };
const CONFIG: SiteConfig = { site: { name: "Demo" }, modules: [], admin: true };
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let db: Database;
let sqlite: DatabaseSync;

beforeEach(() => {
  ({ db, sqlite } = testDatabase());
});

/** A request to the site from one address, with the cookies a browser would send. */
function request(path = "/admin", { cookies = [], ip = "203.0.113.7", method = "GET", origin }: { cookies?: string[]; ip?: string; method?: string; origin?: string } = {}) {
  const headers = new Headers({ "CF-Connecting-IP": ip });
  if (cookies.length > 0) headers.set("Cookie", cookies.join("; "));
  if (origin) headers.set("Origin", origin);
  return new Request(`https://demo.example${path}`, { method, headers });
}

/** A new request's context. getStaff remembers its answer for one request only. */
function setUp(env: Record<string, unknown> = REAL, config: SiteConfig = CONFIG) {
  return testContext(config, { db, env });
}

/** Signs in with a Google account: its id is made from its address unless it's said. */
const signIn = (email: string, env?: Record<string, unknown>, id = `google-${email.toLowerCase()}`, config?: SiteConfig) => signInWithGoogleAccount(setUp(env, config).tueely, request(), { id, email });

/** The cookies a sign-in set, as the browser sends them back. */
function cookiesOf(result: SignInResult): string[] {
  if (!result.ok) throw new Error(`The sign-in failed: ${result.problem}`);
  return result.headers.getSetCookie().map((line) => line.split(";")[0] ?? "");
}
/** Who a page sees, for someone with these cookies. */
const whoIs = (cookies: string[], env?: Record<string, unknown>, config?: SiteConfig) => getStaff(setUp(env, config).context, request("/admin", { cookies }));

const addMember = (id: string, email: string, role = "staff", name = email) => sqlite.prepare("INSERT INTO core_staff (id, name, email, role) VALUES (?, ?, ?, ?)").run(id, name, email, role);
const team = () => rows(sqlite, "SELECT name, email, COALESCE(level, role) AS role, google_id FROM core_staff ORDER BY email");
const asked = () => rows(sqlite, "SELECT google_id, email FROM core_access_requests ORDER BY email");

describe("staffSecrets and siteEnv", () => {
  it("read what's there, and take nothing for granted", () => {
    expect(staffSecrets({ ADMIN_EMAILS: " Owner@Example.com ,second@example.com; not-an-email", GOOGLE_CLIENT_ID: "  ", GOOGLE_CLIENT_SECRET: 4 })).toEqual({
      adminEmails: ["owner@example.com", "second@example.com"],
      googleClientId: null,
      googleClientSecret: null,
    });
    expect(staffSecrets(GOOGLE)).toEqual({ adminEmails: [], googleClientId: "client-id.example", googleClientSecret: "client-secret" });
  });

  it("take a site that doesn't say which one it is for the real one", () => {
    expect([siteEnv({}), siteEnv({ SITE_ENV: "development" }), siteEnv({ SITE_ENV: "prod" }), siteEnv({ SITE_ENV: " DEV " })]).toEqual(["prod", "prod", "prod", "dev"]);
  });
});

describe("signing in on the real site", () => {
  it("lets in who ADMIN_EMAILS names, as an owner called by their address", async () => {
    const cookies = cookiesOf(await signIn("Owner@Example.com"));
    expect(await whoIs(cookies)).toMatchObject({ name: "owner@example.com", email: "owner@example.com", role: "owner" });
    expect(team()).toEqual([{ name: "owner@example.com", email: "owner@example.com", role: "named", google_id: "google-owner@example.com" }]);
    // Taken out of the secret, they aren't an owner any more, from the next thing they do.
    expect(await whoIs(cookies, { ...REAL, ADMIN_EMAILS: "someone@example.com" })).toBeNull();
    expect(await signIn("owner@example.com", { ...REAL, ADMIN_EMAILS: "someone@example.com" })).toEqual({ ok: false, problem: "notStaff" });
    expect(team()).toEqual([]);
  });

  it("lets in someone on the team by the address they were added with, whatever kind it is", async () => {
    addMember("m1", "riley@rocketmail.example");
    const cookies = cookiesOf(await signIn("Riley@Rocketmail.example"));
    expect(await whoIs(cookies)).toMatchObject({ id: "m1", role: "staff", name: "riley@rocketmail.example" });
    expect(team()).toEqual([{ name: "riley@rocketmail.example", email: "riley@rocketmail.example", role: "staff", google_id: "google-riley@rocketmail.example" }]);
  });

  it("doesn't let in anyone else, and remembers that they asked", async () => {
    expect(await signIn("stranger@example.com")).toEqual({ ok: false, problem: "notStaff" });
    expect(await signIn("stranger@example.com")).toEqual({ ok: false, problem: "notStaff" });
    expect(team()).toEqual([]);
    expect(asked()).toEqual([{ google_id: "google-stranger@example.com", email: "stranger@example.com" }]);
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_sessions")).toEqual([{ n: 0 }]);
  });

  it("forgets who asked a month ago, and keeps no more than two hundred", async () => {
    const add = sqlite.prepare("INSERT INTO core_access_requests (google_id, email, asked_at) VALUES (?, ?, ?)");
    add.run("old", "old@example.com", new Date(Date.now() - 31 * DAY).toISOString());
    for (let i = 0; i < 205; i++) add.run(`g${i}`, `p${i}@example.com`, new Date(Date.now() - (i + 1) * 60_000).toISOString());
    await signIn("stranger@example.com");
    const left = asked().map((entry) => entry.google_id);
    expect(left).toHaveLength(200);
    expect(left).toContain("google-stranger@example.com");
    expect(left).not.toContain("old");
  });

  it("knows people by their Google account, not by an address that changed hands", async () => {
    addMember("m1", "riley@example.com", "manager");
    await signIn("riley@example.com", REAL, "account-1");
    // Their address changes, and they're still them.
    expect(await whoIs(cookiesOf(await signIn("riley.cook@example.com", REAL, "account-1")))).toMatchObject({ id: "m1", role: "manager", email: "riley.cook@example.com", name: "riley.cook@example.com" });
    // Somebody else has an address of theirs now, and isn't them.
    expect(await signIn("riley.cook@example.com", REAL, "account-2")).toEqual({ ok: false, problem: "notStaff" });
    expect(asked()).toEqual([{ google_id: "account-2", email: "riley.cook@example.com" }]);
    expect(team()).toMatchObject([{ email: "riley.cook@example.com", google_id: "account-1" }]);
  });

  it("keeps a name someone chose when their address changes", async () => {
    addMember("m1", "riley@example.com", "staff", "Riley Cook");
    await signIn("riley@example.com", REAL, "account-1");
    await signIn("riley.cook@example.com", REAL, "account-1");
    expect(team()).toMatchObject([{ name: "Riley Cook", email: "riley.cook@example.com" }]);
  });

  it("follows the team page at once: a new role, a pause", async () => {
    addMember("m1", "riley@example.com");
    const cookies = cookiesOf(await signIn("riley@example.com"));
    sqlite.exec("UPDATE core_staff SET role = 'manager'");
    expect((await whoIs(cookies))?.permissions.has("core.settings")).toBe(true);
    sqlite.exec("UPDATE core_staff SET is_active = 0");
    expect(await whoIs(cookies)).toBeNull();
    expect(await signIn("riley@example.com")).toEqual({ ok: false, problem: "paused" });
  });

  it("never lets a pause or a role keep out who ADMIN_EMAILS names", async () => {
    addMember("m1", "owner@example.com", "staff");
    sqlite.exec("UPDATE core_staff SET is_active = 0");
    expect(await whoIs(cookiesOf(await signIn("owner@example.com")))).toMatchObject({ id: "m1", role: "owner" });
  });
});

describe("signing in on the test site", () => {
  it("makes anyone with a Google account an owner, called by their address", async () => {
    const cookies = cookiesOf(await signIn("visitor@example.com", TEST));
    // Others there can see it, so it's shortened.
    expect(await whoIs(cookies, TEST)).toMatchObject({ name: "vi…@example.com", email: "visitor@example.com", role: "owner" });
    expect(team()).toEqual([{ name: "visitor@example.com", email: "visitor@example.com", role: "anyone", google_id: "google-visitor@example.com" }]);
    expect(asked()).toEqual([]);
  });

  it("gives them nothing once it's closed, or in a copy of its database on the real site", async () => {
    const cookies = cookiesOf(await signIn("visitor@example.com", TEST));
    const closed: SiteConfig = { ...CONFIG, admin: { openTestSite: false } };
    expect(await whoIs(cookies, TEST, closed)).toBeNull();
    expect(await whoIs(cookies, REAL)).toBeNull();
    expect(await signIn("visitor@example.com", TEST, undefined, closed)).toEqual({ ok: false, problem: "notStaff" });
    expect(asked()).toHaveLength(1);
  });

  it("keeps the role someone was given there, to see the admin as they will", async () => {
    addMember("m1", "riley@example.com", "staff");
    expect(await whoIs(cookiesOf(await signIn("riley@example.com", TEST)), TEST)).toMatchObject({ id: "m1", role: "staff" });
  });

  it("forgets people who only had a look, two months after", async () => {
    await signIn("visitor@example.com", TEST);
    addMember("m1", "riley@example.com", "staff");
    sqlite.prepare("UPDATE core_staff SET last_seen_at = ?").run(new Date(Date.now() - 61 * DAY).toISOString());
    await signIn("another@example.com", TEST);
    expect(team().map((entry) => entry.email)).toEqual(["another@example.com", "riley@example.com"]);
  });
});

describe("on somebody's own computer", () => {
  const local = (env: Record<string, unknown>, url = "http://localhost:5173/admin/sign-in", mode = "production") => {
    const { context, tueely } = testContext(CONFIG, { db, env, mode });
    const asking = new Request(url);
    return { way: signInWay(tueely, asking), signIn: (typed: string) => signInOnOwnComputer(context, asking, typed) };
  };

  it("any address signs in while Google isn't set up, and gets what it would get with Google", async () => {
    const test = local({ SITE_ENV: "dev", LOCAL_SIGN_IN: "yes" });
    expect(test.way).toBe("local");
    const result = await test.signIn(" Someone@Example.com ");
    expect(result.ok && result.headers.get("Set-Cookie")).toMatch(/^tueely_session=[\w-]+; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/);
    expect(await test.signIn("not an address")).toEqual({ ok: false, problem: "badEmail" });
    const real = local({ SITE_ENV: "prod", LOCAL_SIGN_IN: "yes", ADMIN_EMAILS: "owner@example.com" });
    expect(await real.signIn("someone@example.com")).toEqual({ ok: false, problem: "notStaff" });
    expect((await real.signIn("owner@example.com")).ok).toBe(true);
  });

  it("makes the first to sign in on a real site without a team its owner, and nobody after", async () => {
    const real = local({ SITE_ENV: "prod", LOCAL_SIGN_IN: "yes" });
    expect((await real.signIn("first@example.com")).ok).toBe(true);
    expect(await real.signIn("second@example.com")).toEqual({ ok: false, problem: "notStaff" });
    expect(team()).toMatchObject([{ email: "first@example.com", role: "owner" }]);
    // Online there's no such thing: ADMIN_EMAILS says who the owners are.
    sqlite.exec("DELETE FROM core_staff");
    expect(await signIn("first@example.com", REAL)).toEqual({ ok: false, problem: "notStaff" });
  });

  it("is the only place where that works", async () => {
    // Online, whatever the secrets say.
    const online = local({ SITE_ENV: "dev", LOCAL_SIGN_IN: "yes" }, "https://demo.example/admin/sign-in");
    expect(online.way).toBeNull();
    expect(await online.signIn("someone@example.com")).toEqual({ ok: false, problem: "notSetUp" });
    // A built site on a computer that doesn't ask for it.
    expect(local({ SITE_ENV: "dev" }).way).toBeNull();
    expect(local({ SITE_ENV: "dev" }, undefined, "development").way).toBe("local");
    // With Google set up, it's Google there as well.
    expect(local({ ...TEST, LOCAL_SIGN_IN: "yes" }).way).toBe("google");
    expect(await local({ ...TEST, LOCAL_SIGN_IN: "yes" }).signIn("someone@example.com")).toEqual({ ok: false, problem: "notSetUp" });
  });

  it("becomes their Google account's once Google is set up", async () => {
    await local({ SITE_ENV: "dev", LOCAL_SIGN_IN: "yes" }).signIn("visitor@example.com");
    addMember("m1", "riley@example.com");
    sqlite.exec("UPDATE core_staff SET google_id = 'local:riley@example.com' WHERE id = 'm1'");
    expect((await signIn("riley@example.com", REAL)).ok).toBe(true);
    expect(team()).toMatchObject([{ google_id: "google-riley@example.com" }, { google_id: "local:visitor@example.com" }]);
  });
});

describe("sessions", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("are in a cookie only this site can set, and the database keeps only the token's hash", async () => {
    const result = await signIn("owner@example.com");
    const cookies = cookiesOf(result);
    expect(cookies).toEqual([expect.stringMatching(/^__Host-tueely_session=[\w-]{40,}$/)]);
    expect(result.ok && result.headers.get("Set-Cookie")).toBe(`${cookies[0]}; Path=/; Max-Age=${30 * 24 * 3600}; HttpOnly; SameSite=Lax; Secure`);
    expect(rows(sqlite, "SELECT id, method FROM core_sessions")).toEqual([{ id: await sha256(cookies[0]?.split("=")[1] ?? ""), method: "google" }]);
  });

  it("end thirty days after their last use, and use keeps them going", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.parse("2026-12-22T09:00:00.000Z");
    vi.setSystemTime(start);
    const idle = cookiesOf(await signIn("owner@example.com"));
    const used = cookiesOf(await signIn("owner@example.com"));

    vi.setSystemTime(start + 29 * DAY);
    const later = setUp();
    expect(await getStaff(later.context, request("/admin", { cookies: used }))).not.toBeNull();
    await Promise.all(later.waited);

    vi.setSystemTime(start + 30 * DAY + 60_000);
    expect(await whoIs(idle)).toBeNull();
    expect(await whoIs(used)).not.toBeNull();
  });

  it("end when the person signs out, and the cookie is cleared", async () => {
    const cookies = cookiesOf(await signIn("owner@example.com"));
    const headers = await signOut(setUp().context, request("/admin/sign-out", { cookies, method: "POST", origin: "https://demo.example" }));
    expect(headers.get("Set-Cookie")).toBe("__Host-tueely_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure");
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_sessions")).toEqual([{ n: 0 }]);
    expect(await whoIs(cookies)).toBeNull();
  });

  it("aren't found from a made-up or overlong cookie, nor from before everybody signed in with Google", async () => {
    expect(await whoIs(["__Host-tueely_session=made-up"])).toBeNull();
    expect(await whoIs([`__Host-tueely_session=${"a".repeat(101)}`])).toBeNull();
    const cookies = cookiesOf(await signIn("owner@example.com"));
    sqlite.exec("UPDATE core_sessions SET method = 'pin'");
    expect(await whoIs(cookies)).toBeNull();
  });
});

describe("requireStaff", () => {
  it("sends someone signed out to sign in, and back to the page after", async () => {
    const answer = await requireStaff(setUp().context, request("/admin/settings?tab=hours")).catch((thrown: unknown) => thrown);
    expect(answer).toBeInstanceOf(Response);
    expect((answer as Response).status).toBe(302);
    expect((answer as Response).headers.get("Location")).toBe("/admin/sign-in?next=%2Fadmin%2Fsettings%3Ftab%3Dhours");
  });

  it("comes back to the page, not to its data, for someone who pressed a link to the admin", async () => {
    const goes = async (path: string) => {
      const answer = await requireStaff(setUp().context, request(path)).catch((error: unknown) => error);
      return new URL((answer as Response).headers.get("Location") ?? "", "https://demo.example").searchParams.get("next");
    };
    expect(await goes("/admin.data")).toBe("/admin");
    expect(await goes("/admin/orders.data?view=all&_routes=ordering.board")).toBe("/admin/orders?view=all");
  });

  it("refuses, with 403, someone without the permission, and a form sent from another site", async () => {
    addMember("m1", "morgan@example.com", "manager");
    const cookies = cookiesOf(await signIn("morgan@example.com"));
    await expect(requireStaff(setUp().context, request("/admin/team", { cookies }), "core.team")).rejects.toHaveProperty("status", 403);
    expect((await requireStaff(setUp().context, request("/admin/settings", { cookies }), "core.settings")).role).toBe("manager");
    const post = (origin: string) => request("/admin/settings", { cookies, method: "POST", origin });
    await expect(requireStaff(setUp().context, post("https://elsewhere.example"), "core.settings")).rejects.toHaveProperty("status", 403);
    expect((await requireStaff(setUp().context, post("https://demo.example"), "core.settings")).role).toBe("manager");
  });

  it("answers 404 on a site without the admin", async () => {
    await expect(requireStaff(setUp(REAL, { site: { name: "Demo" }, modules: [] }).context, request())).rejects.toHaveProperty("status", 404);
  });
});

describe("rate limits", () => {
  const limit = { bucket: "test.form", key: "203.0.113.7", limit: 2, windowMinutes: 15 };
  const start = Date.parse("2026-12-22T12:00:00.000Z");

  it("count attempts in a window that moves on", async () => {
    expect(await overLimit(db, limit, start)).toBe(false);
    expect(await overLimit(db, limit, start + 1000)).toBe(false);
    expect(await overLimit(db, limit, start + 2000)).toBe(true);
    // Being turned away isn't counted, so the limit lifts 15 minutes after the last attempt that was.
    expect(await recentAttempts(db, limit, start + 3000)).toBe(2);
    expect(await overLimit(db, { ...limit, key: "198.51.100.4" }, start + 3000)).toBe(false);
    expect(await overLimit(db, limit, start + 15 * 60_000 + 1500)).toBe(false);
  });

  it("drop a bucket's attempts older than two days as new ones come in", async () => {
    await recordAttempt(db, { bucket: "test.form", key: "a" }, start);
    await recordAttempt(db, { bucket: "other.form", key: "a" }, start);
    await recordAttempt(db, { bucket: "test.form", key: "b" }, start + 3 * DAY);
    expect(rows(sqlite, "SELECT bucket, key FROM core_rate_events ORDER BY bucket, key")).toEqual([
      { bucket: "other.form", key: "a" },
      { bucket: "test.form", key: "b" },
    ]);
  });

  it("read the visitor's address from Cloudflare", () => {
    expect(clientIp(request())).toBe("203.0.113.7");
    expect(clientIp(new Request("https://demo.example/"))).toBe("unknown");
  });
});

describe("guards", () => {
  it("safeNext keeps the page after sign-in on this site", () => {
    expect(safeNext("/admin/orders?view=all", "/admin")).toBe("/admin/orders?view=all");
    // An address like this was kept by a sign-in page that was open before.
    expect(safeNext("/admin.data", "/admin")).toBe("/admin");
    expect(safeNext("/admin/orders.data?view=all&_routes=ordering.board#paid", "/admin")).toBe("/admin/orders?view=all");
    expect(safeNext("/admin/files?name=list.data", "/admin")).toBe("/admin/files?name=list.data");
    for (const next of [null, "", "admin", "//elsewhere.example/x", "/\\elsewhere.example", "https://elsewhere.example/"]) expect(safeNext(next, "/admin")).toBe("/admin");
    // What a browser makes of these is another site as well.
    for (const next of ["/\t/elsewhere.example", "/\n/elsewhere.example", "/\r\\elsewhere.example", "/.//elsewhere.example/a.data"]) expect(safeNext(next, "/admin")).toBe("/admin");
  });

  it("isSameOrigin trusts the browser's Origin, or Sec-Fetch-Site without one", () => {
    const post = (headers: Record<string, string>) => new Request("https://demo.example/admin", { method: "POST", headers });
    expect(isSameOrigin(post({ Origin: "https://demo.example" }))).toBe(true);
    expect(isSameOrigin(post({ Origin: "https://elsewhere.example" }))).toBe(false);
    expect(isSameOrigin(post({ Origin: "null" }))).toBe(false);
    expect(isSameOrigin(post({ "Sec-Fetch-Site": "cross-site" }))).toBe(false);
    expect(isSameOrigin(post({ "Sec-Fetch-Site": "same-origin" }))).toBe(true);
  });

  it("never shows an address to a visitor, nor all of one to a stranger on the test site", () => {
    expect([publicName("Riley Cook"), publicName("riley@example.com"), publicName(null)]).toEqual(["Riley Cook", "", ""]);
    expect([shortAddress("riley@example.com"), shortAddress("al@example.com"), shortAddress("a@example.com")]).toEqual(["ri…@example.com", "a…@example.com", "a…@example.com"]);
  });
});
