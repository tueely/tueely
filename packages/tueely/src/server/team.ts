// The team page's changes: who may sign in, with which role, and what each
// role may do. Every change is checked against who is making it and written
// to the activity log.
import { canManageRole, checkRolePermissions, isEmailAddress, isStaffRole, permissionsFor, STAFF_ROLES, storedRole, type AdjustableRole, type RolePermissions, type StaffRole } from "../core/index.js";
import { activityStatement } from "./activity.js";
import type { TueelyServerContext } from "./context.js";
import { newId } from "./crypto.js";
import { endSessionsOf, isOpenSite, roleNow, shortAddress, staffSecrets, type StaffMember } from "./staff.js";

export interface TeamMember {
  readonly id: string;
  /** Their email address until they, or whoever runs the team, writes a name. */
  readonly name: string;
  /** The address of their Google account. null for someone from before everybody signed in with Google, who needs one. */
  readonly email: string | null;
  readonly role: StaffRole;
  /** Always an owner, because the site's secrets name them. */
  readonly isNamed: boolean;
  readonly isActive: boolean;
  readonly lastSeenAt: string | null;
}

/** Someone who signed in with Google and isn't on the team. */
export interface AccessRequest {
  readonly googleId: string;
  readonly email: string;
  readonly askedAt: string;
}

/** Why a change was refused. Each is a wording key under core.team. */
export type TeamProblem = "emailTaken" | "badEmail" | "cantManage" | "self" | "named" | "notFound" | "invalid";

export type TeamResult = { readonly ok: true } | { readonly ok: false; readonly problem: TeamProblem };

/** Everyone who may sign in, owners first. */
export async function listTeam(tueely: TueelyServerContext): Promise<TeamMember[]> {
  const { adminEmails } = staffSecrets(tueely.env);
  const isOpen = isOpenSite(tueely);
  const { results } = await tueely.db
    .prepare("SELECT id, name, email, COALESCE(level, role) AS role, is_active, last_seen_at FROM core_staff ORDER BY name COLLATE NOCASE, id")
    .all<{ id: string; name: string; email: string | null; role: string; is_active: number; last_seen_at: string | null }>();
  const members = results.flatMap((row): TeamMember[] => {
    const isNamed = row.email !== null && adminEmails.includes(row.email);
    const role = roleNow(row.role, { isNamed, isOpen });
    return role ? [{ id: row.id, name: row.name, email: row.email, role, isNamed, isActive: isNamed || row.is_active === 1, lastSeenAt: row.last_seen_at }] : [];
  });
  const place = (member: TeamMember) => (member.isActive ? 0 : STAFF_ROLES.length) + STAFF_ROLES.indexOf(member.role);
  return members.sort((a, b) => place(a) - place(b));
}

/** Who asked to be let in, newest first. */
export async function listAccessRequests({ db }: Pick<TueelyServerContext, "db">): Promise<AccessRequest[]> {
  const { results } = await db.prepare("SELECT google_id AS googleId, email, asked_at AS askedAt FROM core_access_requests ORDER BY asked_at DESC, email").all<AccessRequest>();
  return results;
}

/**
 * Someone's name and address as another person on the team sees them. On an
 * open test site anyone can look, so everyone's address but their own is
 * shortened.
 */
export function shownTo(tueely: Pick<TueelyServerContext, "site" | "env">, staff: StaffMember, member: Pick<TeamMember, "id" | "name" | "email">): { readonly name: string; readonly email: string | null } {
  if (!isOpenSite(tueely) || member.id === staff.id) return { name: member.name, email: member.email };
  return { name: isEmailAddress(member.name) ? shortAddress(member.name) : member.name, email: member.email && shortAddress(member.email) };
}

export interface NewTeamMember {
  /** The address of their Google account. */
  readonly email: string;
  readonly role: StaffRole;
  /** Their address stands in for it when it's empty. */
  readonly name?: string;
}

/** Adds someone by the address of their Google account. It's theirs from the first time they sign in with it. */
export async function addTeamMember(tueely: TueelyServerContext, actor: StaffMember, input: NewTeamMember): Promise<TeamResult & { readonly id?: string }> {
  if (!isStaffRole(input.role)) return { ok: false, problem: "invalid" };
  if (!canManageRole(actor.role, input.role)) return { ok: false, problem: "cantManage" };
  const email = await checkEmail(tueely, input.email, null);
  if (!email.ok) return email;

  const { db, site } = tueely;
  const id = newId();
  const name = input.name?.trim().slice(0, 80) || email.value;
  const stored = storedRole(input.role);
  await db.batch([
    // Whoever has asked already with this address is known by their account from the start.
    db
      .prepare("INSERT INTO core_staff (id, name, email, role, level, google_id) VALUES (?1, ?2, ?3, ?4, ?5, (SELECT google_id FROM core_access_requests WHERE email = ?3 ORDER BY asked_at DESC LIMIT 1))")
      .bind(id, name, email.value, stored.role, stored.level),
    db.prepare("DELETE FROM core_access_requests WHERE email = ?").bind(email.value),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.added", { name: shownTo(tueely, actor, { id, name, email: null }).name, role: site.t(`core.role.${input.role}`) }) }),
  ]);
  return { ok: true, id };
}

/** Lets in someone who asked, with a role. */
export async function letIn(tueely: TueelyServerContext, actor: StaffMember, googleId: string, role: StaffRole): Promise<TeamResult> {
  const { db, site } = tueely;
  if (!isStaffRole(role)) return { ok: false, problem: "invalid" };
  if (!canManageRole(actor.role, role)) return { ok: false, problem: "cantManage" };
  const asked = await db.prepare("SELECT email FROM core_access_requests WHERE google_id = ?").bind(googleId).first<{ email: string }>();
  if (!asked) return { ok: false, problem: "notFound" };
  // Somebody had this address before, with another Google account. It's this account's from now on.
  const before = (await listTeam(tueely)).find((member) => member.email === asked.email);
  if (before && (before.isNamed || !canManageRole(actor.role, before.role))) return { ok: false, problem: "cantManage" };
  const stored = storedRole(role);
  await db.batch([
    ...(before ? [db.prepare("DELETE FROM core_staff WHERE id = ?").bind(before.id)] : []),
    db.prepare("INSERT INTO core_staff (id, name, email, role, level, google_id) VALUES (?1, ?2, ?2, ?3, ?4, ?5)").bind(newId(), asked.email, stored.role, stored.level, googleId),
    db.prepare("DELETE FROM core_access_requests WHERE google_id = ?").bind(googleId),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.added", { name: asked.email, role: site.t(`core.role.${role}`) }) }),
  ]);
  return { ok: true };
}

/** Forgets that someone asked. They can ask again by signing in again. */
export async function turnAway({ db }: Pick<TueelyServerContext, "db">, googleId: string): Promise<TeamResult> {
  await db.prepare("DELETE FROM core_access_requests WHERE google_id = ?").bind(googleId).run();
  return { ok: true };
}

/** Changes someone's role, up to owner or down. It's theirs from the next thing they do. */
export async function setTeamRole(tueely: TueelyServerContext, actor: StaffMember, id: string, role: StaffRole): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  if (!isStaffRole(role)) return { ok: false, problem: "invalid" };
  if (!canManageRole(actor.role, role)) return { ok: false, problem: "cantManage" };
  const { db, site } = tueely;
  const stored = storedRole(role);
  await db.batch([
    db.prepare("UPDATE core_staff SET role = ?, level = ?, updated_at = ? WHERE id = ?").bind(stored.role, stored.level, new Date().toISOString(), id),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.changed", { name: shownTo(tueely, actor, member.row).name, role: site.t(`core.role.${role}`) }) }),
  ]);
  return { ok: true };
}

/**
 * Changes someone's name, which is their address when it's empty, and their
 * address when one is given. Another address is another Google account's
 * place from then on, so whoever had it is signed out.
 */
export async function updateTeamMember(tueely: TueelyServerContext, actor: StaffMember, id: string, changes: { readonly name: string; readonly email?: string | undefined }): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  const { row } = member;
  const isNew = changes.email !== undefined && changes.email.trim().toLowerCase() !== row.email;
  const email = isNew ? await checkEmail(tueely, changes.email ?? "", id) : null;
  if (email && !email.ok) return email;
  const address = email?.value ?? row.email;
  const name = changes.name.trim().slice(0, 80) || address || row.name;

  const { db, site } = tueely;
  await db.batch([
    db.prepare(`UPDATE core_staff SET name = ?, email = ?, ${email ? "google_id = NULL, " : ""}updated_at = ? WHERE id = ?`).bind(name, address, new Date().toISOString(), id),
    ...(email ? [endSessionsOf(tueely, id)] : []),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.changed", { name: shownTo(tueely, actor, { id, name, email: null }).name, role: site.t(`core.role.${row.role}`) }) }),
  ]);
  return { ok: true };
}

/** Changes one's own name, which others in the admin see and what one writes on the site is signed with. Empty goes back to the address. */
export async function setOwnName({ db }: Pick<TueelyServerContext, "db">, staff: StaffMember, name: string): Promise<void> {
  await db.prepare("UPDATE core_staff SET name = ?, updated_at = ? WHERE id = ?").bind(name.trim().slice(0, 80) || staff.email, new Date().toISOString(), staff.id).run();
}

/** Pauses someone, or lets them back in. Pausing signs them out. */
export async function setTeamActive(tueely: TueelyServerContext, actor: StaffMember, id: string, active: boolean): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  const { db, site } = tueely;
  await db.batch([
    db.prepare("UPDATE core_staff SET is_active = ?, updated_at = ? WHERE id = ?").bind(active ? 1 : 0, new Date().toISOString(), id),
    ...(active ? [] : [endSessionsOf(tueely, id)]),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t(active ? "core.activity.resumed" : "core.activity.paused", { name: shownTo(tueely, actor, member.row).name }) }),
  ]);
  return { ok: true };
}

/** Removes someone from the team. Their sessions go with them. */
export async function removeTeamMember(tueely: TueelyServerContext, actor: StaffMember, id: string): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  const { db, site } = tueely;
  await db.batch([
    db.prepare("DELETE FROM core_staff WHERE id = ?").bind(id),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.removed", { name: shownTo(tueely, actor, member.row).name }) }),
  ]);
  return { ok: true };
}

/**
 * Saves what each role may do, or goes back to the defaults (null). Only
 * permissions that exist are kept. Applies on everyone's next request.
 *
 * The team page doesn't show permissions of features that are switched off,
 * nor roles this site doesn't use now. Those stay as they were, ready for
 * when the feature comes back.
 */
export async function saveRolePermissions(tueely: TueelyServerContext, actor: StaffMember, chosen: RolePermissions | null): Promise<void> {
  const { site, settings } = tueely;
  let value: RolePermissions = {};
  if (chosen) {
    const all = site.whole.permissions;
    const before = checkRolePermissions(await settings.get("core.permissions"), all);
    const hidden = [...all.keys()].filter((key) => !site.permissions.has(key));
    const now = Object.entries(checkRolePermissions(chosen, site.permissions)) as [AdjustableRole, readonly string[]][];
    value = { ...before, ...Object.fromEntries(now.map(([role, keys]) => [role, [...keys, ...hidden.filter((key) => permissionsFor(role, all, before).has(key))]])) };
  }
  await settings.set("core.permissions", value);
  await activityStatement(tueely.db, { actor: actor.name, module: "core", summary: site.t("core.activity.permissions") }).run();
}

async function findMember(tueely: TueelyServerContext, actor: StaffMember, id: string): Promise<{ readonly ok: true; readonly row: TeamMember } | { readonly ok: false; readonly problem: TeamProblem }> {
  if (actor.id === id) return { ok: false, problem: "self" };
  const row = (await listTeam(tueely)).find((member) => member.id === id);
  if (!row) return { ok: false, problem: "notFound" };
  if (row.isNamed) return { ok: false, problem: "named" };
  if (!canManageRole(actor.role, row.role)) return { ok: false, problem: "cantManage" };
  return { ok: true, row };
}

async function checkEmail(tueely: TueelyServerContext, typed: string, id: string | null): Promise<{ readonly ok: true; readonly value: string } | { readonly ok: false; readonly problem: TeamProblem }> {
  const email = typed.trim().toLowerCase();
  if (!isEmailAddress(email)) return { ok: false, problem: "badEmail" };
  if (staffSecrets(tueely.env).adminEmails.includes(email)) return { ok: false, problem: "named" };
  const other = await tueely.db.prepare("SELECT id FROM core_staff WHERE email = ? AND id IS NOT ?").bind(email, id).first();
  return other ? { ok: false, problem: "emailTaken" } : { ok: true, value: email };
}
