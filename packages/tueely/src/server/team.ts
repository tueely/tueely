// The team page's changes: adding people, their roles and PINs, and what
// each role may do. Every change is checked against who is making it and
// written to the activity log.
import { canManageRole, checkRolePermissions, isStaffRole, permissionsFor, storedRole, type AdjustableRole, type RolePermissions, type StaffRole } from "../core/index.js";
import { activityStatement } from "./activity.js";
import type { TueelyServerContext } from "./context.js";
import { newId } from "./crypto.js";
import { endSessionsOf, isWeakPin, pinHash, staffSecrets, type StaffMember } from "./staff.js";

export interface TeamMember {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly role: StaffRole;
  readonly hasPin: boolean;
  readonly isActive: boolean;
  readonly lastSeenAt: string | null;
}

/** Why a change was refused. Each is a wording key under core.team, except notFound. */
export type TeamProblem = "weakPin" | "pinTaken" | "emailTaken" | "needEmailOrPin" | "cantManage" | "self" | "notFound" | "invalid";

export type TeamResult = { readonly ok: true } | { readonly ok: false; readonly problem: TeamProblem };

export async function listTeam(tueely: TueelyServerContext): Promise<TeamMember[]> {
  const { results } = await tueely.db
    .prepare(
      "SELECT id, name, email, COALESCE(level, role) AS role, pin_hash IS NOT NULL AS has_pin, is_active, last_seen_at FROM core_staff " +
        "ORDER BY is_active DESC, CASE COALESCE(level, role) WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 WHEN 'editor' THEN 2 WHEN 'staff' THEN 3 WHEN 'writer' THEN 4 ELSE 5 END, name",
    )
    .all<{ id: string; name: string; email: string | null; role: StaffRole; has_pin: number; is_active: number; last_seen_at: string | null }>();
  return results.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    hasPin: row.has_pin === 1,
    isActive: row.is_active === 1,
    lastSeenAt: row.last_seen_at,
  }));
}

export interface NewTeamMember {
  readonly name: string;
  readonly email: string | null;
  readonly role: StaffRole;
  readonly pin: string | null;
}

export async function addTeamMember(tueely: TueelyServerContext, actor: StaffMember, input: NewTeamMember): Promise<TeamResult & { id?: string }> {
  const name = input.name.trim().slice(0, 80);
  if (!name || !isStaffRole(input.role)) return { ok: false, problem: "invalid" };
  if (!canManageRole(actor.role, input.role)) return { ok: false, problem: "cantManage" };
  if (!input.email && !input.pin) return { ok: false, problem: "needEmailOrPin" };
  const email = input.email ? await checkEmail(tueely, input.email, null) : null;
  if (email && !email.ok) return email;
  const pin = input.pin ? await checkPin(tueely, input.pin, null) : null;
  if (pin && !pin.ok) return pin;

  const id = newId();
  const { db, site } = tueely;
  const stored = storedRole(input.role);
  await db.batch([
    db
      .prepare("INSERT INTO core_staff (id, name, email, role, level, pin_hash) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, name, email?.value ?? null, stored.role, stored.level, pin?.value ?? null),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.added", { name, role: site.t(`core.role.${input.role}`) }) }),
  ]);
  return { ok: true, id };
}

/** Changes someone's name, email or role. A new role or email signs them out. */
export async function updateTeamMember(
  tueely: TueelyServerContext,
  actor: StaffMember,
  id: string,
  changes: { readonly name: string; readonly email: string | null; readonly role: StaffRole },
): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  const name = changes.name.trim().slice(0, 80);
  if (!name || !isStaffRole(changes.role)) return { ok: false, problem: "invalid" };
  if (!canManageRole(actor.role, changes.role)) return { ok: false, problem: "cantManage" };
  if (!changes.email && !member.row.hasPin) return { ok: false, problem: "needEmailOrPin" };
  const email = changes.email ? await checkEmail(tueely, changes.email, id) : null;
  if (email && !email.ok) return email;

  const { db, site } = tueely;
  const newEmail = email?.value ?? null;
  const signOut = changes.role !== member.row.role || newEmail !== member.row.email;
  const stored = storedRole(changes.role);
  await db.batch([
    db
      .prepare("UPDATE core_staff SET name = ?, email = ?, role = ?, level = ?, updated_at = ? WHERE id = ?")
      .bind(name, newEmail, stored.role, stored.level, new Date().toISOString(), id),
    ...(signOut ? [endSessionsOf(tueely, id)] : []),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.changed", { name, role: site.t(`core.role.${changes.role}`) }) }),
  ]);
  return { ok: true };
}

/** Gives someone a new PIN, or takes theirs away (null). Signs them out. */
export async function setTeamPin(tueely: TueelyServerContext, actor: StaffMember, id: string, pin: string | null): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  if (!pin && !member.row.email) return { ok: false, problem: "needEmailOrPin" };
  const checked = pin ? await checkPin(tueely, pin, id) : null;
  if (checked && !checked.ok) return checked;
  const { db, site } = tueely;
  await db.batch([
    db.prepare("UPDATE core_staff SET pin_hash = ?, updated_at = ? WHERE id = ?").bind(checked?.value ?? null, new Date().toISOString(), id),
    endSessionsOf(tueely, id),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.pin", { name: member.row.name }) }),
  ]);
  return { ok: true };
}

/** Pauses someone, or lets them back in. Pausing signs them out. */
export async function setTeamActive(tueely: TueelyServerContext, actor: StaffMember, id: string, active: boolean): Promise<TeamResult> {
  const member = await findMember(tueely, actor, id);
  if (!member.ok) return member;
  const { db, site } = tueely;
  await db.batch([
    db.prepare("UPDATE core_staff SET is_active = ?, updated_at = ? WHERE id = ?").bind(active ? 1 : 0, new Date().toISOString(), id),
    ...(active ? [] : [endSessionsOf(tueely, id)]),
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t(active ? "core.activity.resumed" : "core.activity.paused", { name: member.row.name }) }),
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
    activityStatement(db, { actor: actor.name, module: "core", summary: site.t("core.activity.removed", { name: member.row.name }) }),
  ]);
  return { ok: true };
}

/**
 * Saves what each role may do, or goes back to the defaults (null). Only
 * permissions that exist are kept. Applies on everyone's next request.
 *
 * The team page doesn't show permissions of features that are switched off,
 * so those stay as they were, ready for when the feature comes back.
 */
export async function saveRolePermissions(tueely: TueelyServerContext, actor: StaffMember, chosen: RolePermissions | null): Promise<void> {
  const { site, settings } = tueely;
  const value: Partial<Record<AdjustableRole, readonly string[]>> = chosen ? { ...checkRolePermissions(chosen, site.permissions) } : {};
  const all = site.whole.permissions;
  const hidden = [...all.keys()].filter((key) => !site.permissions.has(key));
  if (hidden.length > 0) {
    const before = checkRolePermissions(await settings.get("core.permissions"), all);
    for (const role of Object.keys(value) as AdjustableRole[]) {
      const had = permissionsFor(role, all, before);
      value[role] = [...(value[role] ?? []), ...hidden.filter((key) => had.has(key))];
    }
  }
  await settings.set("core.permissions", value);
  await activityStatement(tueely.db, { actor: actor.name, module: "core", summary: tueely.site.t("core.activity.permissions") }).run();
}

async function findMember(
  tueely: TueelyServerContext,
  actor: StaffMember,
  id: string,
): Promise<{ ok: true; row: TeamMember } | { ok: false; problem: TeamProblem }> {
  if (actor.id === id) return { ok: false, problem: "self" };
  const row = (await listTeam(tueely)).find((member) => member.id === id);
  if (!row) return { ok: false, problem: "notFound" };
  if (!canManageRole(actor.role, row.role)) return { ok: false, problem: "cantManage" };
  return { ok: true, row };
}

async function checkEmail(tueely: TueelyServerContext, typed: string, id: string | null): Promise<{ ok: true; value: string } | { ok: false; problem: TeamProblem }> {
  const email = typed.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, problem: "invalid" };
  if (staffSecrets(tueely.env).adminEmails.includes(email)) return { ok: false, problem: "emailTaken" };
  const other = await tueely.db.prepare("SELECT id FROM core_staff WHERE email = ? AND id IS NOT ?").bind(email, id).first();
  return other ? { ok: false, problem: "emailTaken" } : { ok: true, value: email };
}

async function checkPin(tueely: TueelyServerContext, pin: string, id: string | null): Promise<{ ok: true; value: string } | { ok: false; problem: TeamProblem }> {
  const secrets = staffSecrets(tueely.env);
  if (!secrets.sessionSecret) return { ok: false, problem: "invalid" };
  if (!/^\d{4,8}$/.test(pin)) return { ok: false, problem: "invalid" };
  if (isWeakPin(pin)) return { ok: false, problem: "weakPin" };
  if (secrets.ownerPin === pin) return { ok: false, problem: "pinTaken" };
  const hash = await pinHash(secrets.sessionSecret, pin);
  const other = await tueely.db.prepare("SELECT id FROM core_staff WHERE pin_hash = ? AND id IS NOT ?").bind(hash, id).first();
  return other ? { ok: false, problem: "pinTaken" } : { ok: true, value: hash };
}
