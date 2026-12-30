// Where a post is written. The words are on the left; when it goes up, what
// it's about and its photo are on the right. What the buttons are depends on
// who's looking: a writer sends it for review, an editor publishes it.
import { useState } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigation, useSearchParams, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditingLock, fillWords, MarkdownEditor, PhotoField, SaveBar, UnsavedGuard, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { dateFormat, markdownText } from "../../../core/index.js";
import { editing, editingProblem, formChecked, formText, getTueely, logActivity, photoProblem, publicName, readImageField, requireStaff, staffPicture } from "../../../server/index.js";
import { Badge, Button, buttonClass, Checkbox, Disclosure, Field, IconExternalLink, IconEye, IconHistory, Input, Markdown, Notice, PictureButton, Select, Switch, TextArea } from "../../../ui/index.js";
import { BLOG_VOCABULARY } from "../index.js";
import { canRead, deletePost, getPost, listTopics, movePost, POST_MOVES, postPicture, postPowers, postState, readLocalTime, savePost, writeLocalTime, type Post, type PostMove } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const EMPTY: Omit<Post, "id" | "createdAt" | "updatedAt"> = {
  slug: "",
  title: "",
  excerpt: "",
  body: "",
  coverUrl: null,
  coverAlt: "",
  topic: null,
  topicId: null,
  alsoAbout: [],
  author: "",
  staffId: null,
  status: "draft",
  publishedAt: null,
  isFeatured: false,
  readingMinutes: 1,
  updatedBy: "",
  seoTitle: "",
  seoDescription: "",
  feedback: "",
  version: 0,
};

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.write");
  const { db, site } = getTueely(context);
  const isNew = params.id === "new";
  const [post, topics] = await Promise.all([isNew ? { ...EMPTY, author: publicName(staff.name) } : getPost(db, params.id ?? ""), listTopics(db)]);
  if (!post) throw new Response(site.t("blog.problem.notFound"), { status: 404 });
  const powers = postPowers(staff, isNew ? null : post);
  if (!isNew && !canRead(staff, post)) throw new Response(site.t("blog.problem.notAllowed"), { status: 403 });
  const { timezone, locale } = site.site;
  const state = postState(post);
  const long = dateFormat(locale, { dateStyle: "full", timeStyle: "short", timeZone: timezone });
  const address = post.slug ? site.href("blog.post", { post: post.slug }) : null;
  return {
    id: isNew ? null : (params.id ?? null),
    lock: isNew || !powers.edit ? null : editing("blog.post", params.id ?? ""),
    post,
    powers,
    state,
    stateLabel: site.t(`blog.state.${state}`),
    stateTime: post.publishedAt && (state === "scheduled" || state === "published") ? site.t(state === "scheduled" ? "blog.admin.goesUp" : "blog.admin.wentUp", { when: long.format(new Date(post.publishedAt)) }) : null,
    when: state === "scheduled" && post.publishedAt ? writeLocalTime(post.publishedAt, timezone) : "",
    topics: topics.map(({ id, name }) => ({ id, name })),
    address,
    picture: isNew ? null : await staffPicture(context, request, staff, postPicture(site, post as Post)),
    versionsHref: isNew ? null : site.href("blog.adminVersions", { id: params.id ?? "" }),
    back: { href: site.href("blog.admin"), label: site.t("blog.admin.back") },
    words: { ...wordsUnder(site.t, BLOG_VOCABULARY, "blog.write.", "blog.field.", "blog.saved."), add: site.t("blog.admin.add") },
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.write");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const intent = formText(form, "intent", 20) || "save";
  let id = params.id === "new" ? null : (params.id ?? null);
  const before = id ? await getPost(db, id) : null;
  if (id && !before) return { ok: false as const, field: null, message: site.t("blog.problem.notFound") };
  const powers = postPowers(staff, before);
  const refused = { ok: false as const, field: null, message: site.t("blog.problem.notAllowed") };
  const log = (key: string, title: string, values: Record<string, string> = {}) => logActivity(db, { actor: staff.name, module: "blog", summary: site.t(`blog.activity.${key}`, { title, ...values }) });

  if (intent === "delete") {
    if (!id || !before || !powers.remove) return refused;
    await deletePost(db, id);
    await log("delete", before.title);
    throw redirect(site.href("blog.admin"));
  }

  const move = intent in POST_MOVES ? (intent as PostMove) : null;
  if (move && !powers[POST_MOVES[move].needs]) return refused;
  if (!move && !powers.edit) return refused;

  // When it goes up, for publishing. Read first, so a slip there doesn't half-save the post.
  const whenText = formText(form, "when", 20);
  const at = move === "publish" && whenText ? readLocalTime(whenText, site.site.timezone) : null;
  if (at === undefined) return { ok: false as const, field: "when", message: site.t("blog.problem.when") };

  // The buttons that move a post save its words too, when the form came with them.
  let title = before?.title ?? "";
  if (powers.edit && form.has("title")) {
    const problem = id ? await editingProblem(tueely, form, editing("blog.post", id)) : null;
    if (problem) return { ok: false as const, field: null, message: problem };
    const image = await readImageField(tueely, form, "cover", before?.coverUrl ?? null);
    if (!image.ok) return { ok: false as const, field: "cover", message: photoProblem(tueely, image.problem) };
    title = formText(form, "title", 200);
    const body = formText(form, "body", 200_000);
    if (move === "publish" && !body) return { ok: false as const, field: "body", message: site.t("blog.problem.body") };
    const topic = formText(form, "topic", 40);
    const saved = await savePost(
      db,
      id,
      {
        title,
        excerpt: formText(form, "excerpt", 400),
        body,
        coverUrl: image.url,
        coverAlt: formText(form, "coverAlt", 200),
        topicId: (await listTopics(db)).some((entry) => entry.id === topic) ? topic : null,
        // Boxes left empty send nothing, so the topic beside them says whether they were there.
        ...(form.has("topic") ? { alsoAbout: form.getAll("alsoAbout").map(String).slice(0, 50) } : {}),
        author: formText(form, "author", 80),
        // What's at the top of the blog is for whoever publishes it.
        isFeatured: powers.publish ? formChecked(form, "isFeatured") : (before?.isFeatured ?? false),
        slug: formText(form, "slug", 80),
        seoTitle: formText(form, "seoTitle", 120),
        seoDescription: formText(form, "seoDescription", 300),
      },
      { id: staff.id, name: staff.name },
      before ? Number(formText(form, "version", 10)) : null,
    );
    if (!saved.ok) {
      const message = saved.problem === "conflict" ? site.t("blog.problem.conflict", { name: saved.by }) : site.t(`blog.problem.${saved.problem}`);
      return { ok: false as const, field: saved.problem === "title" ? "title" : null, message };
    }
    if (!move) await log(id ? "save" : "add", title);
    if (!id) {
      id = saved.id;
      if (!move) throw redirect(`${site.href("blog.adminPost", { id })}?done=save`);
    }
  }

  if (move && id) {
    const moved = await movePost(db, id, move, { at: at ?? null, feedback: formText(form, "feedback", 1000) });
    if (!moved) return refused;
    const scheduled = move === "publish" && at && Date.parse(at) > Date.now();
    await log(scheduled ? "schedule" : move, title, scheduled ? { when: dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone }).format(new Date(at)) } : {});
    const done = scheduled ? "schedule" : move;
    if (!before) throw redirect(`${site.href("blog.adminPost", { id })}?done=${done}`);
    return { ok: true as const, message: site.t(`blog.saved.${done}`) };
  }
  return { ok: true as const, message: site.t("blog.saved.save") };
}

const TONES = { draft: "neutral", review: "accent", scheduled: "primary", published: "success", archived: "neutral" } as const;
const FORM = "post-form";

export default function AdminPost() {
  const { id, lock, post, powers, state, stateLabel, stateTime, when, topics, address, picture, versionsHref, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const busy = useNavigation().state !== "idle";
  const [search] = useSearchParams();
  const [count, setCount] = useState(() => wordCount(post.body));
  const [later, setLater] = useState(when);
  const [mainTopic, setMainTopic] = useState(post.topicId ?? "");
  const errorFor = (name: string) => (result && !result.ok && result.field === name ? { error: result.message } : {});
  const done = search.get("done");
  const doneText = done ? (w[`blog.saved.${done}` as keyof typeof w] as string | undefined) : undefined;
  const isLive = state === "published" || state === "scheduled";

  /** A button of the editor's form: saves the words, and does this too. */
  const move = (intent: PostMove, tone: "primary" | "secondary", className = "") => (
    <Button form={FORM} name="intent" value={intent} tone={tone} disabled={busy} className={className}>
      {w[`blog.write.${intent}`]}
    </Button>
  );

  return (
    <AdminPage
      title={id ? post.title : w.add}
      back={back}
      actions={
        id ? (
          <>
            {versionsHref ? (
              <Link to={versionsHref} className={buttonClass("secondary", "sm")}>
                <IconHistory className="size-4" />
                {w["blog.write.versions"]}
              </Link>
            ) : null}
            {address ? (
              <a href={address} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                {state === "published" ? <IconExternalLink className="size-4" /> : <IconEye className="size-4" />}
                {state === "published" ? w["blog.write.see"] : w["blog.write.preview"]}
              </a>
            ) : null}
            <PictureButton picture={picture} tone="secondary" size="sm" />
          </>
        ) : undefined
      }
    >
      <ActionNotice result={result ?? (doneText ? { ok: true, message: doneText } : null)} saved={word("core.admin.saved")} />
      {post.feedback ? (
        <Notice>
          <span className="font-semibold">{w["blog.write.feedbackFrom"]}</span>
          <span className="mt-1 block whitespace-pre-line">{post.feedback}</span>
        </Notice>
      ) : null}
      {powers.edit ? <UnsavedGuard form={FORM} /> : null}

      <EditingLock editing={lock} form={FORM}>
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          {powers.edit ? (
            <Form method="post" encType="multipart/form-data" id={FORM} key={id ?? "new"} className="min-w-0">
              <input type="hidden" name="version" value={post.version} />
              <AdminSection>
                <div className="grid gap-5">
                  <Field label={w["blog.field.title"]} {...errorFor("title")}>
                    {(ids) => <TextArea {...ids} name="title" defaultValue={post.title} required maxLength={200} rows={1} className="field-sizing-content resize-none py-3! text-2xl! font-bold leading-snug!" onKeyDown={(event) => event.key === "Enter" && event.preventDefault()} />}
                  </Field>
                  <MarkdownEditor name="body" label={w["blog.field.body"]} hint={w["blog.field.bodyHint"]} defaultValue={post.body} rows={22} maxLength={200_000} onChange={(text) => setCount(wordCount(text))} aside={<p className="type-figures shrink-0">{fillWords(w["blog.write.words"], { count })}</p>} {...errorFor("body")} />
                  <Field label={w["blog.field.excerpt"]} hint={w["blog.field.excerptHint"]}>
                    {(ids) => <TextArea {...ids} name="excerpt" defaultValue={post.excerpt} maxLength={400} rows={3} />}
                  </Field>
                </div>
              </AdminSection>
            </Form>
          ) : (
            <AdminSection>
              <Notice className="mb-6">{w["blog.write.onlyRead"]}</Notice>
              <Markdown text={post.body} />
            </AdminSection>
          )}

          <div className="grid gap-6">
            <AdminSection title={w["blog.write.publishing"]} actions={<Badge tone={TONES[state]}>{stateLabel}</Badge>}>
              <div className="grid gap-4">
                {stateTime ? <p className="text-[0.9375rem] leading-relaxed">{stateTime}</p> : null}
                {state === "review" && !powers.publish ? <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{w["blog.write.inReview"]}</p> : null}
                {powers.publish && state !== "archived" ? (
                  <>
                    <Field label={w["blog.field.when"]} hint={w["blog.field.whenHint"]} {...errorFor("when")}>
                      {(ids) => <Input {...ids} form={FORM} type="datetime-local" name="when" value={later} onChange={(event) => setLater(event.currentTarget.value)} />}
                    </Field>
                    {powers.edit ? <Switch form={FORM} name="isFeatured" value="1" defaultChecked={post.isFeatured} label={w["blog.field.featured"]} /> : null}
                    {/* Without the right to change its words there's no form to send, so these stand alone. */}
                    {powers.edit ? isLive ? null : move("publish", "primary") : <ActionButton tone="primary" size="md" fields={{ intent: "publish", when: later }}>{w["blog.write.publish"]}</ActionButton>}
                  </>
                ) : null}
                {powers.edit && !powers.publish && state === "draft" ? move("submit", "primary") : null}
                {powers.edit && state === "review" && !powers.publish ? <ActionButton fields={{ intent: "withdraw" }}>{w["blog.write.withdraw"]}</ActionButton> : null}
                {powers.publish && state === "review" ? (
                  <Form method="post" className="grid gap-3 border-t border-border pt-4">
                    <input type="hidden" name="intent" value="sendBack" />
                    <Field label={w["blog.write.feedback"]}>{(ids) => <TextArea {...ids} name="feedback" rows={3} maxLength={1000} required />}</Field>
                    <Button tone="secondary" disabled={busy}>
                      {w["blog.write.sendBack"]}
                    </Button>
                  </Form>
                ) : null}
                {powers.publish && isLive ? (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                    <ActionButton fields={{ intent: "unpublish" }} confirm={w["blog.write.unpublishConfirm"]}>
                      {w["blog.write.unpublish"]}
                    </ActionButton>
                    <ActionButton fields={{ intent: "archive" }}>{w["blog.write.archive"]}</ActionButton>
                  </div>
                ) : null}
                {powers.publish && state === "archived" ? <ActionButton fields={{ intent: "restore" }}>{w["blog.write.restore"]}</ActionButton> : null}
              </div>
            </AdminSection>

            {powers.edit ? (
              <>
                <AdminSection title={w["blog.write.about"]}>
                  <div className="grid gap-5">
                    <PhotoField form={FORM} name="cover" label={w["blog.field.cover"]} current={post.coverUrl} shape="aspect-[3/2]" {...errorFor("cover")} />
                    <Field label={word("core.photo.alt")} hint={word("core.photo.altHint")}>
                      {(ids) => <Input {...ids} form={FORM} name="coverAlt" defaultValue={post.coverAlt} maxLength={200} />}
                    </Field>
                    {topics.length > 0 ? (
                      <Field label={w["blog.field.topic"]}>
                        {(ids) => (
                          <Select {...ids} form={FORM} name="topic" value={mainTopic} onChange={(event) => setMainTopic(event.target.value)}>
                            <option value="">{w["blog.field.noTopic"]}</option>
                            {topics.map((topic) => (
                              <option key={topic.id} value={topic.id}>
                                {topic.name}
                              </option>
                            ))}
                          </Select>
                        )}
                      </Field>
                    ) : null}
                    {topics.length > 1 ? (
                      <fieldset className="min-w-0">
                        <legend className="text-sm font-semibold">{w["blog.field.alsoAbout"]}</legend>
                        <p className="mb-2.5 mt-0.5 text-[0.8125rem] leading-snug text-muted-foreground">{w["blog.field.alsoAboutHint"]}</p>
                        <div className="grid gap-2.5">
                          {topics.map((topic) =>
                            topic.id === mainTopic ? null : (
                              <Checkbox key={topic.id} form={FORM} name="alsoAbout" value={topic.id} defaultChecked={post.alsoAbout.some((other) => other.id === topic.id)} label={<span className="font-normal">{topic.name}</span>} />
                            ),
                          )}
                        </div>
                      </fieldset>
                    ) : null}
                    <Field label={w["blog.field.author"]}>{(ids) => <Input {...ids} form={FORM} name="author" defaultValue={post.author} maxLength={80} />}</Field>
                  </div>
                </AdminSection>
                <AdminSection>
                  <Disclosure large label={w["blog.field.seo"]}>
                    <div className="mt-5 grid gap-5">
                      <Field label={w["blog.field.slug"]} hint={w["blog.field.slugHint"]}>
                        {(ids) => <Input {...ids} form={FORM} name="slug" defaultValue={post.slug} maxLength={80} />}
                      </Field>
                      <Field label={w["blog.field.seoTitle"]}>{(ids) => <Input {...ids} form={FORM} name="seoTitle" defaultValue={post.seoTitle} maxLength={120} />}</Field>
                      <Field label={w["blog.field.seoDescription"]}>
                        {(ids) => <TextArea {...ids} form={FORM} name="seoDescription" defaultValue={post.seoDescription} maxLength={300} rows={3} />}
                      </Field>
                    </div>
                  </Disclosure>
                </AdminSection>
              </>
            ) : null}
          </div>
        </div>

        {powers.edit ? (
          <SaveBar form={FORM} name="intent" value={isLive && powers.publish && later !== when ? "publish" : "save"} label={state === "draft" ? w["blog.write.saveDraft"] : w["blog.write.save"]}>
            {/* On a wide screen the same button is beside the text, under "Publishing". */}
            {!isLive && powers.publish ? move("publish", "secondary", "xl:hidden") : null}
            {state === "draft" && !powers.publish ? move("submit", "secondary", "xl:hidden") : null}
            {powers.remove ? (
              <ActionButton tone="ghost" size="md" className="text-danger" fields={{ intent: "delete" }} confirm={fillWords(w["blog.write.deleteConfirm"], { title: post.title })}>
                {w["blog.write.delete"]}
              </ActionButton>
            ) : null}
          </SaveBar>
        ) : powers.remove ? (
          <div>
            <ActionButton tone="danger" fields={{ intent: "delete" }} confirm={fillWords(w["blog.write.deleteConfirm"], { title: post.title })}>
              {w["blog.write.delete"]}
            </ActionButton>
          </div>
        ) : null}
      </EditingLock>
    </AdminPage>
  );
}

/** The words people read, without the marks and the photos' addresses. */
function wordCount(text: string): number {
  const words = markdownText(text);
  return words ? words.split(" ").length : 0;
}
