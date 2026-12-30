// The team page: who can sign in, with what role, and what each role may do.
import { useId, useState } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { canManageRole, checkRolePermissions, dateFormat, defaultRolePermissions, isStaffRole, type AdjustableRole, type StaffRole } from "../../core/index.js";
import {
  addTeamMember,
  formOptional,
  formText,
  getTueely,
  isOpenSite,
  letIn,
  listAccessRequests,
  listTeam,
  removeTeamMember,
  requireStaff,
  saveRolePermissions,
  setTeamActive,
  setTeamRole,
  shownTo,
  staffSecrets,
  turnAway,
  updateTeamMember,
  type TeamResult,
} from "../../server/index.js";
import { Badge, Button, Field, IconChevronDown, Input, Notice, Select } from "../../ui/index.js";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, Facts, SaveBar, wordsFor } from "../parts.js";

const WORDS = [
  "core.admin.team",
  "core.admin.teamAbout",
  "core.admin.saved",
  "core.admin.remove",
  "core.admin.optional",
  "core.team.members",
  "core.team.membersAbout",
  "core.team.openTest",
  "core.team.asked",
  "core.team.askedAbout",
  "core.team.letIn",
  "core.team.turnAway",
  "core.team.you",
  "core.team.yourName",
  "core.team.name",
  "core.team.nameHint",
  "core.team.email",
  "core.team.emailHint",
  "core.team.emailNew",
  "core.team.role",
  "core.team.add",
  "core.team.paused",
  "core.team.pause",
  "core.team.resume",
  "core.team.more",
  "core.team.permissions",
  "core.team.permissionsHint",
  "core.team.resetPermissions",
  "core.team.save",
] as const;

/** The page's own address with "https://" left off, as people type it: "example.com/admin". */
const typed = (url: URL, path: string) => `${url.host}${path}`;

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "core.team");
  const tueely = getTueely(context);
  const { site } = tueely;
  const isOpen = isOpenSite(tueely);
  const [members, asked, stored] = await Promise.all([listTeam(tueely), listAccessRequests(tueely), tueely.settings.get("core.permissions")]);
  const chosen = checkRolePermissions(stored, site.permissions);
  const defaults = defaultRolePermissions(site.permissions);
  const roleName = (role: StaffRole) => site.t(`core.role.${role}`);
  const when = dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const seen = (at: string | null) => (at ? site.t("core.team.lastSeen", { when: when.format(new Date(at)) }) : site.t("core.team.never"));
  const here = new Set(members.map((member) => member.email));
  // Owners the site's secrets name have a row once they've signed in. Until then they're listed all the same.
  const awaited = staffSecrets(tueely.env).adminEmails.filter((email) => !here.has(email));
  const columns = site.roles.filter((role): role is AdjustableRole => role !== "owner");

  return {
    canEditPermissions: staff.role === "owner",
    isOpen,
    asked: asked.map(({ googleId, email, askedAt }) => ({ googleId, email, when: site.t("core.team.askedWhen", { when: when.format(new Date(askedAt)) }) })),
    members: [
      ...members.map((member) => {
        const { name, email } = shownTo(tueely, staff, member);
        const isYou = member.id === staff.id;
        return {
          id: member.id,
          name,
          // Their address stands in for a name they don't have, so it isn't said twice.
          email: name === email ? null : email,
          hasName: member.name !== member.email,
          address: isOpen ? null : (member.email ?? ""),
          role: member.role,
          roleName: roleName(member.role),
          note: member.isNamed && !isYou ? site.t("core.team.namedHint") : null,
          problem: member.email ? null : site.t("core.team.needsEmail"),
          roleLabel: site.t("core.team.roleOf", { name }),
          removeConfirm: site.t("core.team.removeConfirm", { name }),
          seen: seen(member.lastSeenAt),
          isActive: member.isActive,
          isYou,
          canManage: !isYou && !member.isNamed && canManageRole(staff.role, member.role),
        };
      }),
      ...awaited.map((email) => ({
        id: email,
        name: shownTo(tueely, staff, { id: "", name: email, email }).name,
        email: null,
        hasName: false,
        address: null,
        role: "owner" as const,
        roleName: roleName("owner"),
        note: site.t("core.team.namedHint"),
        problem: null,
        roleLabel: "",
        removeConfirm: "",
        seen: seen(null),
        isActive: true,
        isYou: false,
        canManage: false,
      })),
    ],
    roles: site.roles.filter((role) => canManageRole(staff.role, role)).map((role) => ({ value: role, label: roleName(role), about: site.t(`core.role.about.${role}`) })),
    addAbout: site.t("core.team.addAbout", { address: typed(new URL(request.url), site.href("core.admin")) }),
    you: site.href("core.you"),
    matrix: {
      roles: columns.map((role) => ({ value: role, label: roleName(role) })),
      // Under each feature's name: a site with everything on has forty of them.
      groups: [...site.modules.map((mod) => ({ name: mod.name, title: mod.title ? site.t(mod.title) : mod.name })), { name: "core", title: site.t("core.group.manage") }]
        .map((group) => ({
          ...group,
          rows: [...site.permissions]
            .filter(([key]) => key.startsWith(`${group.name}.`))
            .map(([key, definition]) => ({
              key,
              label: site.t(definition.label),
              has: Object.fromEntries(columns.map((role) => [role, (chosen[role] ?? defaults[role]).includes(key)])) as Partial<Record<AdjustableRole, boolean>>,
            })),
        }))
        .filter((group) => group.rows.length > 0),
    },
    words: wordsFor(site.t, WORDS),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.team");
  const tueely = getTueely(context);
  const { site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const id = formText(form, "id", 100);
  const role = formText(form, "role", 20);
  const answer = (result: TeamResult, message?: string) =>
    result.ok ? { ok: true as const, ...(message ? { message } : {}) } : { ok: false as const, message: site.t(`core.team.${result.problem}`) };
  const address = typed(new URL(request.url), site.href("core.admin"));

  switch (intent) {
    case "add": {
      if (!isStaffRole(role)) return answer({ ok: false, problem: "invalid" });
      const email = formText(form, "email", 254);
      const name = formText(form, "name", 80);
      return answer(await addTeamMember(tueely, staff, { email, role, name }), site.t("core.team.added", { name: name || email, address }));
    }
    case "letIn": {
      if (!isStaffRole(role)) return answer({ ok: false, problem: "invalid" });
      const email = (await listAccessRequests(tueely)).find((entry) => entry.googleId === id)?.email ?? "";
      return answer(await letIn(tueely, staff, id, role), site.t("core.team.added", { name: email, address }));
    }
    case "turnAway":
      return answer(await turnAway(tueely, id));
    case "role": {
      if (!isStaffRole(role)) return answer({ ok: false, problem: "invalid" });
      const result = await setTeamRole(tueely, staff, id, role);
      const member = (await listTeam(tueely)).find((entry) => entry.id === id);
      return answer(result, member ? site.t("core.team.changed", { name: shownTo(tueely, staff, member).name, role: site.t(`core.role.${role}`) }) : undefined);
    }
    case "update":
      // The address isn't in the form on an open test site, where others' are shortened.
      return answer(await updateTeamMember(tueely, staff, id, { name: formText(form, "name", 80), email: formOptional(form, "email", 254) ?? undefined }));
    case "pause":
    case "resume":
      return answer(await setTeamActive(tueely, staff, id, intent === "resume"));
    case "remove":
      return answer(await removeTeamMember(tueely, staff, id));
    case "permissions":
    case "resetPermissions": {
      if (staff.role !== "owner") return { ok: false as const, message: site.t("core.admin.noAccess") };
      const columns = site.roles.filter((entry) => entry !== "owner");
      const chosen = Object.fromEntries(columns.map((entry) => [entry, form.getAll(`perm:${entry}`).filter((value): value is string => typeof value === "string")]));
      await saveRolePermissions(tueely, staff, intent === "permissions" ? chosen : null);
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
  const { words: w } = data;

  return (
    <AdminPage title={w["core.admin.team"]} description={w["core.admin.teamAbout"]}>
      <ActionNotice result={result} saved={w["core.admin.saved"]} />
      {data.isOpen ? <Notice>{w["core.team.openTest"]}</Notice> : null}

      {data.asked.length > 0 && data.roles.length > 0 ? (
        <AdminSection title={w["core.team.asked"]} description={w["core.team.askedAbout"]} flush>
          <ul>
            {data.asked.map((entry) => (
              <li key={entry.googleId} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-border px-5 py-4 last:border-0 sm:px-6 md:grid-cols-[auto_minmax(0,1fr)_auto]">
                <Initial name={entry.email} />
                <span className="min-w-0">
                  <span className="block break-words font-semibold">{entry.email}</span>
                  <span className="block text-sm text-muted-foreground">{entry.when}</span>
                </span>
                <span className="flex flex-wrap gap-2 max-md:col-start-2">
                  <Form method="post" preventScrollReset className="flex gap-2">
                    <input type="hidden" name="intent" value="letIn" />
                    <input type="hidden" name="id" value={entry.googleId} />
                    <Select name="role" aria-label={w["core.team.role"]} defaultValue={leastOf(data.roles)} className="h-11! w-auto!">
                      <RoleOptions roles={data.roles} />
                    </Select>
                    <Button disabled={busy}>
                      {w["core.team.letIn"]}
                    </Button>
                  </Form>
                  <ActionButton tone="ghost" size="md" className="max-md:-ml-3" fields={{ intent: "turnAway", id: entry.googleId }}>
                    {w["core.team.turnAway"]}
                  </ActionButton>
                </span>
              </li>
            ))}
          </ul>
        </AdminSection>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <AdminSection title={w["core.team.members"]} description={w["core.team.membersAbout"]} flush>
          <ul>
            {data.members.map((member) => (
              <Member key={member.id} member={member} data={data} busy={busy} />
            ))}
          </ul>
        </AdminSection>

        {data.roles.length > 0 ? (
          <AdminSection title={w["core.team.add"]} description={data.addAbout}>
            <Form method="post" className="grid gap-5" key={data.members.length}>
              <input type="hidden" name="intent" value="add" />
              <Field label={w["core.team.email"]} hint={w["core.team.emailHint"]}>
                {(ids) => <Input {...ids} name="email" type="email" autoComplete="off" required maxLength={254} />}
              </Field>
              <RolePicker label={w["core.team.role"]} roles={data.roles} chosen={leastOf(data.roles)} />
              <Field label={`${w["core.team.name"]} (${w["core.admin.optional"]})`} hint={w["core.team.nameHint"]}>
                {(ids) => <Input {...ids} name="name" autoComplete="off" maxLength={80} />}
              </Field>
              <Button disabled={busy} className="w-fit">
                {w["core.team.add"]}
              </Button>
            </Form>
          </AdminSection>
        ) : null}
      </div>

      {data.matrix.roles.length > 0 ? <Permissions data={data} busy={busy} /> : null}
    </AdminPage>
  );
}

type TeamData = Awaited<ReturnType<typeof loader>>;

/** The role to start from: staff where there are any, else the one that can do least. */
const leastOf = (roles: TeamData["roles"]) => (roles.find((role) => role.value === "staff") ?? roles.at(-1))?.value ?? "";

function RoleOptions({ roles, own }: { readonly roles: TeamData["roles"]; readonly own?: { readonly value: string; readonly label: string } }) {
  // Someone can have a role the site doesn't use any more. It's theirs until it's changed.
  const all = own && !roles.some((role) => role.value === own.value) ? [...roles, own] : roles;
  return all.map((role) => (
    <option key={role.value} value={role.value}>
      {role.label}
    </option>
  ));
}

function Initial({ name, strong = false }: { readonly name: string; readonly strong?: boolean }) {
  return (
    <span aria-hidden="true" className={`type-display grid size-11 shrink-0 place-items-center rounded-[min(var(--radius-control),0.625rem)] pt-[0.1em] text-xl uppercase ${strong ? "bg-primary text-primary-foreground" : "bg-primary-soft text-link"}`}>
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
  const { words: w } = data;
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string>(member.role);
  return (
    <li className="border-b border-border last:border-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6 md:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
        <Initial name={member.name} strong={member.role === "owner"} />
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words font-semibold">{member.name}</span>
            {member.isYou ? <Badge>{w["core.team.you"]}</Badge> : null}
            {member.isActive ? null : <Badge tone="danger">{w["core.team.paused"]}</Badge>}
          </span>
          <Facts items={[member.email, member.problem ?? member.seen]} className="mt-0.5 break-words" />
          {member.note ? <span className="mt-0.5 block text-sm text-muted-foreground">{member.note}</span> : null}
        </span>
        {member.canManage ? (
          <Form method="post" preventScrollReset className="flex items-center gap-2 max-md:col-span-2 max-md:col-start-2 max-md:row-start-2">
            <input type="hidden" name="intent" value="role" />
            <input type="hidden" name="id" value={member.id} />
            <Select name="role" aria-label={member.roleLabel} value={role} onChange={(event) => setRole(event.target.value)} className="h-10! w-auto!">
              <RoleOptions roles={data.roles} own={{ value: member.role, label: member.roleName }} />
            </Select>
            {/* A role is a lot to change with one key pressed by accident, so it's asked for. */}
            {role === member.role ? null : (
              <Button disabled={busy} className="h-10!">
                {w["core.team.save"]}
              </Button>
            )}
          </Form>
        ) : (
          <span className="text-[0.9375rem] font-semibold max-md:col-start-3 max-md:row-start-1">{member.roleName}</span>
        )}
        {member.canManage ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            onClick={() => setOpen(!open)}
            className="tap-box flex cursor-pointer items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground max-md:col-start-3 max-md:row-start-1"
          >
            {w["core.team.more"]}
            <IconChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        ) : member.isYou ? (
          <Link to={data.you} className="tap-box text-sm font-semibold text-link underline-offset-4 hover:underline max-md:col-span-2 max-md:col-start-2">
            {w["core.team.yourName"]}
          </Link>
        ) : null}
      </div>
      {member.canManage ? (
        <div id={panel} hidden={!open} className="border-t border-border bg-muted/40 px-5 py-6 sm:px-6">
          <Form method="post" className="grid gap-5">
            <input type="hidden" name="intent" value="update" />
            <input type="hidden" name="id" value={member.id} />
            <Field label={w["core.team.name"]} hint={w["core.team.nameHint"]}>
              {(ids) => <Input {...ids} name="name" defaultValue={member.hasName ? member.name : ""} maxLength={80} />}
            </Field>
            {member.address === null ? null : (
              <Field label={w["core.team.email"]} hint={w["core.team.emailNew"]}>
                {(ids) => <Input {...ids} name="email" type="email" defaultValue={member.address ?? ""} required maxLength={254} />}
              </Field>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy}>{w["core.team.save"]}</Button>
            </div>
          </Form>
          <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-6">
            <ActionButton fields={{ intent: member.isActive ? "pause" : "resume", id: member.id }}>{member.isActive ? w["core.team.pause"] : w["core.team.resume"]}</ActionButton>
            <ActionButton tone="danger" fields={{ intent: "remove", id: member.id }} confirm={member.removeConfirm}>
              {w["core.admin.remove"]}
            </ActionButton>
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Who may do what: a column for each role, a row for each thing. */
function Permissions({ data, busy }: { readonly data: TeamData; readonly busy: boolean }) {
  const { words: w, matrix, canEditPermissions } = data;
  // The save bar appears once there's something to save.
  const [changed, setChanged] = useState(false);
  return (
    <AdminSection title={w["core.team.permissions"]} description={w["core.team.permissionsHint"]} flush>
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
                            defaultChecked={row.has[role.value] ?? false}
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
              {w["core.team.resetPermissions"]}
            </Button>
          </div>
        ) : null}
        {changed ? (
          <div className="sticky bottom-3 px-3 pb-3 sm:bottom-5">
            <SaveBar name="intent" value="permissions" label={w["core.team.save"]} />
          </div>
        ) : null}
      </Form>
    </AdminSection>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
