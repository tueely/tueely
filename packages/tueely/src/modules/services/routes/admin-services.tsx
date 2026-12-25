// The list of what the business does, in the order the site shows it, and
// the headings it's under.
import { Form, Link, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditRow, EmptyState, fillWords, MoveButtons, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, buttonClass, Field, IconExternalLink, IconPlus, Input, Photo } from "../../../ui/index.js";
import { SERVICES_VOCABULARY } from "../index.js";
import { deleteServiceGroup, listServiceGroups, listServices, moveService, moveServiceGroup, saveServiceGroup, serviceFacts, underHeadings, type ServiceGroup } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "services.edit");
  const { db, site } = getTueely(context);
  const [services, groups] = await Promise.all([listServices(db, { includeHidden: true }), listServiceGroups(db)]);
  return {
    lists: underHeadings(services, groups).map(({ group, services: list }) => ({
      id: group?.id ?? "",
      name: group?.name ?? null,
      services: list.map((service) => ({
        id: service.id,
        name: service.name,
        imageUrl: service.imageUrl,
        facts: serviceFacts(site, service).join(", "),
        isVisible: service.isVisible,
        isFeatured: service.isFeatured,
        href: site.href("services.adminItem", { id: service.id }),
      })),
    })),
    groups,
    newHref: site.href("services.adminItem", { id: "new" }),
    see: site.href("services.index"),
    words: { edit: site.t("core.admin.edit"), delete: site.t("core.admin.delete"), title: site.t("services.title"), ...wordsUnder(site.t, SERVICES_VOCABULARY, "services.admin.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "services.edit");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const intent = formText(form, "intent", 20);
  const id = formText(form, "id", 40);
  const by = form.get("by") === "-1" ? -1 : 1;
  if (intent === "move" && form.get("list") === "groups") await moveServiceGroup(db, id, by);
  else if (intent === "move") await moveService(db, id, by);
  else {
    if (intent === "deleteGroup") await deleteServiceGroup(db, id);
    else if (!(await saveServiceGroup(db, id || null, formText(form, "name", 80), formText(form, "description", 300)))) return { ok: false as const, message: site.t("services.problem.group") };
    await logActivity(db, { actor: staff.name, module: "services", summary: site.t("services.activity.groups") });
  }
  return { ok: true as const };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function AdminServices() {
  const { lists, groups, newHref, see, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const add = (
    <Link to={newHref} className={buttonClass("primary", lists.length > 0 ? "md" : "lg")}>
      <IconPlus className="size-4.5" />
      {w["services.admin.add"]}
    </Link>
  );
  return (
    <AdminPage
      title={w.title}
      description={w["services.admin.about"]}
      actions={
        lists.length > 0 ? (
          <>
            <a href={see} className={buttonClass("secondary")}>
              <IconExternalLink className="size-4" />
              {w["services.admin.see"]}
            </a>
            {add}
          </>
        ) : undefined
      }
    >
      <ActionNotice result={result && !result.ok ? result : null} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          {lists.length === 0 ? (
            <AdminSection flush>
              <EmptyState action={add}>{w["services.admin.none"]}</EmptyState>
            </AdminSection>
          ) : null}
          {lists.map((list) => (
            <AdminSection key={list.id} flush {...(groups.length > 0 ? { title: list.name ?? w["services.admin.noGroup"] } : {})}>
              <ul>
                {list.services.map((service, index) => (
                  <li key={service.id} className="flex items-center gap-3 border-b border-border pr-3 last:border-0">
                    <Link to={service.href} className="flex min-w-0 flex-1 items-center gap-4 px-5 py-3.5 hover:bg-muted/50 sm:px-6">
                      <Photo src={service.imageUrl} alt="" name={service.name} className="size-14 shrink-0 rounded-[min(var(--radius-photo),0.625rem)]" />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <span className="font-semibold">{service.name}</span>
                          {service.isVisible ? null : <Badge>{w["services.admin.hidden"]}</Badge>}
                          {service.isFeatured && service.isVisible ? <Badge tone="accent">{w["services.admin.featured"]}</Badge> : null}
                        </span>
                        <span className="type-figures block truncate text-sm text-muted-foreground">{service.facts}</span>
                      </span>
                    </Link>
                    <MoveButtons id={service.id} name={service.name} first={index === 0} last={index === list.services.length - 1} />
                  </li>
                ))}
              </ul>
            </AdminSection>
          ))}
        </div>
        <AdminSection title={w["services.admin.groups"]} description={w["services.admin.groupsHint"]} flush>
          <ul>
            {groups.map((group) => (
              <EditRow key={group.id} label={w.edit} summary={<span className="font-semibold">{group.name}</span>}>
                <GroupForm group={group} words={w} />
              </EditRow>
            ))}
          </ul>
          <div className={`p-5 sm:p-6 ${groups.length > 0 ? "border-t border-border" : ""}`}>
            <GroupForm key={groups.length} group={null} words={w} />
          </div>
        </AdminSection>
      </div>
    </AdminPage>
  );
}

function GroupForm({ group, words: w }: { readonly group: ServiceGroup | null; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <div className="grid gap-4">
      <Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="saveGroup" />
        {group ? <input type="hidden" name="id" value={group.id} /> : null}
        <Field label={w["services.admin.groupName"]}>{(ids) => <Input {...ids} name="name" defaultValue={group?.name ?? ""} maxLength={80} required />}</Field>
        <Field label={w["services.admin.groupDescription"]}>{(ids) => <Input {...ids} name="description" defaultValue={group?.description ?? ""} maxLength={300} />}</Field>
        <Button tone={group ? "primary" : "secondary"} disabled={busy} className="w-fit">
          {group ? word("core.admin.save") : w["services.admin.addGroup"]}
        </Button>
      </Form>
      {group ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <ActionButton fields={{ intent: "move", list: "groups", id: group.id, by: "-1" }}>{fillWords(word("core.admin.up"), { name: group.name })}</ActionButton>
          <ActionButton fields={{ intent: "move", list: "groups", id: group.id, by: "1" }}>{fillWords(word("core.admin.down"), { name: group.name })}</ActionButton>
          <ActionButton tone="danger" fields={{ intent: "deleteGroup", id: group.id }} confirm={fillWords(w["services.admin.deleteGroup"], { name: group.name })}>
            {w.delete}
          </ActionButton>
        </div>
      ) : null}
    </div>
  );
}
