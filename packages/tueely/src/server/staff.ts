/**
 * Staff sign-in and who is signed in.
 *
 * Owners are named in the site's secrets (ADMIN_EMAILS for Google,
 * OWNER_PIN for the till), so a site can't lock its owner out. Everyone else
 * is a row in core_staff, added on the team page. A session cookie holds a
 * random token; the database keeps only its SHA-256. Each request reads
 * the person's role and permissions again, so a change on the team page
 * applies at once.
 *
 * The secrets are described in docs/ADMIN.md in tueely/tueely.
 */
import { redirect, type RouterContextProvider } from "react-router";
import { checkRolePermissions, permissionsFor, type SignInMethod, type StaffRole } from "../core/index.js";
import { getTueely, type TueelyServerContext } from "./context.js";
import { hmac, randomToken, safeEqual, sha256 } from "./crypto.js";
import { clientIp, isLimited, recordAttempt } from "./rate-limit.js";

export type SessionMethod = SignInMethod | "dev";

/** Someone signed in to the admin. */
export interface StaffMember {
  /** Their row in core_staff, or null for an owner from the secrets and the access code. */
  readonly id: string | null;
  /** Their name, else their email: for greetings and the activity log. */
  readonly name: string;
  readonly email: string | null;
  readonly role: StaffRole;
  readonly method: SessionMethod;
  /** What they may do now, from their role and the owner's choices on the team page. */
  readonly permissions: ReadonlySet<string>;
}

/** Why a sign-in didn't work. Each is a wording key under core.signIn. */
export type SignInProblem = "wrong" | "wrongPin" | "tooMany" | "paused" | "notSetUp" | "notStaff";

export type SignInResult = { readonly ok: true; readonly headers: Headers } | { readonly ok: false; readonly problem: SignInProblem };

/** The site's sign-in secrets, checked. A secret that's missing or too weak to use is null. */
export interface StaffSecrets {
  /** At least 32 characters. Signs the Google sign-in cookie and keys PIN hashes. */
  readonly sessionSecret: string | null;
  /** Owners who sign in with Google, lowercase. */
  readonly adminEmails: readonly string[];
  readonly googleClientId: string | null;
  readonly googleClientSecret: string | null;
  /** At least 8 characters. */
  readonly accessCode: string | null;
  /** 4 to 8 digits. */
  readonly ownerPin: string | null;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;

// How long a session lasts without use, and how often its use is noted.
// PIN sessions are short: a till is shared, and people forget to sign out.
const SESSION_LENGTH: Record<SessionMethod, number> = { google: 30 * DAY, code: 30 * DAY, dev: 30 * DAY, pin: 12 * HOUR };
const REFRESH_AFTER: Record<SessionMethod, number> = { google: HOUR, code: HOUR, dev: HOUR, pin: 5 * 60_000 };

// Wrong tries allowed from one address in 15 minutes, and from everyone in
// a day before that way in is paused. A paused PIN pad still works on a
// device someone trusted, so the till keeps working.
const PER_ADDRESS = { code: 10, pin: 8, google: 10 } as const;
const PER_DAY = { code: 30, pin: 40 } as const;
const TRUSTED_DEVICE_DAYS = 400;

export function staffSecrets(env: Readonly<Record<string, unknown>>): StaffSecrets {
  const text = (name: string) => (typeof env[name] === "string" ? (env[name] as string).trim() : "");
  const sessionSecret = text("SESSION_SECRET");
  const accessCode = text("ADMIN_ACCESS_CODE");
  const ownerPin = text("OWNER_PIN");
  return {
    sessionSecret: sessionSecret.length >= 32 ? sessionSecret : null,
    adminEmails: text("ADMIN_EMAILS")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.includes("@")),
    googleClientId: text("GOOGLE_CLIENT_ID") || null,
    googleClientSecret: text("GOOGLE_CLIENT_SECRET") || null,
    accessCode: accessCode.length >= 8 ? accessCode : null,
    ownerPin: /^\d{4,8}$/.test(ownerPin) ? ownerPin : null,
  };
}

/** Whether each way in can be used now: on in the config, and its secrets set. */
export function signInOptions(tueely: TueelyServerContext, request: Request) {
  const methods = tueely.site.admin?.signIn ?? [];
  const secrets = staffSecrets(tueely.env);
  const ready = secrets.sessionSecret !== null;
  return {
    google: ready && methods.includes("google") && secrets.googleClientId !== null && secrets.googleClientSecret !== null,
    code: ready && methods.includes("code") && secrets.accessCode !== null,
    pin: ready && methods.includes("pin"),
    dev: devSignInAllowed(tueely, request),
  };
}

// Each request's answer, worked out once however many loaders ask.
const signedIn = new WeakMap<TueelyServerContext, Promise<StaffMember | null>>();

/** Who is signed in, or null. */
export function getStaff(context: Readonly<RouterContextProvider>, request: Request): Promise<StaffMember | null> {
  const tueely = getTueely(context);
  let found = signedIn.get(tueely);
  if (!found) {
    found = readSession(tueely, request);
    signedIn.set(tueely, found);
  }
  return found;
}

/**
 * Who is signed in, for an admin page's loader or action. Sends someone
 * not signed in to the sign-in page, and comes back after. Refuses, with
 * 403, someone without the permission, and a form sent from another site.
 *
 *   const staff = await requireStaff(context, request, "catalog.edit");
 */
export async function requireStaff(context: Readonly<RouterContextProvider>, request: Request, permission?: string): Promise<StaffMember> {
  const { site } = getTueely(context);
  if (!site.admin) throw new Response("Not found", { status: 404 });
  if (request.method !== "GET" && request.method !== "HEAD" && !isSameOrigin(request)) {
    throw new Response("Forbidden", { status: 403 });
  }
  const staff = await getStaff(context, request);
  if (!staff) {
    const url = new URL(request.url);
    throw redirect(`${site.href("core.signIn")}?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  if (permission && !staff.permissions.has(permission)) {
    throw new Response(site.t("core.admin.noAccess"), { status: 403 });
  }
  return staff;
}

/** Whether a form came from this site. Browsers send Origin with every form post. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("Origin");
  if (origin === null) return request.headers.get("Sec-Fetch-Site") !== "cross-site";
  return origin === new URL(request.url).origin;
}

/** Signs in with the shared access code. The person gets the config's codeRole. */
export async function signInWithCode(context: Readonly<RouterContextProvider>, request: Request, code: string): Promise<SignInResult> {
  const tueely = getTueely(context);
  const { db } = tueely;
  const secrets = staffSecrets(tueely.env);
  if (!signInOptions(tueely, request).code || !secrets.accessCode) return { ok: false, problem: "notSetUp" };
  const ip = clientIp(request);
  if (await isLimited(db, { bucket: "core.signIn", key: ip, limit: PER_ADDRESS.code, windowMinutes: 15 })) return { ok: false, problem: "tooMany" };
  if (await isLimited(db, { bucket: "core.code", key: "all", limit: PER_DAY.code, windowMinutes: 1440 })) return { ok: false, problem: "paused" };
  if (!safeEqual(code.trim(), secrets.accessCode)) {
    await recordAttempt(db, { bucket: "core.signIn", key: ip });
    await recordAttempt(db, { bucket: "core.code", key: "all" });
    return { ok: false, problem: "wrong" };
  }
  const label = tueely.site.t("core.signIn.code");
  return { ok: true, headers: await startSession(tueely, request, { method: "code", label, codePrint: await fingerprint(secrets, "code", secrets.accessCode) }) };
}

/**
 * Signs in with a PIN: the owner's from OWNER_PIN, or a team member's.
 * `trust` keeps PIN sign-in working on this device when too many wrong
 * PINs elsewhere pause it.
 */
export async function signInWithPin(
  context: Readonly<RouterContextProvider>,
  request: Request,
  pin: string,
  { trust = false }: { trust?: boolean } = {},
): Promise<SignInResult> {
  const tueely = getTueely(context);
  const { db } = tueely;
  const secrets = staffSecrets(tueely.env);
  if (!signInOptions(tueely, request).pin || !secrets.sessionSecret) return { ok: false, problem: "notSetUp" };
  const ip = clientIp(request);
  if (await isLimited(db, { bucket: "core.signIn", key: ip, limit: PER_ADDRESS.pin, windowMinutes: 15 })) return { ok: false, problem: "tooMany" };
  const trusted = await isTrustedDevice(tueely, request);
  if (!trusted && (await isLimited(db, { bucket: "core.pin", key: "all", limit: PER_DAY.pin, windowMinutes: 1440 }))) {
    return { ok: false, problem: "paused" };
  }

  const typed = pin.trim();
  let session: SessionStart | null = null;
  if (/^\d{4,8}$/.test(typed)) {
    if (secrets.ownerPin && safeEqual(typed, secrets.ownerPin)) {
      session = { method: "pin", label: tueely.site.t("core.role.owner"), codePrint: await fingerprint(secrets, "pin", secrets.ownerPin) };
    } else {
      const member = await db
        .prepare("SELECT id, name FROM core_staff WHERE pin_hash = ? AND is_active = 1")
        .bind(await pinHash(secrets.sessionSecret, typed))
        .first<{ id: string; name: string }>();
      if (member) session = { method: "pin", label: member.name, staffId: member.id };
    }
  }
  if (!session) {
    await recordAttempt(db, { bucket: "core.signIn", key: ip });
    await recordAttempt(db, { bucket: "core.pin", key: "all" });
    return { ok: false, problem: "wrongPin" };
  }
  const headers = await startSession(tueely, request, session);
  if (trust && !trusted) headers.append("Set-Cookie", await trustDevice(tueely, request, session.label));
  return { ok: true, headers };
}

export type ApprovalResult =
  | { readonly ok: true; readonly name: string; readonly staffId: string | null }
  | { readonly ok: false; readonly problem: "wrongPin" | "tooMany" | "notAllowed" | "notSetUp" };

/**
 * Someone approving one thing with their PIN, without signing in: a
 * manager allowing a discount or a refund at the till that the cashier
 * can't give. Their role must have the permission. Wrong PINs count
 * towards the same limits as PIN sign-in.
 */
export async function approveWithPin(tueely: TueelyServerContext, request: Request, pin: string, permission: string): Promise<ApprovalResult> {
  const { db, site } = tueely;
  const secrets = staffSecrets(tueely.env);
  if (!site.admin || !secrets.sessionSecret) return { ok: false, problem: "notSetUp" };
  const ip = clientIp(request);
  if (await isLimited(db, { bucket: "core.signIn", key: ip, limit: PER_ADDRESS.pin, windowMinutes: 15 })) return { ok: false, problem: "tooMany" };
  // The same daily cap on wrong PINs as signing in, away from a trusted till.
  if (!(await isTrustedDevice(tueely, request)) && (await isLimited(db, { bucket: "core.pin", key: "all", limit: PER_DAY.pin, windowMinutes: 1440 }))) {
    return { ok: false, problem: "tooMany" };
  }
  const typed = pin.trim();
  let found: { name: string; role: StaffRole; staffId: string | null } | null = null;
  if (/^\d{4,8}$/.test(typed)) {
    if (secrets.ownerPin && safeEqual(typed, secrets.ownerPin)) {
      found = { name: site.t("core.role.owner"), role: "owner", staffId: null };
    } else {
      const member = await db
        .prepare("SELECT id, name, COALESCE(level, role) AS role FROM core_staff WHERE pin_hash = ? AND is_active = 1")
        .bind(await pinHash(secrets.sessionSecret, typed))
        .first<{ id: string; name: string; role: StaffRole }>();
      if (member) found = { name: member.name, role: member.role, staffId: member.id };
    }
  }
  if (!found) {
    await recordAttempt(db, { bucket: "core.signIn", key: ip });
    await recordAttempt(db, { bucket: "core.pin", key: "all" });
    return { ok: false, problem: "wrongPin" };
  }
  const chosen = checkRolePermissions(await tueely.settings.get("core.permissions"), site.permissions);
  if (!permissionsFor(found.role, site.permissions, chosen).has(permission)) return { ok: false, problem: "notAllowed" };
  return { ok: true, name: found.name, staffId: found.staffId };
}

/** Signs in someone Google says owns this email: an owner from ADMIN_EMAILS, or an active team member. */
export async function signInWithEmail(tueely: TueelyServerContext, request: Request, email: string): Promise<SignInResult> {
  const secrets = staffSecrets(tueely.env);
  const address = email.trim().toLowerCase();
  if (secrets.adminEmails.includes(address)) {
    return { ok: true, headers: await startSession(tueely, request, { method: "google", label: address, email: address }) };
  }
  const member = await tueely.db
    .prepare("SELECT id, name FROM core_staff WHERE email = ? AND is_active = 1")
    .bind(address)
    .first<{ id: string; name: string }>();
  if (!member) return { ok: false, problem: "notStaff" };
  return { ok: true, headers: await startSession(tueely, request, { method: "google", label: member.name, staffId: member.id }) };
}

/** Signs in as the owner without a password, on the developer's own computer only. */
export async function signInForDevelopment(context: Readonly<RouterContextProvider>, request: Request): Promise<SignInResult> {
  const tueely = getTueely(context);
  if (!devSignInAllowed(tueely, request)) return { ok: false, problem: "notSetUp" };
  return { ok: true, headers: await startSession(tueely, request, { method: "dev", label: "Developer" }) };
}

/** Ends this browser's session. Returns the header that clears its cookie. */
export async function signOut(context: Readonly<RouterContextProvider>, request: Request): Promise<Headers> {
  const tueely = getTueely(context);
  const token = readCookie(request, sessionCookieName(request));
  if (token) await tueely.db.prepare("DELETE FROM core_sessions WHERE id = ?").bind(await sha256(token)).run();
  signedIn.delete(tueely);
  return new Headers({ "Set-Cookie": `${sessionCookieName(request)}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureFlag(request)}` });
}

/** Ends every session of a team member: after a new PIN, a new role, a pause or removal. */
export function endSessionsOf(tueely: TueelyServerContext, staffId: string) {
  return tueely.db.prepare("DELETE FROM core_sessions WHERE staff_id = ?").bind(staffId);
}

/** The PIN as stored: an HMAC keyed with SESSION_SECRET, so a copy of the database can't be tried offline. */
export function pinHash(sessionSecret: string, pin: string): Promise<string> {
  return hmac(sessionSecret, `pin:${pin}`);
}

/** Whether a PIN is too easy to guess: one digit repeated, a run like 1234 or 9876, or a well-known one. */
export function isWeakPin(pin: string): boolean {
  if (/^(\d)\1+$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const steps = new Set(digits.slice(1).map((digit, i) => (digit - (digits[i] ?? 0) + 10) % 10));
  if (steps.size === 1 && (steps.has(1) || steps.has(9))) return true;
  return ["1212", "2580", "1004", "6969", "1122", "2000", "1313", "4321"].includes(pin);
}

/** A safe place to go after signing in: a path on this site, never another site. */
export function safeNext(next: string | null, fallback: string): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

// ---------------------------------------------------------------------------

interface SessionStart {
  readonly method: SessionMethod;
  readonly label: string;
  readonly staffId?: string;
  readonly email?: string;
  readonly codePrint?: string;
}

interface SessionRow {
  id: string;
  staff_id: string | null;
  email: string | null;
  label: string;
  method: SessionMethod;
  code_print: string | null;
  expires_at: string;
  last_seen_at: string;
  member_name: string | null;
  member_email: string | null;
  member_role: StaffRole | null;
  member_active: number | null;
}

async function startSession(tueely: TueelyServerContext, request: Request, start: SessionStart): Promise<Headers> {
  const token = randomToken();
  const now = Date.now();
  const length = SESSION_LENGTH[start.method];
  const statements = [
    tueely.db
      .prepare(
        "INSERT INTO core_sessions (id, staff_id, email, label, method, code_print, expires_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        await sha256(token),
        start.staffId ?? null,
        start.email ?? null,
        start.label,
        start.method,
        start.codePrint ?? null,
        new Date(now + length).toISOString(),
        new Date(now).toISOString(),
        new Date(now).toISOString(),
      ),
    // Expired sessions go when anyone signs in.
    tueely.db.prepare("DELETE FROM core_sessions WHERE expires_at < ?").bind(new Date(now).toISOString()),
  ];
  if (start.staffId) {
    statements.push(tueely.db.prepare("UPDATE core_staff SET last_seen_at = ? WHERE id = ?").bind(new Date(now).toISOString(), start.staffId));
  }
  await tueely.db.batch(statements);
  signedIn.delete(tueely);
  return new Headers({
    "Set-Cookie": `${sessionCookieName(request)}=${token}; Path=/; Max-Age=${Math.floor(length / 1000)}; HttpOnly; SameSite=Lax${secureFlag(request)}`,
  });
}

async function readSession(tueely: TueelyServerContext, request: Request): Promise<StaffMember | null> {
  const { site, db } = tueely;
  if (!site.admin) return null;
  const token = readCookie(request, sessionCookieName(request));
  if (!token || token.length > 100) return null;
  const row = await db
    .prepare(
      "SELECT s.id, s.staff_id, s.email, s.label, s.method, s.code_print, s.expires_at, s.last_seen_at, " +
        "m.name AS member_name, m.email AS member_email, COALESCE(m.level, m.role) AS member_role, m.is_active AS member_active " +
        "FROM core_sessions s LEFT JOIN core_staff m ON m.id = s.staff_id WHERE s.id = ?",
    )
    .bind(await sha256(token))
    .first<SessionRow>();
  const now = Date.now();
  if (!row || Date.parse(row.expires_at) <= now) return null;

  const member = await whoIs(tueely, request, row);
  if (!member) return null;

  // Keep a session in use going, noting it now and then rather than on every request.
  if (now - Date.parse(row.last_seen_at) > REFRESH_AFTER[row.method]) {
    tueely.waitUntil(
      db
        .prepare("UPDATE core_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?")
        .bind(new Date(now).toISOString(), new Date(now + SESSION_LENGTH[row.method]).toISOString(), row.id)
        .run(),
    );
  }
  const chosen = checkRolePermissions(await tueely.settings.get("core.permissions"), site.permissions);
  return { ...member, permissions: permissionsFor(member.role, site.permissions, chosen) };
}

/** Who a session belongs to now, or null when it no longer counts. */
async function whoIs(tueely: TueelyServerContext, request: Request, row: SessionRow): Promise<Omit<StaffMember, "permissions"> | null> {
  const { site } = tueely;
  const admin = site.admin;
  if (!admin) return null;
  if (row.method === "dev") {
    return devSignInAllowed(tueely, request) ? { id: null, name: row.label, email: null, role: "owner", method: "dev" } : null;
  }
  // A way in the config no longer has ends its sessions.
  if (!admin.signIn.includes(row.method)) return null;
  const secrets = staffSecrets(tueely.env);

  if (row.staff_id) {
    if (!row.member_role || row.member_active !== 1) return null;
    return { id: row.staff_id, name: row.member_name ?? row.label, email: row.member_email, role: row.member_role, method: row.method };
  }
  if (row.method === "google") {
    return row.email && secrets.adminEmails.includes(row.email)
      ? { id: null, name: row.email, email: row.email, role: "owner", method: "google" }
      : null;
  }
  if (row.method === "code") {
    const current = secrets.accessCode ? await fingerprint(secrets, "code", secrets.accessCode) : null;
    return current !== null && row.code_print === current
      ? { id: null, name: row.label, email: null, role: admin.codeRole, method: "code" }
      : null;
  }
  // The owner's PIN.
  const current = secrets.ownerPin ? await fingerprint(secrets, "pin", secrets.ownerPin) : null;
  return current !== null && row.code_print === current ? { id: null, name: row.label, email: null, role: "owner", method: "pin" } : null;
}

/** Which code started a session, without keeping the code: changing the secret ends those sessions. */
async function fingerprint(secrets: StaffSecrets, kind: "code" | "pin", value: string): Promise<string> {
  return (await hmac(secrets.sessionSecret ?? "", `${kind}:${value}`)).slice(0, 32);
}

async function isTrustedDevice(tueely: TueelyServerContext, request: Request): Promise<boolean> {
  const token = readCookie(request, "tueely_device");
  if (!token || token.length > 100) return false;
  const row = await tueely.db
    .prepare("SELECT 1 AS yes FROM core_trusted_devices WHERE id = ? AND expires_at > ?")
    .bind(await sha256(token), new Date().toISOString())
    .first();
  return row !== null;
}

async function trustDevice(tueely: TueelyServerContext, request: Request, label: string): Promise<string> {
  const token = randomToken();
  const expires = new Date(Date.now() + TRUSTED_DEVICE_DAYS * DAY);
  await tueely.db
    .prepare("INSERT INTO core_trusted_devices (id, label, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256(token), label, expires.toISOString())
    .run();
  return `tueely_device=${token}; Path=/; Max-Age=${TRUSTED_DEVICE_DAYS * 86_400}; HttpOnly; SameSite=Lax${secureFlag(request)}`;
}

/** Development sign-in: only while running `react-router dev`, and only from this computer. */
function devSignInAllowed(tueely: TueelyServerContext, request: Request): boolean {
  if (tueely.mode !== "development" || !tueely.site.admin) return false;
  const { hostname } = new URL(request.url);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/** The session cookie's name. On https it's a __Host- cookie, which only this site can set. */
function sessionCookieName(request: Request): string {
  return new URL(request.url).protocol === "https:" ? "__Host-tueely_session" : "tueely_session";
}

function secureFlag(request: Request): string {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
