// One page the owner writes: its words and its sections on the left, where
// it shows on the right.
import { useEffect, useState } from "react";
import { Form, redirect, useActionData, useLoaderData, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, JsonField, MarkdownEditor, PhotoField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { editing, editingProblem, formChecked, formText, getTueely, logActivity, photoProblem, readImageField, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, Field, IconExternalLink, IconPlus, Input, Switch, TextArea } from "../../../ui/index.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { ContentsList } from "../contents-list.js";
import { sectionContents } from "../section-contents.js";
import { SectionsEditor, type EditedSection } from "../section-editor.js";
import { sectionSources } from "../section-sources.js";
import { parseSections, readSections } from "../section.js";
import { deletePage, getPage, PAGE_PLACES, savePage, type PagePlace, type WebsitePage } from "../server.js";

const EMPTY: Omit<WebsitePage, "id" | "updatedAt"> = { slug: "", title: "", intro: "", body: "", imageUrl: null, imageAlt: "", place: "footer", showsPeople: false, sections: [], isPublished: true };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const { site, db } = getTueely(context);
  const isNew = params.id === "new";
  const found = isNew ? null : await getPage(db, params.id ?? "");
  const page = isNew ? EMPTY : found;
  if (!page) throw new Response(site.t("website.page.problem.notFound"), { status: 404 });
  return {
    page,
    id: isNew ? null : (params.id ?? null),
    lock: found ? editing("website.page", found.id, found.updatedAt) : null,
    address: page.isPublished && page.slug ? site.href("website.page", { page: page.slug }) : null,
    sources: await sectionSources(context),
    /** The people under the text, when the page shows them. */
    people: await sectionContents(context, staff, { kind: "people", from: "", count: 0 }),
    back: { href: site.href("website.adminPages"), label: site.t("website.admin.pages") },
    words: { delete: site.t("core.admin.delete"), ...wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.see", "website.page.", "website.sections.heading", "website.sections.hint") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const form = await request.formData();
  const id = params.id === "new" ? null : (params.id ?? null);
  const log = (key: string, title: string) => logActivity(db, { actor: staff.name, module: "website", summary: site.t(key, { title }) });

  if (form.get("intent") === "delete" && id) {
    const gone = await deletePage(db, id);
    if (gone) await log("website.activity.pageDeleted", gone.title);
    throw redirect(site.href("website.adminPages"));
  }

  const before = id ? await getPage(db, id) : null;
  const taken = before ? await editingProblem(tueely, form, editing("website.page", before.id, before.updatedAt)) : null;
  if (taken) return { ok: false as const, problem: "taken" as const, message: taken };
  const image = await readImageField(tueely, form, "image", before?.imageUrl ?? null);
  if (!image.ok) return { ok: false as const, problem: "photo" as const, message: photoProblem(tueely, image.problem) };
  const place = formText(form, "place", 10);
  // The first part of every address the site's own pages have: a page there could never be seen.
  const reserved = new Set(site.whole.routes.map((route) => route.resolvedPath.split("/")[0] ?? "").filter((part) => part && !part.startsWith(":")));
  const saved = await savePage(
    db,
    id,
    {
      title: formText(form, "title", 120),
      slug: formText(form, "slug", 80),
      intro: formText(form, "intro", 300),
      body: formText(form, "body", 100_000),
      imageUrl: image.url,
      imageAlt: formText(form, "imageAlt", 200),
      place: PAGE_PLACES.includes(place as PagePlace) ? (place as PagePlace) : "none",
      showsPeople: formChecked(form, "showsPeople"),
      sections: readSections(parseSections(formText(form, "sections", 1_000_000))),
      isPublished: formChecked(form, "isPublished"),
    },
    reserved,
  );
  if (!saved.ok) return { ok: false as const, problem: saved.problem, message: site.t(`website.page.problem.${saved.problem}`) };
  await log("website.activity.page", formText(form, "title", 120));
  if (!id) throw redirect(`${site.href("website.adminPage", { id: saved.id })}?saved`);
  return { ok: true as const, problem: null };
}

export default function AdminPageEditor() {
  const { page, id, lock, address, back, sources, people, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const [search] = useSearchParams();
  const [sections, setSections] = useState<EditedSection[]>([...page.sections]);
  const [showsPeople, setShowsPeople] = useState(page.showsPeople);
  // An empty box as high as the window would hide what the page does have.
  const [hasText, setHasText] = useState(page.body !== "" || (page.sections.length === 0 && !page.showsPeople));
  // What's saved is tidied on the way: half a button goes. Start from that again.
  const kept = JSON.stringify(page.sections);
  useEffect(() => setSections(JSON.parse(kept) as EditedSection[]), [kept]);
  const problem = result && !result.ok ? result.problem : null;
  const errorFor = (name: string) => (problem === name && result && !result.ok ? { error: result.message } : {});

  return (
    <AdminPage
      title={id ? page.title : words["website.page.add"]}
      back={back}
      actions={
        address ? (
          <a href={address} className={buttonClass("secondary", "sm")}>
            <IconExternalLink className="size-4" />
            {words["website.admin.see"]}
          </a>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (search.has("saved") ? { ok: true } : null)} saved={word("core.admin.saved")} />
      <UnsavedGuard form="page-form" />
      <EditingLock editing={lock} form="page-form">
        <Form method="post" encType="multipart/form-data" id="page-form" key={id ?? "new"}>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid min-w-0 gap-6">
              <AdminSection>
                <div className="grid gap-5">
                  <Field label={words["website.page.title"]} {...errorFor("title")}>
                    {(ids) => <Input {...ids} name="title" defaultValue={page.title} required maxLength={120} className="h-13! text-lg! font-semibold" />}
                  </Field>
                  <Field label={words["website.page.intro"]} hint={words["website.page.introHint"]}>
                    {(ids) => <TextArea {...ids} name="intro" defaultValue={page.intro} maxLength={300} rows={2} />}
                  </Field>
                  {hasText ? (
                    <MarkdownEditor name="body" label={words["website.page.body"]} defaultValue={page.body} rows={(page.sections.length > 0 || page.showsPeople) && page.body.length < 400 ? 6 : 14} />
                  ) : (
                    <Button type="button" tone="secondary" size="sm" className="w-fit" onClick={() => setHasText(true)}>
                      <IconPlus className="size-4" />
                      {words["website.page.addBody"]}
                    </Button>
                  )}
                </div>
              </AdminSection>
              <AdminSection flush>
                <div className={`px-5 py-4 sm:px-6 ${showsPeople ? "border-b border-border" : ""}`}>
                  <Switch name="showsPeople" value="1" checked={showsPeople} onChange={(event) => setShowsPeople(event.target.checked)} label={words["website.page.showsPeople"]} {...(showsPeople ? { hint: words["website.page.showsPeopleHint"] } : {})} />
                </div>
                {showsPeople && people ? <ContentsList contents={people} sources={sources} from={{ title: page.title || words["website.page.add"] }} /> : null}
              </AdminSection>
              <AdminSection title={words["website.sections.heading"]} description={words["website.sections.hintPage"]} flush>
                <JsonField name="sections" value={sections} />
                <SectionsEditor page={page.title || words["website.page.add"]} sections={sections} onChange={setSections} sources={sources} />
              </AdminSection>
            </div>
            <div className="grid gap-6">
              <AdminSection title={words["website.page.settings"]}>
                <div className="grid gap-5">
                  <Switch name="isPublished" value="1" defaultChecked={page.isPublished} label={words["website.page.publish"]} />
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">{words["website.page.place"]}</legend>
                    <div className="grid gap-2 text-[0.9375rem]">
                      {PAGE_PLACES.map((place) => (
                        <label key={place} className="tap-box flex cursor-pointer items-start gap-2.5 leading-snug">
                          <input type="radio" name="place" value={place} defaultChecked={page.place === place} className="mt-0.5 size-4 shrink-0 accent-[var(--color-foreground)]" />
                          {words[`website.page.place.${place}`]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <Field label={words["website.page.slug"]} hint={words["website.page.slugHint"]} {...errorFor("slug")} {...errorFor("slugTaken")}>
                    {(ids) => <Input {...ids} name="slug" defaultValue={page.slug} maxLength={80} placeholder="about" />}
                  </Field>
                </div>
              </AdminSection>
              <AdminSection>
                <div className="grid gap-4">
                  <PhotoField name="image" label={words["website.page.photo"]} current={page.imageUrl} {...errorFor("photo")} />
                  <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                    {(ids) => <Input {...ids} name="imageAlt" defaultValue={page.imageAlt} maxLength={200} />}
                  </Field>
                </div>
              </AdminSection>
            </div>
          </div>
        </Form>
        <SaveBar form="page-form">
          {id ? (
            <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(words["website.page.deleteConfirm"], { title: page.title })}>
              {words.delete}
            </ActionButton>
          ) : null}
        </SaveBar>
      </EditingLock>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
