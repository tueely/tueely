// What posts are about.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditRow, EmptyState, fillWords, MoveButtons, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, Field, Input } from "../../../ui/index.js";
import { BLOG_VOCABULARY } from "../index.js";
import { deleteTopic, listTopics, moveTopic, saveTopic, type Topic } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "blog.manage");
  const { db, site } = getTueely(context);
  const topics = await listTopics(db);
  return {
    topics: topics.map((topic) => ({ ...topic, count: topic.posts === 1 ? site.t("blog.topic.postsOne") : site.t("blog.topic.posts", { count: topic.posts }) })),
    back: { href: site.href("blog.admin"), label: site.t("blog.admin.back") },
    words: { edit: site.t("core.admin.edit"), delete: site.t("core.admin.delete"), ...wordsUnder(site.t, BLOG_VOCABULARY, "blog.admin.topics", "blog.topic.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.manage");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const id = formText(form, "id", 40) || null;
  const intent = formText(form, "intent", 10);
  if (intent === "move" && id) {
    await moveTopic(db, id, form.get("by") === "-1" ? -1 : 1);
    return { ok: true as const };
  }
  if (intent === "delete" && id) await deleteTopic(db, id);
  else if (!(await saveTopic(db, id, formText(form, "name", 60), formText(form, "description", 300)))) return { ok: false as const, message: site.t("blog.topic.invalid") };
  await logActivity(db, { actor: staff.name, module: "blog", summary: site.t("blog.activity.topics") });
  return { ok: true as const };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function AdminTopics() {
  const { topics, back, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  return (
    <AdminPage title={w["blog.admin.topics"]} description={w["blog.admin.topicsAbout"]} back={back}>
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminSection flush>
          {topics.length === 0 ? <EmptyState>{w["blog.topic.none"]}</EmptyState> : null}
          <ul>
            {topics.map((topic, index) => (
              <EditRow
                key={topic.id}
                label={w.edit}
                summary={
                  <span className="min-w-0">
                    <span className="block font-semibold">{topic.name}</span>
                    <span className="block text-sm text-muted-foreground">{topic.count}</span>
                  </span>
                }
                actions={<MoveButtons id={topic.id} name={topic.name} first={index === 0} last={index === topics.length - 1} />}
              >
                <TopicForm topic={topic} words={w} />
              </EditRow>
            ))}
          </ul>
        </AdminSection>
        <AdminSection title={w["blog.topic.add"]}>
          <TopicForm key={topics.length} topic={null} words={w} />
        </AdminSection>
      </div>
    </AdminPage>
  );
}

function TopicForm({ topic, words: w }: { readonly topic: Topic | null; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <>
      <Form method="post" className="grid gap-5">
        <input type="hidden" name="intent" value="save" />
        {topic ? <input type="hidden" name="id" value={topic.id} /> : null}
        <Field label={w["blog.topic.name"]}>{(ids) => <Input {...ids} name="name" defaultValue={topic?.name ?? ""} maxLength={60} required />}</Field>
        <Field label={w["blog.topic.description"]}>{(ids) => <Input {...ids} name="description" defaultValue={topic?.description ?? ""} maxLength={300} />}</Field>
        <Button disabled={busy} className="w-fit">
          {topic ? word("core.admin.save") : w["blog.topic.add"]}
        </Button>
      </Form>
      {topic ? (
        <div className="mt-6 border-t border-border pt-5">
          <ActionButton tone="danger" fields={{ intent: "delete", id: topic.id }} confirm={fillWords(w["blog.topic.deleteConfirm"], { name: topic.name })}>
            {w.delete}
          </ActionButton>
        </div>
      ) : null}
    </>
  );
}
