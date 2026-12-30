/**
 * Staff sign-in and who is signed in.
 *
 * Everybody signs in with their own Google account, and has a row in
 * core_staff. Google's id for the account is who they are: their address
 * only finds their row the first time. The secret ADMIN_EMAILS names people
 * who are owners whatever their row says, so a site can't lock its owner
 * out. On a test site anyone with a Google account is an owner.
 *
 * A session cookie holds a random token; the database keeps only its
 * SHA-256. Each request reads the person's role and permissions again, so a
 * change on the team page applies at once.
 *
 * The secrets are described in docs/ADMIN.md in tueely/tueely.
 */
import { redirect, type RouterContextProvider } from "react-router";
import { checkRolePermissions, isEmailAddress, isStaffRole, permissionsFor, type StaffRole } from "../core/index.js";
import { pageUrl } from "./address.js";
import { getTueely, type TueelyServerContext } from "./context.js";
import { newId, randomToken, sha256 } from "./crypto.js";
import { isOwnComputer } from "./other-site.js";
import { clientIp, isLimited, recordAttempt } from "./rate-limit.js";

/** Someone signed in to the admin. */
export interface StaffMember {
  /** Their row in core_staff. */
  readonly id: string;
  /**
   * What others in the admin see: their name, and their email address until
   * they have one. On an open test site the address is shortened, because
   * anyone can look. For visitors use publicName: an address isn't theirs to see.
   */
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  /** What they may do now, from their role and the owner's choices on the team page. */
  readonly permissions: ReadonlySet<string>;
}

/** Why a sign-in didn't work. Each is a wording key under core.signIn. */
export type SignInProblem = "tooMany" | "notSetUp" | "notStaff" | "paused" | "badEmail";

export type SignInResult = { readonly ok: true; readonly headers: Headers } | { readonly ok: false; readonly problem: SignInProblem };

/** The site's sign-in secrets. One that's missing is null. */
export interface StaffSecrets {
  /** People who are always owners, lowercase. */
  readonly adminEmails: readonly string[];
  readonly googleClientId: string | null;
  readonly googleClientSecret: string | null;
}

/** A Google account, as Google says it is. */
export interface GoogleAccount {
  /** Google's id for it, which never changes. */
  readonly id: string;
  /** Its address, which Google has checked is theirs. */
  readonly email: string;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;

/** How long a session lasts without use, and how often its use is noted. */
const SESSION_LENGTH = 30 * DAY;
const REFRESH_AFTER = HOUR;
/** How many people who aren't on the team are remembered, and for how long. */
const MOST_REQUESTS = 200;
const REQUEST_DAYS = 30;
/** How long someone who only tried an open test site is remembered after they were last there. */
const VISITOR_DAYS = 60;
/** Ids made on somebody's own computer, where there's no Google to ask. */
const LOCAL_ID = "local:";

/**
 * What core_staff keeps, in place of a role, for an owner who's only one for
 * as long as something else says so: ADMIN_EMAILS names them, or the test
 * site is open to anyone. Once it doesn't, they have no way in.
 */
const NAMED = "named";
const ANYONE = "anyone";

/** Someone's role right now, or null when they have none any more. `stored` is core_staff's level, else its role. */
export function roleNow(stored: string, { isNamed, isOpen }: { readonly isNamed: boolean; readonly isOpen: boolean }): StaffRole | null {
  if (isNamed || (stored === ANYONE && isOpen)) return "owner";
  return isStaffRole(stored) ? stored : null;
}

export function staffSecrets(env: Readonly<Record<string, unknown>>): StaffSecrets {
  const text = (name: string) => (typeof env[name] === "string" ? (env[name] as string).trim() : "");
  return {
    adminEmails: text("ADMIN_EMAILS")
      .split(/[\s,;]+/)
      .map((email) => email.toLowerCase())
      .filter(isEmailAddress),
    googleClientId: text("GOOGLE_CLIENT_ID") || null,
    googleClientSecret: text("GOOGLE_CLIENT_SECRET") || null,
  };
}

/**
 * How people sign in here: with Google, once its secrets are set. Without
 * them, on your own computer, by typing any address: everything after that
 * is the same as with Google. null when there's no way in yet.
 */
export function signInWay(tueely: TueelyServerContext, request: Request): "google" | "local" | null {
  if (!tueely.site.admin) return null;
  const { googleClientId, googleClientSecret } = staffSecrets(tueely.env);
  if (googleClientId && googleClientSecret) return "google";
  return isOwnComputer(tueely, request) ? "local" : null;
}

/** Whether anyone with a Google account is an owner here: on a test site, unless its config closes it. */
export function isOpenSite({ site }: Pick<TueelyServerContext, "site">): boolean {
  return site.env === "dev" && site.admin !== null && site.admin.openTestSite;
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
    const url = pageUrl(request);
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

/**
 * Signs in whoever a Google account belongs to. Someone new gets a row with
 * their address for a name: on an open test site as an owner, and anywhere
 * when ADMIN_EMAILS names them. Anyone else isn't let in, and the owners can
 * see on the team page that they asked.
 */
export async function signInWithGoogleAccount(tueely: TueelyServerContext, request: Request, account: GoogleAccount): Promise<SignInResult> {
  const email = account.email.trim().toLowerCase();
  const isNamed = staffSecrets(tueely.env).adminEmails.includes(email);
  const isOpen = isOpenSite(tueely);

  let row = await findAccount(tueely, account.id, email);
  // Someone who isn't an owner any more, now that nothing says they are.
  if (row && !roleNow(row.role, { isNamed, isOpen })) {
    await tueely.db.prepare("DELETE FROM core_staff WHERE id = ?").bind(row.id).run();
    row = null;
  }
  // An address that belongs to another Google account now: whoever had it before isn't them.
  const isTheirs = row !== null && (row.googleId === null || row.googleId === account.id || row.googleId.startsWith(LOCAL_ID) || isNamed);
  if (row && !isTheirs && !isOpen) row = null;
  if (row && !row.isActive && !isNamed && !isOpen) return { ok: false, problem: "paused" };

  if (!row) {
    if (!isNamed && !isOpen) {
      await askToBeLetIn(tueely, account.id, email);
      return { ok: false, problem: "notStaff" };
    }
    await tueely.db.batch([
      tueely.db.prepare("INSERT INTO core_staff (id, name, email, role, level, google_id) VALUES (?1, ?2, ?2, 'driver', ?3, ?4) ON CONFLICT DO NOTHING").bind(newId(), email, isNamed ? NAMED : ANYONE, account.id),
      // People who had a look at the test site and didn't come back aren't remembered.
      tueely.db.prepare("DELETE FROM core_staff WHERE level = ?1 AND last_seen_at < ?2").bind(ANYONE, new Date(Date.now() - VISITOR_DAYS * DAY).toISOString()),
    ]);
    row = await findAccount(tueely, account.id, email);
    if (!row) return { ok: false, problem: "notStaff" };
  } else {
    // Their address follows their Google account, unless somebody else on the team has it by now.
    await tueely.db
      .prepare(
        "UPDATE core_staff SET google_id = ?2, is_active = 1, name = CASE WHEN name = email THEN ?3 ELSE name END, email = ?3, updated_at = ?4 " +
          "WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM core_staff other WHERE other.email = ?3 AND other.id <> ?1)",
      )
      .bind(row.id, account.id, email, new Date().toISOString())
      .run();
  }
  return { ok: true, headers: await startSession(tueely, request, row.id, row.name) };
}

/**
 * Signs in with any address, on your own computer only: there's no Google to
 * ask until its secrets are set. Everything after is the same as with Google.
 * The first one on a real site without a team is its owner, as the people in
 * ADMIN_EMAILS are once it's online.
 */
export async function signInOnOwnComputer(context: Readonly<RouterContextProvider>, request: Request, typed: string): Promise<SignInResult> {
  const tueely = getTueely(context);
  if (signInWay(tueely, request) !== "local") return { ok: false, problem: "notSetUp" };
  const email = typed.trim().toLowerCase();
  if (!isEmailAddress(email)) return { ok: false, problem: "badEmail" };
  if (!isOpenSite(tueely) && staffSecrets(tueely.env).adminEmails.length === 0) {
    await tueely.db
      .prepare("INSERT INTO core_staff (id, name, email, role) SELECT ?1, ?2, ?2, 'owner' WHERE NOT EXISTS (SELECT 1 FROM core_staff WHERE coalesce(level, role) = 'owner')")
      .bind(newId(), email)
      .run();
  }
  return signInWithGoogleAccount(tueely, request, { id: `${LOCAL_ID}${email}`, email });
}

/** Ends this browser's session. Returns the header that clears its cookie. */
export async function signOut(context: Readonly<RouterContextProvider>, request: Request): Promise<Headers> {
  const tueely = getTueely(context);
  const token = readCookie(request, sessionCookieName(request));
  if (token) await tueely.db.prepare("DELETE FROM core_sessions WHERE id = ?").bind(await sha256(token)).run();
  signedIn.delete(tueely);
  return new Headers({ "Set-Cookie": `${sessionCookieName(request)}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureFlag(request)}` });
}

/** Ends every session of a team member: after a new address, a new role, a pause or removal. */
export function endSessionsOf(tueely: TueelyServerContext, staffId: string) {
  return tueely.db.prepare("DELETE FROM core_sessions WHERE staff_id = ?").bind(staffId);
}

/** Too many tries from one address lately? Counts one more with `add`. */
export async function isTooMany(tueely: TueelyServerContext, request: Request, { add = false }: { readonly add?: boolean } = {}): Promise<boolean> {
  const key = clientIp(request);
  if (add) await recordAttempt(tueely.db, { bucket: "core.signIn", key });
  return isLimited(tueely.db, { bucket: "core.signIn", key, limit: 20, windowMinutes: 15 });
}

/** A safe place to go after signing in: a page on this site, never another site, and never only a page's data. */
export function safeNext(next: string | null, fallback: string): string {
  // Browsers leave tabs and line ends out of an address, so with one between two slashes it's another site too.
  if (!next || !/^\/(?![/\\])\S*$/.test(next)) return fallback;
  if (!/^[^?#]*\.data(?:[?#]|$)/.test(next)) return next;
  const { pathname, search } = pageUrl({ url: `https://example.com${next}` });
  return pathname.startsWith("//") ? fallback : `${pathname}${search}`;
}

/** An address with most of the name hidden: "sam.lee@example.com" is "sa…@example.com". */
export function shortAddress(email: string): string {
  const at = email.lastIndexOf("@");
  return at < 1 ? email : `${email.slice(0, Math.min(2, Math.max(1, at - 1)))}…${email.slice(at)}`;
}

/** Someone's name for visitors to see, such as under what they wrote. Empty until they have one: their address isn't for everyone. */
export function publicName(name: string | null | undefined): string {
  return name && !name.includes("@") ? name : "";
}

// ---------------------------------------------------------------------------

interface AccountRow {
  readonly id: string;
  readonly name: string;
  readonly googleId: string | null;
  /** As it's stored: see roleNow. */
  readonly role: string;
  readonly isActive: boolean;
}

/** The row an account signs in to: its own, else the one its address was added with. */
async function findAccount(tueely: TueelyServerContext, googleId: string, email: string): Promise<AccountRow | null> {
  const row = await tueely.db
    .prepare("SELECT id, name, google_id, COALESCE(level, role) AS role, is_active FROM core_staff WHERE google_id = ?1 OR email = ?2 ORDER BY google_id IS ?1 DESC LIMIT 1")
    .bind(googleId, email)
    .first<{ id: string; name: string; google_id: string | null; role: string; is_active: number }>();
  return row ? { id: row.id, name: row.name, googleId: row.google_id, role: row.role, isActive: row.is_active === 1 } : null;
}

async function askToBeLetIn(tueely: TueelyServerContext, googleId: string, email: string): Promise<void> {
  const now = Date.now();
  const { db } = tueely;
  await db.batch([
    db
      .prepare("INSERT INTO core_access_requests (google_id, email, asked_at) VALUES (?1, ?2, ?3) ON CONFLICT (google_id) DO UPDATE SET email = excluded.email, asked_at = excluded.asked_at")
      .bind(googleId, email, new Date(now).toISOString()),
    db.prepare("DELETE FROM core_access_requests WHERE asked_at < ?1 OR google_id NOT IN (SELECT google_id FROM core_access_requests ORDER BY asked_at DESC LIMIT ?2)").bind(new Date(now - REQUEST_DAYS * DAY).toISOString(), MOST_REQUESTS),
  ]);
}

interface SessionRow {
  readonly id: string;
  readonly expires_at: string;
  readonly last_seen_at: string;
  readonly staff_id: string;
  readonly name: string;
  readonly email: string | null;
  readonly role: string;
  readonly is_active: number;
}

async function startSession(tueely: TueelyServerContext, request: Request, staffId: string, label: string): Promise<Headers> {
  const token = randomToken();
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  await tueely.db.batch([
    tueely.db
      .prepare("INSERT INTO core_sessions (id, staff_id, label, method, expires_at, last_seen_at, created_at) VALUES (?1, ?2, ?3, 'google', ?4, ?5, ?5)")
      .bind(await sha256(token), staffId, label, new Date(now + SESSION_LENGTH).toISOString(), stamp),
    // Expired sessions go when anyone signs in.
    tueely.db.prepare("DELETE FROM core_sessions WHERE expires_at < ?").bind(stamp),
    tueely.db.prepare("UPDATE core_staff SET last_seen_at = ? WHERE id = ?").bind(stamp, staffId),
  ]);
  signedIn.delete(tueely);
  return new Headers({
    "Set-Cookie": `${sessionCookieName(request)}=${token}; Path=/; Max-Age=${SESSION_LENGTH / 1000}; HttpOnly; SameSite=Lax${secureFlag(request)}`,
  });
}

async function readSession(tueely: TueelyServerContext, request: Request): Promise<StaffMember | null> {
  const { site, db } = tueely;
  if (!site.admin) return null;
  const token = readCookie(request, sessionCookieName(request));
  if (!token || token.length > 100) return null;
  const row = await db
    .prepare(
      "SELECT s.id, s.expires_at, s.last_seen_at, m.id AS staff_id, m.name, m.email, COALESCE(m.level, m.role) AS role, m.is_active " +
        "FROM core_sessions s JOIN core_staff m ON m.id = s.staff_id WHERE s.id = ? AND s.method = 'google'",
    )
    .bind(await sha256(token))
    .first<SessionRow>();
  const now = Date.now();
  if (!row || !row.email || Date.parse(row.expires_at) <= now) return null;

  const isNamed = staffSecrets(tueely.env).adminEmails.includes(row.email);
  const isOpen = isOpenSite(tueely);
  const role = roleNow(row.role, { isNamed, isOpen });
  if (!role || (row.is_active !== 1 && !isNamed)) return null;

  // Keep a session in use going, noting it now and then rather than on every request.
  if (now - Date.parse(row.last_seen_at) > REFRESH_AFTER) {
    tueely.waitUntil(
      db
        .prepare("UPDATE core_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?")
        .bind(new Date(now).toISOString(), new Date(now + SESSION_LENGTH).toISOString(), row.id)
        .run(),
    );
  }
  const chosen = checkRolePermissions(await tueely.settings.get("core.permissions"), site.permissions);
  const name = isOpen && isEmailAddress(row.name) ? shortAddress(row.name) : row.name;
  return { id: row.staff_id, name, email: row.email, role, permissions: permissionsFor(role, site.permissions, chosen) };
}

/** The session cookie's name. On https it's a __Host- cookie, which only this site can set. */
function sessionCookieName(request: Request): string {
  return cookieName(request, "tueely_session");
}

/** A cookie's name, with __Host- in front on https: then no other site, subdomain or page can set it. It needs Path=/. */
export function cookieName(request: Request, name: string): string {
  return new URL(request.url).protocol === "https:" ? `__Host-${name}` : name;
}

export function secureFlag(request: Request): string {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
