// The Email page: where notices go, which emails the site sends, the
// automatic replies in the owner's words, and what was sent lately.
import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { CORE_VOCABULARY, dateFormat, isEmailAddress, isMailOn, LONGEST_MAIL_TEXT, MOST_MAIL_ADDRESSES, readMailChoices, type MailChoices, type ResolvedSite } from "../../core/index.js";
import { formChecked, formText, getTueely, isOpenSite, listMail, logActivity, mailSender, noticeAddresses, requireStaff, sendTestMail, shortAddress } from "../../server/index.js";
import { Badge, Button, Field, IconMail, Notice, Switch, TextArea } from "../../ui/index.js";
import { ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, SaveBar, useAdminWords, wordsUnder } from "../parts.js";

/** What each of the mail service's codes comes down to. */
const PROBLEMS: Readonly<Record<string, string>> = {
  E_NOT_SET_UP: "setUp",
  E_TEST_SITE: "testSite",
  E_RECIPIENT_NOT_ALLOWED: "recipient",
  E_RECIPIENT_PLAN_RESTRICTED: "recipient",
  E_SENDER_NOT_VERIFIED: "sender",
  E_SENDER_DOMAIN_NOT_AVAILABLE: "sender",
  E_SENDER_DOMAIN_NOT_CONFIGURED: "sender",
  E_EMAIL_SENDING_NOT_READY: "sender",
  E_SITE_LIMIT: "limit",
  E_DAILY_LIMIT_EXCEEDED: "limit",
  E_RATE_LIMIT_EXCEEDED: "limit",
  E_RECIPIENT_SUPPRESSED: "bounced",
  E_DELIVERY_FAILED: "bounced",
  E_INTERNAL_SERVER_ERROR: "service",
};

const why = (site: ResolvedSite, code: string) => site.t(`core.mail.problem.${PROBLEMS[code] ?? "other"}`, { code });

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "core.settings");
  const tueely = getTueely(context);
  const { site, settings, db } = tueely;
  const [stored, sent] = await Promise.all([settings.get<unknown>("core.mail"), listMail(db)]);
  const choices = readMailChoices(stored);
  const own = site.site.contact?.email;
  const when = dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const mails = [...site.mails.values()].map((mail) => ({
    key: mail.key,
    to: mail.to,
    label: site.t(mail.label),
    on: isMailOn(mail, choices),
    text: choices.texts[mail.key] ?? (mail.text ? site.t(mail.text) : ""),
  }));
  return {
    title: site.t("core.admin.mail"),
    words: wordsUnder(site.t, CORE_VOCABULARY, "core.mail."),
    status: mailSender(tueely) ? { ready: true, text: site.t("core.mail.ready", { from: site.mail?.from ?? "" }) } : { ready: false, text: site.t("core.mail.notReady") },
    to: choices.to.join("\n"),
    testSite: site.env === "dev" ? site.t("core.mail.testSite") : null,
    toHint: own ? site.t("core.mail.toHint", { max: MOST_MAIL_ADDRESSES, email: own }) : site.t("core.mail.toHintNone", { max: MOST_MAIL_ADDRESSES }),
    nobody: noticeAddresses(tueely, choices).length === 0,
    notices: mails.filter((mail) => mail.to === "business"),
    replies: mails.filter((mail) => mail.to === "visitor"),
    sent: sent.map((mail) => ({
      id: mail.id,
      subject: mail.subject,
      // Where anyone can sign in, other people's addresses are shortened: see team.ts.
      to: site.t("core.mail.sentTo", { to: isOpenSite(tueely) ? mail.recipients.split(", ").map(shortAddress).join(", ") : mail.recipients }),
      when: when.format(new Date(mail.createdAt)),
      problem: mail.problem ? why(site, mail.problem) : null,
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "core.settings");
  const tueely = getTueely(context);
  const { site, settings, db } = tueely;
  const form = await request.formData();
  const before = readMailChoices(await settings.get<unknown>("core.mail"));

  if (formText(form, "intent", 20) === "test") {
    const to = noticeAddresses(tueely, before);
    if (to.length === 0) return { ok: false as const, message: site.t("core.mail.toNone") };
    const problem = await sendTestMail(tueely, to);
    return problem ? { ok: false as const, message: site.t("core.mail.testFailed", { why: why(site, problem) }) } : { ok: true as const, message: site.t("core.mail.tested", { to: to.join(", ") }) };
  }

  const to = [...new Set(formText(form, "to", 2000).split(/[\s,;]+/).filter(Boolean).map((address) => address.toLowerCase()))];
  const wrong = to.find((address) => !isEmailAddress(address));
  if (wrong) return { ok: false as const, message: site.t("core.mail.badAddress", { address: wrong }) };
  if (to.length > MOST_MAIL_ADDRESSES) return { ok: false as const, message: site.t("core.mail.tooMany", { max: MOST_MAIL_ADDRESSES }) };

  // What the owner chose for a feature that's off now stays for when it's back on.
  const on: Record<string, boolean> = { ...before.on };
  const texts: Record<string, string> = { ...before.texts };
  for (const mail of site.mails.values()) {
    const chosen = formChecked(form, `on:${mail.key}`);
    delete on[mail.key];
    if (chosen !== isMailOn(mail, { on: {} })) on[mail.key] = chosen;
    if (mail.to !== "visitor" || form.get(`text:${mail.key}`) === null) continue;
    const text = formText(form, `text:${mail.key}`, LONGEST_MAIL_TEXT);
    delete texts[mail.key];
    if (text && text !== (mail.text ? site.t(mail.text) : "")) texts[mail.key] = text;
  }
  await settings.set("core.mail", { to, on, texts } satisfies MailChoices);
  await logActivity(db, { actor: staff.name, module: "core", summary: site.t("core.activity.mail") });
  return { ok: true as const };
}

export default function MailPage() {
  const { title, words, status, testSite, to, toHint, nobody, notices, replies, sent } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const word = useAdminWords();
  const busy = useNavigation().state !== "idle";
  return (
    <AdminPage title={title} description={words["core.mail.intro"]} narrow>
      <ActionNotice result={result} saved={word("core.admin.saved")} />
      {status.ready ? null : <Notice tone="info">{status.text}</Notice>}
      {testSite ? <Notice tone="info">{testSite}</Notice> : null}
      <Form method="post" className="grid gap-6">
        <AdminSection title={words["core.mail.to"]} {...(status.ready ? { description: status.text } : {})}>
          <div className="grid gap-5">
            {nobody ? <Notice tone="info">{words["core.mail.toNone"]}</Notice> : null}
            <Field label={words["core.mail.addresses"]} hint={toHint}>
              {(ids) => <TextArea {...ids} name="to" defaultValue={to} rows={2} maxLength={2000} inputMode="email" autoComplete="off" spellCheck={false} />}
            </Field>
          </div>
        </AdminSection>
        {notices.length > 0 ? (
          <AdminSection title={words["core.mail.notices"]}>
            <ul className="divide-y divide-border">
              {notices.map((mail) => (
                <li key={mail.key} className="py-3.5 first:pt-0 last:pb-0">
                  <Switch name={`on:${mail.key}`} value="1" defaultChecked={mail.on} label={mail.label} />
                </li>
              ))}
            </ul>
          </AdminSection>
        ) : null}
        {replies.length > 0 ? (
          <AdminSection title={words["core.mail.replies"]} description={words["core.mail.repliesHint"]}>
            <ul className="divide-y divide-border">
              {replies.map((mail) => (
                <Reply key={mail.key} mail={mail} label={words["core.mail.words"]} />
              ))}
            </ul>
          </AdminSection>
        ) : null}
        {notices.length + replies.length === 0 ? <Notice tone="info">{words["core.mail.none"]}</Notice> : null}
        <SaveBar />
      </Form>
      <AdminSection
        title={words["core.mail.lately"]}
        description={words["core.mail.latelyHint"]}
        flush
        actions={
          status.ready ? (
            <Form method="post" preventScrollReset>
              <Button name="intent" value="test" tone="secondary" size="sm" disabled={busy || nobody}>
                <IconMail className="size-4" />
                {words["core.mail.test"]}
              </Button>
            </Form>
          ) : null
        }
      >
        {sent.length === 0 ? (
          <EmptyState>{words["core.mail.latelyNone"]}</EmptyState>
        ) : (
          <ul className="divide-y divide-border">
            {sent.map((mail) => (
              <li key={mail.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-3.5 sm:px-6">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold leading-snug">{mail.subject}</p>
                  <p className="mt-0.5 break-words text-sm text-muted-foreground">{mail.to}</p>
                  {mail.problem ? <p className="mt-1.5 text-sm font-medium leading-snug text-danger">{mail.problem}</p> : null}
                </div>
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <span className="type-figures">{mail.when}</span>
                  <Badge tone={mail.problem ? "danger" : "success"}>{words[mail.problem ? "core.mail.failed" : "core.mail.sent"]}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </AdminPage>
  );
}

/** An automatic reply: a switch, and its words once it's on. */
function Reply({ mail, label }: { readonly mail: { readonly key: string; readonly label: string; readonly on: boolean; readonly text: string }; readonly label: string }) {
  const [on, setOn] = useState(mail.on);
  return (
    <li className="grid gap-4 py-3.5 first:pt-0 last:pb-0">
      <Switch name={`on:${mail.key}`} value="1" checked={on} onChange={(event) => setOn(event.target.checked)} label={mail.label} />
      <div hidden={!on}>
        <Field label={label}>{(ids) => <TextArea {...ids} name={`text:${mail.key}`} defaultValue={mail.text} rows={4} maxLength={LONGEST_MAIL_TEXT} />}</Field>
      </div>
    </li>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
