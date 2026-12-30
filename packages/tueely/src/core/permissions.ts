/**
 * Who on the staff can do what.
 *
 * Everyone signed in has one role. The owner can do everything. Each module
 * names its permissions ("catalog.edit", "ordering.refunds") and which roles
 * have them until the owner changes that on the team page. What the owner
 * chooses is stored in the setting "core.permissions", and read on every
 * request, so a change applies at once.
 */

/**
 * Roles, most trusted first. Presets rename them: a shop's "staff" is a "Cashier".
 *
 *   owner    everything, always;
 *   manager  runs the place: the catalog, hours, refunds, reports, the website;
 *   editor   runs the website: its pages, posts, events and photos, but no orders or money;
 *   staff    takes and makes orders, answers bookings and messages;
 *   writer   writes posts, which an editor or a manager publishes;
 *   driver   sees the deliveries and marks them delivered.
 */
export type StaffRole = "owner" | "manager" | "editor" | "staff" | "writer" | "driver";

export const STAFF_ROLES: readonly StaffRole[] = Object.freeze(["owner", "manager", "editor", "staff", "writer", "driver"]);

/** Every role but the owner, who always has every permission. */
export type AdjustableRole = Exclude<StaffRole, "owner">;

export const ADJUSTABLE_ROLES: readonly AdjustableRole[] = Object.freeze(["manager", "editor", "staff", "writer", "driver"]);

/**
 * How a role is kept in core_staff. The table's `role` column was made for
 * four roles and other tables refer to it, so it can't be rebuilt to take
 * more. Editors and writers are kept in the `level` column beside it, with
 * the least trusted role in `role`: a site that goes back to an older
 * release gives them less access, never more. `level` also marks owners who
 * are only that for as long as something else says so: see roleNow in
 * server/staff.ts.
 */
export function storedRole(role: StaffRole): { readonly role: "owner" | "manager" | "staff" | "driver"; readonly level: "editor" | "writer" | null } {
  return role === "editor" || role === "writer" ? { role: "driver", level: role } : { role, level: null };
}

export interface PermissionDefinition {
  /** Wording key for what it lets someone do, shown on the team page: "catalog.permission.edit". */
  readonly label: string;
  /** Roles that have it until the owner changes that. The owner always has every permission. */
  readonly roles?: readonly AdjustableRole[];
}

/** What the owner chose for each role: the full list of permissions it has. A role left out keeps its defaults. */
export type RolePermissions = Readonly<Partial<Record<AdjustableRole, readonly string[]>>>;

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

/** Each role's permissions before the owner changes anything, from the definitions. */
export function defaultRolePermissions(all: ReadonlyMap<string, PermissionDefinition>): Record<AdjustableRole, string[]> {
  const roles = Object.fromEntries(ADJUSTABLE_ROLES.map((role) => [role, []])) as unknown as Record<AdjustableRole, string[]>;
  for (const [key, definition] of all) {
    for (const role of definition.roles ?? []) roles[role].push(key);
  }
  return roles;
}

/**
 * Reads what the owner stored, keeping only permissions that exist now (a
 * module switched off takes its permissions with it). Anything unreadable
 * counts as "not changed", so the defaults apply.
 */
export function checkRolePermissions(stored: unknown, all: ReadonlyMap<string, PermissionDefinition>): RolePermissions {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
  const checked: Partial<Record<AdjustableRole, string[]>> = {};
  for (const role of ADJUSTABLE_ROLES) {
    const list = (stored as Record<string, unknown>)[role];
    if (!Array.isArray(list)) continue;
    checked[role] = [...new Set(list.filter((key): key is string => typeof key === "string" && all.has(key)))];
  }
  return checked;
}

/** The permissions someone with this role has right now. */
export function permissionsFor(
  role: StaffRole,
  all: ReadonlyMap<string, PermissionDefinition>,
  chosen: RolePermissions = {},
): ReadonlySet<string> {
  if (role === "owner") return new Set(all.keys());
  return new Set(chosen[role] ?? defaultRolePermissions(all)[role]);
}

/**
 * Whether someone may add, change or remove a team member with this role.
 * Owners manage everyone. Anyone else with the team permission manages
 * only roles below their own, so nobody can give themselves more access.
 */
export function canManageRole(own: StaffRole, target: StaffRole): boolean {
  if (own === "owner") return true;
  return STAFF_ROLES.indexOf(target) > STAFF_ROLES.indexOf(own);
}
