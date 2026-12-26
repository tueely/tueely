// Questions people ask, and the answers.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EditRow, EmptyState, fillWords, MoveButtons, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { formChecked, formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { readHelp, type HelpSettings } from "../help.js";
import { Badge, Button, Field, IconHome, Input, Switch, TextArea } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { deleteFaq, listFaqs, moveEntry, saveFaq, type Faq } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, db, settings } = getTueely(context);
  return {
    faqs: await listFaqs(db, { includeHidden: true }),
    help: readHelp(await settings.get<unknown>("website.help")),
    tabs: websiteTabs(site, "website.adminFaqs"),
    words: { edit: site.t("core.admin.edit"), delete: site.t("core.admin.delete"), hidden: site.t("website.page.draft"), ...wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.faq.") },
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const { site, db, settings } = getTueely(context);
  const form = await request.formData();
  const id = formText(form, "id", 40) || null;
  const intent = formText(form, "intent", 10);
  if (intent === "help") {
    await settings.set("website.help", readHelp({ on: formChecked(form, "on"), note: formText(form, "note", 160) }));
    await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.help") });
    return { ok: true as const };
  }
  if (intent === "move" && id) {
    await moveEntry(db, "faqs", id, form.get("by") === "-1" ? -1 : 1);
    return { ok: true as const };
  }
  if (intent === "delete" && id) await deleteFaq(db, id);
  else {
    const saved = await saveFaq(db, id, {
      question: formText(form, "question", 200),
      answer: formText(form, "answer", 4000),
      topic: formText(form, "topic", 60),
      isVisible: formChecked(form, "isVisible"),
      isFeatured: formChecked(form, "isFeatured"),
    });
    if (!saved) return { ok: false as const, message: site.t("website.faq.invalid") };
  }
  await logActivity(db, { actor: staff.name, module: "website", summary: site.t("website.activity.faqs") });
  return { ok: true as const };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function AdminFaqs() {
  const { faqs, help, tabs, words } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const topics = [...new Set(faqs.map((faq) => faq.topic).filter(Boolean))];
  return (
    <AdminPage title={words["website.admin.faqs"]} description={words["website.admin.faqsAbout"]}>
      <WebsiteTabs tabs={tabs} />
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      <datalist id="faq-topics">
        {topics.map((topic) => (
          <option key={topic} value={topic} />
        ))}
      </datalist>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminSection flush>
          {faqs.length === 0 ? <EmptyState>{words["website.faq.none"]}</EmptyState> : null}
          <ul>
            {faqs.map((faq, index) => (
              <EditRow
                key={faq.id}
                label={words.edit}
                summary={
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2.5">
                      <span className="font-semibold leading-snug">
                        {faq.question}
                        {faq.isFeatured ? <IconHome label={words["website.faq.featured"]} className="ml-2 inline size-4 align-[-0.15em] text-link" /> : null}
                      </span>
                      {faq.isVisible ? null : <Badge>{words.hidden}</Badge>}
                    </span>
                    {faq.topic ? <span className="block text-sm text-muted-foreground">{faq.topic}</span> : null}
                  </span>
                }
                actions={<MoveButtons id={faq.id} name={faq.question} first={index === 0} last={index === faqs.length - 1} />}
              >
                <FaqForm faq={faq} words={words} />
              </EditRow>
            ))}
          </ul>
        </AdminSection>
        <div className="grid gap-6">
          <AdminSection title={words["website.faq.add"]}>
            <FaqForm key={faqs.length} faq={null} words={words} />
          </AdminSection>
          <HelpForm help={help} words={words} />
        </div>
      </div>
    </AdminPage>
  );
}

function HelpForm({ help, words }: { readonly help: HelpSettings; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <AdminSection title={words["website.faq.help"]} description={words["website.faq.helpAbout"]}>
      <Form method="post" preventScrollReset className="grid gap-5">
        <input type="hidden" name="intent" value="help" />
        <Switch name="on" value="1" defaultChecked={help.on} label={words["website.faq.helpOn"]} hint={words["website.faq.helpOrder"]} />
        <Field label={words["website.faq.helpNote"]} hint={words["website.faq.helpNoteHint"]}>
          {(ids) => <Input {...ids} name="note" defaultValue={help.note} maxLength={160} />}
        </Field>
        <Button disabled={busy} className="w-fit">
          {word("core.admin.save")}
        </Button>
      </Form>
    </AdminSection>
  );
}

function FaqForm({ faq, words }: { readonly faq: Faq | null; readonly words: Data["words"] }) {
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <>
      <Form method="post" className="grid gap-5">
        <input type="hidden" name="intent" value="save" />
        {faq ? <input type="hidden" name="id" value={faq.id} /> : null}
        <Field label={words["website.faq.question"]}>{(ids) => <Input {...ids} name="question" defaultValue={faq?.question ?? ""} required maxLength={200} />}</Field>
        <Field label={words["website.faq.answer"]}>{(ids) => <TextArea {...ids} name="answer" defaultValue={faq?.answer ?? ""} required maxLength={4000} rows={5} />}</Field>
        <Field label={words["website.faq.topic"]} hint={words["website.faq.topicHint"]}>
          {(ids) => <Input {...ids} name="topic" list="faq-topics" defaultValue={faq?.topic ?? ""} maxLength={60} />}
        </Field>
        <div className="grid max-w-md gap-4">
          <Switch name="isVisible" value="1" defaultChecked={faq?.isVisible ?? true} label={words["website.faq.visible"]} />
          <Switch name="isFeatured" value="1" defaultChecked={faq?.isFeatured ?? false} label={words["website.faq.featured"]} />
        </div>
        <Button disabled={busy} className="w-fit">
          {faq ? word("core.admin.save") : words["website.faq.add"]}
        </Button>
      </Form>
      {faq ? (
        <div className="mt-6 border-t border-border pt-5">
          <ActionButton tone="danger" fields={{ intent: "delete", id: faq.id }} confirm={words["website.faq.deleteConfirm"]}>
            {words.delete}
          </ActionButton>
        </div>
      ) : null}
    </>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
