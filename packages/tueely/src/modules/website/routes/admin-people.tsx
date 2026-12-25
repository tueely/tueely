// The people behind the business, for the about page.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditRow, EmptyState, Facts, fillWords, MoveButtons, PhotoField, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formChecked, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { Badge, Button, Field, Input, Photo, Switch, TextArea } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { deletePerson, listPeople, moveEntry, savePerson, type Person } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, db } = getTueely(context);
  return {
    people: await listPeople(db, { includeHidden: true }),
    tabs: websiteTabs(site, "website.adminPeople"),
    words: { edit: site.t("core.admin.edit"), delete: site.t("core.admin.delete"), hidden: site.t("website.page.draft"), ...wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.person.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const form = await request.formData();
  const id = formText(form, "id", 40) || null;
  const intent = formText(form, "intent", 10);
  if (intent === "move" && id) {
    await moveEntry(db, "people", id, form.get("by") === "-1" ? -1 : 1);
    return { ok: true as const };
  }
  if (intent === "delete" && id) await deletePerson(db, id);
  else {
    const before = id ? (await listPeople(db, { includeHidden: true })).find((person) => person.id === id) : undefined;
    const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
    if (!image.ok) return { ok: false as const, message: photoProblem(tueely, image.problem) };
    const saved = await savePerson(db, id, { name: formText(form, "name", 80), role: formText(form, "role", 80), team: formText(form, "team", 80), bio: formText(form, "bio", 5000), imageUrl: image.url, isVisible: formChecked(form, "isVisible") });
    if (!saved) return { ok: false as const, message: site.t("website.person.invalid") };
  }
  await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.people") });
  return { ok: true as const };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function AdminPeople() {
  const { people, tabs, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  return (
    <AdminPage title={words["website.admin.people"]} description={words["website.admin.peopleAbout"]}>
      <WebsiteTabs tabs={tabs} />
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <datalist id="teams">
        {[...new Set(people.map((person) => person.team))].filter(Boolean).map((team) => (
          <option key={team} value={team} />
        ))}
      </datalist>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminSection flush>
          {people.length === 0 ? <EmptyState>{words["website.person.none"]}</EmptyState> : null}
          <ul>
            {people.map((person, index) => (
              <EditRow
                key={person.id}
                label={words.edit}
                summary={
                  <>
                    <Photo src={person.imageUrl} alt="" name={person.name} className="size-12 shrink-0 rounded-[min(var(--radius-photo),0.625rem)]" />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2.5">
                        <span className="font-semibold">{person.name}</span>
                        {person.isVisible ? null : <Badge>{words.hidden}</Badge>}
                      </span>
                      <Facts items={[person.role, person.team]} />
                    </span>
                  </>
                }
                actions={<MoveButtons id={person.id} name={person.name} first={index === 0} last={index === people.length - 1} />}
              >
                <PersonForm person={person} words={words} />
              </EditRow>
            ))}
          </ul>
        </AdminSection>
        <AdminSection title={words["website.person.add"]}>
          <PersonForm key={people.length} person={null} words={words} />
        </AdminSection>
      </div>
    </AdminPage>
  );
}

function PersonForm({ person, words }: { readonly person: Person | null; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <>
      <Form method="post" encType="multipart/form-data" className="grid gap-5">
        <input type="hidden" name="intent" value="save" />
        {person ? <input type="hidden" name="id" value={person.id} /> : null}
        <Field label={words["website.person.name"]}>{(ids) => <Input {...ids} name="name" defaultValue={person?.name ?? ""} required maxLength={80} />}</Field>
        <Field label={words["website.person.role"]}>{(ids) => <Input {...ids} name="role" defaultValue={person?.role ?? ""} maxLength={80} />}</Field>
        <Field label={words["website.person.team"]} hint={words["website.person.teamHint"]}>
          {(ids) => <Input {...ids} name="team" defaultValue={person?.team ?? ""} list="teams" maxLength={80} />}
        </Field>
        <Field label={words["website.person.bio"]} hint={words["website.person.bioHint"]}>
          {(ids) => <TextArea {...ids} name="bio" defaultValue={person?.bio ?? ""} maxLength={5000} rows={5} />}
        </Field>
        <PhotoField name="image" label={words["website.person.photo"]} current={person?.imageUrl ?? null} shape="aspect-square" className="max-w-56" />
        <Switch name="isVisible" value="1" defaultChecked={person?.isVisible ?? true} label={words["website.person.visible"]} className="max-w-md" />
        <Button disabled={busy} className="w-fit">
          {person ? word("core.admin.save") : words["website.person.add"]}
        </Button>
      </Form>
      {person ? (
        <div className="mt-6 border-t border-border pt-5">
          <ActionButton tone="danger" fields={{ intent: "delete", id: person.id }} confirm={fillWords(words["website.person.deleteConfirm"], { name: person.name })}>
            {words.delete}
          </ActionButton>
        </div>
      ) : null}
    </>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
