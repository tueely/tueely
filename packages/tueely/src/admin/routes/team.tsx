// The team page: who can sign in, with what role, and what each role may do.
import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import {
  ADJUSTABLE_ROLES,
  canManageRole,
  checkRolePermissions,
  defaultRolePermissions,
  isStaffRole,
  STAFF_ROLES,
  type AdjustableRole,
  type StaffRole,
} from "../../core/index.js";
import {
  addTeamMember,
  formOptional,
  formText,
  getTueely,
  listTeam,
  removeTeamMember,
  requireStaff,
  saveRolePermissions,
  setTeamActive,
  setTeamPin,
  staffSecrets,
  updateTeamMember,
  type TeamResult,
} from "../../server/index.js";
import { Badge, Button, Field, IconChevronDown, Input } from "../../ui/index.js";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, SaveBar } from "../parts.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "core.team");
  const tueely = getTueely(context);
  const { site } = tueely;
  const secrets = staffSecrets(tueely.env);
  const methods = site.admin?.signIn ?? [];
  const chosen = checkRolePermissions(await tueely.settings.get("core.permissions"), site.permissions);
  const defaults = defaultRolePermissions(site.permissions);
  const roleName = (role: StaffRole) => site.t(`core.role.${role}`);
  const assignable = STAFF_ROLES.filter((role) => canManageRole(staff.role, role));
  const members = await listTeam(tueely);
  const formatter = new Intl.DateTimeFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });

  return {
    me: staff.id,
    canEditPermissions: staff.role === "owner",
    usesEmail: methods.includes("google"),
    usesPin: methods.includes("pin"),
    owners: [
      ...secrets.adminEmails.map((email) => ({ key: email, label: email, detail: site.t("core.team.owner") })),
      ...(secrets.ownerPin && methods.includes("pin") ? [{ key: "pin", label: roleName("owner"), detail: site.t("core.team.ownerPin") }] : []),
    ],
    members: members.map((member) => ({
      ...member,
      roleName: roleName(member.role),
      lastSeen: member.lastSeenAt ? formatter.format(new Date(member.lastSeenAt)) : site.t("core.team.never"),
      canManage: member.id !== staff.id && canManageRole(staff.role, member.role),
    })),
    roles: assignable.map((role) => ({ value: role, label: roleName(role), about: site.t(`core.role.about.${role}`) })),
    matrix: {
      roles: ADJUSTABLE_ROLES.map((role) => ({ value: role, label: roleName(role) })),
      // Under each feature's name: a site with everything on has forty of them.
      groups: [...site.modules.map((mod) => ({ name: mod.name, title: mod.title ? site.t(mod.title) : mod.name })), { name: "core", title: site.t("core.group.manage") }]
        .map((group) => ({
          ...group,
          rows: [...site.permissions]
            .filter(([key]) => key.startsWith(`${group.name}.`))
            .map(([key, definition]) => ({
              key,
              label: site.t(definition.label),
              has: Object.fromEntries(ADJUSTABLE_ROLES.map((role) => [role, (chosen[role] ?? defaults[role]).includes(key)])) as Record<AdjustableRole, boolean>,
            })),
        }))
        .filter((group) => group.rows.length > 0),
    },
    words: {
      title: site.t("core.admin.team"),
      about: site.t("core.admin.teamAbout"),
      members: site.t("core.team.members"),
      ownerHint: site.t("core.team.ownerHint"),
      name: site.t("core.team.name"),
      email: site.t("core.team.email"),
      emailHint: site.t("core.team.emailHint"),
      role: site.t("core.team.role"),
      pin: site.t("core.team.pin"),
      pinHint: site.t("core.team.pinHint"),
      newPin: site.t("core.team.newPin"),
      resetPin: site.t("core.team.resetPin"),
      add: site.t("core.team.add"),
      paused: site.t("core.team.paused"),
      pause: site.t("core.team.pause"),
      resume: site.t("core.team.resume"),
      remove: site.t("core.admin.remove"),
      lastSeen: site.t("core.team.lastSeen"),
      permissions: site.t("core.team.permissions"),
      permissionsHint: site.t("core.team.permissionsHint"),
      reset: site.t("core.team.resetPermissions"),
      save: site.t("core.team.save"),
      saved: site.t("core.admin.saved"),
      edit: site.t("core.admin.edit"),
      removeConfirm: site.t("core.team.removeConfirm"),
      optional: site.t("core.admin.optional"),
    },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.team");
  const tueely = getTueely(context);
  const { site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const id = formText(form, "id", 40);
  const role = formText(form, "role", 20);
  const answer = (result: TeamResult) => (result.ok ? { ok: true as const } : { ok: false as const, message: site.t(`core.team.${result.problem}`) });

  switch (intent) {
    case "add":
      if (!isStaffRole(role)) return answer({ ok: false, problem: "invalid" });
      return answer(
        await addTeamMember(tueely, staff, { name: formText(form, "name", 80), email: formOptional(form, "email", 254), role, pin: formOptional(form, "pin", 8) }),
      );
    case "update":
      if (!isStaffRole(role)) return answer({ ok: false, problem: "invalid" });
      return answer(await updateTeamMember(tueely, staff, id, { name: formText(form, "name", 80), email: formOptional(form, "email", 254), role }));
    case "pin":
      return answer(await setTeamPin(tueely, staff, id, formOptional(form, "pin", 8)));
    case "pause":
    case "resume":
      return answer(await setTeamActive(tueely, staff, id, intent === "resume"));
    case "remove":
      return answer(await removeTeamMember(tueely, staff, id));
    case "permissions":
    case "resetPermissions": {
      if (staff.role !== "owner") return { ok: false as const, message: site.t("core.admin.noAccess") };
      const chosen =
        intent === "permissions"
          ? Object.fromEntries(ADJUSTABLE_ROLES.map((r) => [r, form.getAll(`perm:${r}`).filter((value): value is string => typeof value === "string")]))
          : null;
      await saveRolePermissions(tueely, staff, chosen);
      return { ok: true as const };
    }
    default:
      return answer({ ok: false, problem: "invalid" });
  }
}

export default function TeamPage() {
  const data = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const { words } = data;

  return (
    <AdminPage title={words.title} description={words.about}>
      <ActionNotice result={result} saved={words.saved} />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <AdminSection title={words.members} description={data.owners.length > 0 ? words.ownerHint : undefined} flush>
          <ul>
            {data.owners.map((owner) => (
              <li key={owner.key} className="flex items-center gap-4 border-b border-border px-5 py-4 last:border-0 sm:px-6">
                <Initial name={owner.label} strong />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{owner.label}</span>
                  <span className="block text-sm text-muted-foreground">{owner.detail}</span>
                </span>
              </li>
            ))}
            {data.members.map((member) => (
              <li key={member.id} className="border-b border-border last:border-0">
                <Member member={member} data={data} busy={busy} />
              </li>
            ))}
          </ul>
        </AdminSection>

        {data.roles.length > 0 ? (
          <AdminSection title={words.add}>
            <Form method="post" className="grid gap-5" key={data.members.length}>
              <input type="hidden" name="intent" value="add" />
              <Field label={words.name}>{(ids) => <Input {...ids} name="name" required maxLength={80} />}</Field>
              <RolePicker label={words.role} roles={data.roles} chosen={data.roles.find((role) => role.value === "staff")?.value ?? data.roles[0]?.value ?? ""} />
              {data.usesEmail ? (
                <Field label={`${words.email} (${words.optional})`} hint={words.emailHint}>
                  {(ids) => <Input {...ids} name="email" type="email" />}
                </Field>
              ) : null}
              {data.usesPin ? (
                <Field label={`${words.pin} (${words.optional})`} hint={words.pinHint}>
                  {(ids) => <Input {...ids} name="pin" inputMode="numeric" pattern="[0-9]{4,8}" autoComplete="off" className="max-w-40" />}
                </Field>
              ) : null}
              <Button disabled={busy} className="w-fit">
                {words.add}
              </Button>
            </Form>
          </AdminSection>
        ) : null}
      </div>

      <Permissions data={data} busy={busy} />
    </AdminPage>
  );
}

type TeamData = Awaited<ReturnType<typeof loader>>;

function Initial({ name, strong = false }: { readonly name: string; readonly strong?: boolean }) {
  return (
    <span aria-hidden="true" className={`type-display grid size-11 shrink-0 place-items-center rounded-[min(var(--radius-control),0.625rem)] pt-[0.1em] text-xl ${strong ? "bg-primary text-primary-foreground" : "bg-primary-soft text-link"}`}>
      {name[0]}
    </span>
  );
}

/** What each role is for, said where it's chosen. */
function RolePicker({ label, roles, chosen }: { readonly label: string; readonly roles: TeamData["roles"]; readonly chosen: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <div className="overflow-hidden rounded-[min(var(--radius-card),0.875rem)] border border-border">
        {roles.map((role) => (
          <label key={role.value} className="flex cursor-pointer items-start gap-3 border-b border-border px-4 py-3 last:border-0 has-[:checked]:bg-primary-soft">
            <input type="radio" name="role" value={role.value} defaultChecked={role.value === chosen} required className="mt-1 size-4 shrink-0 accent-[var(--color-foreground)]" />
            <span className="text-sm">
              <span className="block font-semibold">{role.label}</span>
              <span className="block leading-snug text-muted-foreground">{role.about}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Member({ member, data, busy }: { readonly member: TeamData["members"][number]; readonly data: TeamData; readonly busy: boolean }) {
  const { words } = data;
  const line = (
    <>
      <Initial name={member.name} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold">{member.name}</span>
          <Badge>{member.roleName}</Badge>
          {member.isActive ? null : <Badge tone="danger">{words.paused}</Badge>}
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{[member.email, member.hasPin ? words.pin : null, `${words.lastSeen}: ${member.lastSeen}`].filter(Boolean).join(", ")}</span>
      </span>
    </>
  );
  if (!member.canManage) return <div className="flex items-center gap-4 px-5 py-4 sm:px-6">{line}</div>;
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 hover:bg-muted/50 sm:px-6 [&::-webkit-details-marker]:hidden">
        {line}
        <span className="flex items-center gap-1 text-sm font-semibold text-muted-foreground">
          {words.edit}
          <IconChevronDown className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="grid gap-6 border-t border-border bg-muted/40 px-5 py-6 sm:px-6">
        <Form method="post" className="grid gap-5">
          <input type="hidden" name="intent" value="update" />
          <input type="hidden" name="id" value={member.id} />
          <Field label={words.name}>{(ids) => <Input {...ids} name="name" defaultValue={member.name} required maxLength={80} />}</Field>
          {data.usesEmail ? (
            <Field label={words.email} hint={words.emailHint}>
              {(ids) => <Input {...ids} name="email" type="email" defaultValue={member.email ?? ""} />}
            </Field>
          ) : null}
          <RolePicker label={words.role} roles={data.roles} chosen={member.role} />
          <Button disabled={busy} className="w-fit">
            {words.save}
          </Button>
        </Form>
        {data.usesPin ? (
          <Form method="post" className="flex flex-wrap items-start gap-3 border-t border-border pt-6">
            <input type="hidden" name="intent" value="pin" />
            <input type="hidden" name="id" value={member.id} />
            <Field label={words.newPin} hint={words.pinHint} className="min-w-52 flex-1">
              {(ids) => <Input {...ids} name="pin" inputMode="numeric" pattern="[0-9]{4,8}" autoComplete="off" required />}
            </Field>
            <Button tone="secondary" disabled={busy} className="mt-6.5">
              {words.resetPin}
            </Button>
          </Form>
        ) : null}
        <div className="flex flex-wrap gap-2 border-t border-border pt-6">
          <ActionButton fields={{ intent: member.isActive ? "pause" : "resume", id: member.id }}>{member.isActive ? words.pause : words.resume}</ActionButton>
          <ActionButton tone="danger" fields={{ intent: "remove", id: member.id }} confirm={words.removeConfirm.replace("{name}", member.name)}>
            {words.remove}
          </ActionButton>
        </div>
      </div>
    </details>
  );
}

/** Who may do what: a column for each role, a row for each thing. */
function Permissions({ data, busy }: { readonly data: TeamData; readonly busy: boolean }) {
  const { words, matrix, canEditPermissions } = data;
  // The save bar appears once there's something to save.
  const [changed, setChanged] = useState(false);
  return (
    <AdminSection title={words.permissions} description={words.permissionsHint} flush>
      <Form method="post" onChange={() => setChanged(true)} onSubmit={() => setChanged(false)}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[0.9375rem]">
            <thead>
              <tr className="border-b border-border text-[0.8125rem] text-muted-foreground">
                <td className="min-w-56" />
                {matrix.roles.map((role) => (
                  <th key={role.value} scope="col" className="w-24 px-2 py-3 text-center font-semibold last:pr-5 sm:last:pr-6">
                    {role.label}
                  </th>
                ))}
              </tr>
            </thead>
            {matrix.groups.map((group) => (
              <tbody key={group.name}>
                <tr>
                  <th scope="rowgroup" colSpan={matrix.roles.length + 1} className="px-5 pb-1.5 pt-5 text-left font-bold sm:px-6">
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.key} className="border-b border-border hover:bg-muted/40">
                    <th scope="row" className="px-5 py-2.5 text-left font-normal sm:px-6">
                      {row.label}
                    </th>
                    {matrix.roles.map((role) => (
                      <td key={role.value} className="px-2 text-center last:pr-5 sm:last:pr-6">
                        {/* The whole square can be tapped, not just the tick. */}
                        <label className="inline-flex size-10 cursor-pointer items-center justify-center align-middle has-[:disabled]:cursor-default">
                          <input
                            type="checkbox"
                            name={`perm:${role.value}`}
                            value={row.key}
                            defaultChecked={row.has[role.value]}
                            disabled={!canEditPermissions}
                            aria-label={`${role.label}: ${row.label}`}
                            className="size-4.5 cursor-[inherit] accent-[var(--color-link)]"
                          />
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        {canEditPermissions ? (
          <div className="px-5 py-5 sm:px-6">
            <Button tone="ghost" size="sm" name="intent" value="resetPermissions" disabled={busy}>
              {words.reset}
            </Button>
          </div>
        ) : null}
        {changed ? (
          <div className="sticky bottom-3 px-3 pb-3 sm:bottom-5">
            <SaveBar name="intent" value="permissions" label={words.save} />
          </div>
        ) : null}
      </Form>
    </AdminSection>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
