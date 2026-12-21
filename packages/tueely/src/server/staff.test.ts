import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../core/index.js";
import { rows, testContext, testDatabase } from "../testing/index.js";
import { sha256 } from "./crypto.js";
import type { Database } from "./database.js";
import { clientIp, overLimit, recentAttempts, recordAttempt } from "./rate-limit.js";
import {
  approveWithPin,
  getStaff,
  isSameOrigin,
  isWeakPin,
  pinHash,
  requireStaff,
  safeNext,
  signInWithCode,
  signInWithPin,
  signOut,
  staffSecrets,
  type SignInResult,
} from "./staff.js";

const SECRET = "test-session-secret-0123456789abcdef";
const ENV = { SESSION_SECRET: SECRET, OWNER_PIN: "4826", ADMIN_ACCESS_CODE: "front-desk-2026" };
const CONFIG: SiteConfig = { site: { name: "Demo" }, modules: [], admin: { signIn: ["code", "pin"] } };
const HOUR = 3_600_000;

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
function setUp(config: SiteConfig = CONFIG, env: Record<string, unknown> = ENV) {
  return testContext(config, { db, env });
}

/** The cookies a sign-in set, as the browser sends them back. */
function cookiesOf(result: SignInResult): string[] {
  if (!result.ok) throw new Error(`The sign-in failed: ${result.problem}`);
  return result.headers.getSetCookie().map((line) => line.split(";")[0] ?? "");
}

async function addMember(id: string, name: string, role: string, pin: string) {
  sqlite.prepare("INSERT INTO core_staff (id, name, role, pin_hash) VALUES (?, ?, ?, ?)").run(id, name, role, await pinHash(SECRET, pin));
}

describe("staffSecrets", () => {
  it("keeps only secrets strong enough to use", () => {
    expect(staffSecrets({ SESSION_SECRET: "too-short", ADMIN_ACCESS_CODE: "1234567", OWNER_PIN: "12a4", ADMIN_EMAILS: " Owner@Example.com , not-an-email" })).toEqual({
      sessionSecret: null,
      adminEmails: ["owner@example.com"],
      googleClientId: null,
      googleClientSecret: null,
      accessCode: null,
      ownerPin: null,
    });
    const secrets = staffSecrets({ ...ENV, OWNER_PIN: " 4826 " });
    expect([secrets.sessionSecret, secrets.accessCode, secrets.ownerPin]).toEqual([SECRET, "front-desk-2026", "4826"]);
  });
});

describe("signing in with the access code", () => {
  it("signs in with the config's code role, and the database keeps only the token's hash", async () => {
    const result = await signInWithCode(setUp().context, request("/admin/sign-in"), " front-desk-2026 ");
    const cookies = cookiesOf(result);
    expect(cookies).toEqual([expect.stringMatching(/^__Host-tueely_session=[\w-]{40,}$/)]);
    expect(result.ok && result.headers.get("Set-Cookie")).toBe(`${cookies[0]}; Path=/; Max-Age=${30 * 24 * 3600}; HttpOnly; SameSite=Lax; Secure`);
    const token = cookies[0]?.split("=")[1] ?? "";
    expect(rows(sqlite, "SELECT id, method FROM core_sessions")).toEqual([{ id: await sha256(token), method: "code" }]);

    const staff = await getStaff(setUp().context, request("/admin", { cookies }));
    expect(staff).toMatchObject({ id: null, role: "manager", method: "code" });
    expect(staff?.permissions.has("core.settings")).toBe(true);
    expect(staff?.permissions.has("core.team")).toBe(false);
  });

  it("counts wrong codes, and turns an address away after ten, the right code included", async () => {
    for (let i = 0; i < 10; i++) expect(await signInWithCode(setUp().context, request(), "wrong-code-1")).toEqual({ ok: false, problem: "wrong" });
    expect(await signInWithCode(setUp().context, request(), "front-desk-2026")).toEqual({ ok: false, problem: "tooMany" });
    expect((await signInWithCode(setUp().context, request("/admin", { ip: "198.51.100.4" }), "front-desk-2026")).ok).toBe(true);
  });

  it("pauses the code for everyone after thirty wrong tries in a day", async () => {
    for (let i = 0; i < 30; i++) await recordAttempt(db, { bucket: "core.code", key: "all" });
    expect(await signInWithCode(setUp().context, request(), "front-desk-2026")).toEqual({ ok: false, problem: "paused" });
  });

  it("ends the sessions of a code that's been changed, or a way in the config no longer has", async () => {
    const cookies = cookiesOf(await signInWithCode(setUp().context, request(), "front-desk-2026"));
    expect(await getStaff(setUp(CONFIG, { ...ENV, ADMIN_ACCESS_CODE: "new-desk-code-2027" }).context, request("/admin", { cookies }))).toBeNull();
    expect(await getStaff(setUp({ ...CONFIG, admin: { signIn: ["pin"] } }).context, request("/admin", { cookies }))).toBeNull();
    expect(await getStaff(setUp().context, request("/admin", { cookies }))).not.toBeNull();
  });

  it("isn't there when the config leaves it out or its secrets are missing", async () => {
    expect(await signInWithCode(setUp({ ...CONFIG, admin: { signIn: ["pin"] } }).context, request(), "front-desk-2026")).toEqual({ ok: false, problem: "notSetUp" });
    expect(await signInWithCode(setUp(CONFIG, { ADMIN_ACCESS_CODE: "front-desk-2026" }).context, request(), "front-desk-2026")).toEqual({ ok: false, problem: "notSetUp" });
  });
});

describe("signing in with a PIN", () => {
  it("knows the owner's PIN and each team member's, for twelve hours", async () => {
    await addMember("m1", "Riley Cook", "staff", "2468");
    const owner = await signInWithPin(setUp().context, request(), "4826");
    expect(owner.ok && owner.headers.get("Set-Cookie")).toContain(`Max-Age=${12 * 3600};`);
    expect(await getStaff(setUp().context, request("/admin", { cookies: cookiesOf(owner) }))).toMatchObject({ id: null, name: "Owner", role: "owner", method: "pin" });

    const riley = await getStaff(setUp().context, request("/admin", { cookies: cookiesOf(await signInWithPin(setUp().context, request(), " 2468 ")) }));
    expect(riley).toMatchObject({ id: "m1", name: "Riley Cook", role: "staff", method: "pin" });
    expect(riley?.permissions.has("core.settings")).toBe(false);
    expect(rows(sqlite, "SELECT last_seen_at IS NOT NULL AS seen FROM core_staff")).toEqual([{ seen: 1 }]);
  });

  it("follows the team page at once: a new role, a pause", async () => {
    await addMember("m1", "Riley Cook", "staff", "2468");
    const cookies = cookiesOf(await signInWithPin(setUp().context, request(), "2468"));
    sqlite.exec("UPDATE core_staff SET role = 'manager'");
    expect((await getStaff(setUp().context, request("/admin", { cookies })))?.permissions.has("core.settings")).toBe(true);
    sqlite.exec("UPDATE core_staff SET is_active = 0");
    expect(await getStaff(setUp().context, request("/admin", { cookies }))).toBeNull();
    expect(await signInWithPin(setUp().context, request(), "2468")).toEqual({ ok: false, problem: "wrongPin" });
  });

  it("ends the owner's PIN sessions when OWNER_PIN changes, and needs team PINs set again after a new SESSION_SECRET", async () => {
    await addMember("m1", "Riley Cook", "staff", "2468");
    const cookies = cookiesOf(await signInWithPin(setUp().context, request(), "4826"));
    expect(await getStaff(setUp(CONFIG, { ...ENV, OWNER_PIN: "5937" }).context, request("/admin", { cookies }))).toBeNull();
    const newSecret = { ...ENV, SESSION_SECRET: "another-session-secret-0123456789ab" };
    expect(await signInWithPin(setUp(CONFIG, newSecret).context, request(), "2468")).toEqual({ ok: false, problem: "wrongPin" });
  });

  it("turns an address away after eight wrong PINs, the right one included", async () => {
    for (const pin of ["1111", "12", "abcd", "0000", "9999", "5555", "1212", "3333"]) {
      expect(await signInWithPin(setUp().context, request(), pin)).toEqual({ ok: false, problem: "wrongPin" });
    }
    expect(await signInWithPin(setUp().context, request(), "4826")).toEqual({ ok: false, problem: "tooMany" });
  });

  it("pauses PINs after forty wrong ones in a day, except on a device someone trusted", async () => {
    const cookies = cookiesOf(await signInWithPin(setUp().context, request(), "4826", { trust: true }));
    const device = cookies.filter((cookie) => cookie.startsWith("tueely_device="));
    expect(device).toHaveLength(1);
    for (let i = 0; i < 40; i++) await recordAttempt(db, { bucket: "core.pin", key: "all" });
    expect(await signInWithPin(setUp().context, request("/admin", { ip: "198.51.100.9" }), "4826")).toEqual({ ok: false, problem: "paused" });
    expect((await signInWithPin(setUp().context, request("/admin", { ip: "198.51.100.9", cookies: device }), "4826")).ok).toBe(true);
  });

  it("isn't there without a SESSION_SECRET to key the PINs with", async () => {
    expect(await signInWithPin(setUp(CONFIG, { OWNER_PIN: "4826" }).context, request(), "4826")).toEqual({ ok: false, problem: "notSetUp" });
  });
});

describe("sessions", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("end twelve hours after a PIN session's last use, and use keeps them going", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.parse("2026-12-22T09:00:00.000Z");
    vi.setSystemTime(start);
    const idle = cookiesOf(await signInWithPin(setUp().context, request(), "4826"));
    const used = cookiesOf(await signInWithPin(setUp().context, request(), "4826"));

    vi.setSystemTime(start + 11 * HOUR);
    const later = setUp();
    expect(await getStaff(later.context, request("/admin", { cookies: used }))).not.toBeNull();
    await Promise.all(later.waited);

    vi.setSystemTime(start + 12 * HOUR + 60_000);
    expect(await getStaff(setUp().context, request("/admin", { cookies: idle }))).toBeNull();
    expect(await getStaff(setUp().context, request("/admin", { cookies: used }))).not.toBeNull();
  });

  it("end when the person signs out, and the cookie is cleared", async () => {
    const cookies = cookiesOf(await signInWithPin(setUp().context, request(), "4826"));
    const headers = await signOut(setUp().context, request("/admin/sign-out", { cookies, method: "POST", origin: "https://demo.example" }));
    expect(headers.get("Set-Cookie")).toBe("__Host-tueely_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure");
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_sessions")).toEqual([{ n: 0 }]);
    expect(await getStaff(setUp().context, request("/admin", { cookies }))).toBeNull();
  });

  it("aren't found from a made-up or overlong cookie", async () => {
    expect(await getStaff(setUp().context, request("/admin", { cookies: ["__Host-tueely_session=made-up"] }))).toBeNull();
    expect(await getStaff(setUp().context, request("/admin", { cookies: [`__Host-tueely_session=${"a".repeat(101)}`] }))).toBeNull();
  });

  it("use a plain, insecure cookie on http, for development", async () => {
    const result = await signInWithPin(setUp().context, new Request("http://localhost:5173/admin/sign-in"), "4826");
    expect(result.ok && result.headers.get("Set-Cookie")).toMatch(/^tueely_session=[\w-]+; Path=\/; Max-Age=43200; HttpOnly; SameSite=Lax$/);
  });
});

describe("requireStaff", () => {
  it("sends someone signed out to sign in, and back to the page after", async () => {
    const answer = await requireStaff(setUp().context, request("/admin/settings?tab=hours")).catch((thrown: unknown) => thrown);
    expect(answer).toBeInstanceOf(Response);
    expect((answer as Response).status).toBe(302);
    expect((answer as Response).headers.get("Location")).toBe("/admin/sign-in?next=%2Fadmin%2Fsettings%3Ftab%3Dhours");
  });

  it("refuses, with 403, someone without the permission, and a form sent from another site", async () => {
    const cookies = cookiesOf(await signInWithCode(setUp().context, request(), "front-desk-2026"));
    await expect(requireStaff(setUp().context, request("/admin/team", { cookies }), "core.team")).rejects.toHaveProperty("status", 403);
    expect((await requireStaff(setUp().context, request("/admin/settings", { cookies }), "core.settings")).role).toBe("manager");
    const post = (origin: string) => request("/admin/settings", { cookies, method: "POST", origin });
    await expect(requireStaff(setUp().context, post("https://elsewhere.example"), "core.settings")).rejects.toHaveProperty("status", 403);
    expect((await requireStaff(setUp().context, post("https://demo.example"), "core.settings")).role).toBe("manager");
  });

  it("answers 404 on a site without the admin", async () => {
    await expect(requireStaff(setUp({ site: { name: "Demo" }, modules: [] }).context, request())).rejects.toHaveProperty("status", 404);
  });
});

describe("approveWithPin", () => {
  it("lets someone whose role has the permission approve one thing, without signing in", async () => {
    await addMember("m1", "Riley Cook", "staff", "2468");
    await addMember("m2", "Morgan Lee", "manager", "3579");
    const { tueely } = setUp();
    expect(await approveWithPin(tueely, request(), "3579", "core.settings")).toEqual({ ok: true, name: "Morgan Lee", staffId: "m2" });
    expect(await approveWithPin(tueely, request(), "4826", "core.team")).toEqual({ ok: true, name: "Owner", staffId: null });
    expect(await approveWithPin(tueely, request(), "2468", "core.settings")).toEqual({ ok: false, problem: "notAllowed" });
    expect(await approveWithPin(tueely, request(), "9999", "core.settings")).toEqual({ ok: false, problem: "wrongPin" });
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_sessions")).toEqual([{ n: 0 }]);
    expect(await recentAttempts(db, { bucket: "core.signIn", key: "203.0.113.7", windowMinutes: 15 })).toBe(1);
  });

  it("follows what the owner chose for each role", async () => {
    await addMember("m1", "Riley Cook", "staff", "2468");
    const { tueely } = setUp();
    await tueely.settings.set("core.permissions", { staff: ["core.settings"] });
    expect(await approveWithPin(setUp().tueely, request(), "2468", "core.settings")).toEqual({ ok: true, name: "Riley Cook", staffId: "m1" });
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
    await recordAttempt(db, { bucket: "test.form", key: "b" }, start + 3 * 24 * HOUR);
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
  it("isWeakPin turns down repeats, runs and well-known PINs", () => {
    for (const pin of ["0000", "7777", "1234", "6789", "8901", "9876", "3210", "2580", "4321"]) expect(isWeakPin(pin)).toBe(true);
    for (const pin of ["4826", "2468", "1357", "90210"]) expect(isWeakPin(pin)).toBe(false);
  });

  it("safeNext keeps the page after sign-in on this site", () => {
    expect(safeNext("/admin/orders?view=all", "/admin")).toBe("/admin/orders?view=all");
    for (const next of [null, "", "admin", "//elsewhere.example/x", "/\\elsewhere.example", "https://elsewhere.example/"]) expect(safeNext(next, "/admin")).toBe("/admin");
  });

  it("isSameOrigin trusts the browser's Origin, or Sec-Fetch-Site without one", () => {
    const post = (headers: Record<string, string>) => new Request("https://demo.example/admin", { method: "POST", headers });
    expect(isSameOrigin(post({ Origin: "https://demo.example" }))).toBe(true);
    expect(isSameOrigin(post({ Origin: "https://elsewhere.example" }))).toBe(false);
    expect(isSameOrigin(post({ Origin: "null" }))).toBe(false);
    expect(isSameOrigin(post({ "Sec-Fetch-Site": "cross-site" }))).toBe(false);
    expect(isSameOrigin(post({ "Sec-Fetch-Site": "same-origin" }))).toBe(true);
  });
});
