// Messages and requests for a quote from the website, for staff to answer
// and mark.
import { Link, useFetcher, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, wordsFor } from "../../../admin/index.js";
import { formatDate, formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Badge, Button, Notice, TextArea } from "../../../ui/index.js";
import {
  ENQUIRY_LIST_LIMIT,
  ENQUIRY_NEXT,
  ENQUIRY_STATUSES,
  ENQUIRY_VIEWS,
  getEnquiry,
  listEnquiries,
  saveEnquiryNote,
  setEnquiryStatus,
  type EnquiryStatus,
  type EnquiryView,
} from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const WORDS = [
  "enquiries.admin.title",
  "enquiries.admin.intro",
  "enquiries.admin.call",
  "enquiries.admin.emailBack",
  "enquiries.admin.note",
  "enquiries.admin.noteHint",
  "enquiries.admin.saveNote",
] as const;

const ACTION_WORDS: Record<EnquiryStatus, string> = {
  new: "enquiries.admin.reopen",
  replied: "enquiries.admin.replied",
  closed: "enquiries.admin.close",
};

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "enquiries.manage");
  const { db, site } = getTueely(context);
  const asked = new URL(request.url).searchParams.get("view");
  const view: EnquiryView = ENQUIRY_VIEWS.includes(asked as EnquiryView) ? (asked as EnquiryView) : "new";
  const list = await listEnquiries(db, view);
  const { locale, timezone } = site.site;
  const region = localeRegion(locale);
  const received = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const href = site.href("enquiries.inbox");
  const subject = encodeURIComponent(site.t("enquiries.admin.subject", { site: site.site.name }));
  return {
    words: wordsFor(site.t, WORDS),
    views: ENQUIRY_VIEWS.map((key) => ({ key, label: site.t(`enquiries.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, current: key === view })),
    empty: site.t(`enquiries.admin.empty.${view}`),
    showing: list.length >= ENQUIRY_LIST_LIMIT ? site.t("enquiries.admin.showing", { count: ENQUIRY_LIST_LIMIT }) : null,
    enquiries: list.map((enquiry) => ({
      id: enquiry.id,
      kind: site.t(`enquiries.admin.kind.${enquiry.kind}`),
      isQuote: enquiry.kind === "quote",
      status: enquiry.status,
      statusLabel: site.t(`enquiries.status.${enquiry.status}`),
      name: enquiry.name,
      details: [
        enquiry.eventDate ? site.t("enquiries.admin.event", { date: formatDate(enquiry.eventDate, locale) }) : null,
        enquiry.guests === null ? null : enquiry.guests === 1 ? site.t("enquiries.admin.guestsOne") : site.t("enquiries.admin.guests", { count: enquiry.guests }),
      ].filter((text): text is string => text !== null),
      phone: enquiry.phone ? { text: formatPhone(enquiry.phone, region), href: phoneHref(enquiry.phone) } : null,
      email: enquiry.email ? { text: enquiry.email, href: `mailto:${enquiry.email}?subject=${subject}` } : null,
      message: enquiry.message,
      staffNote: enquiry.staffNote ?? "",
      received: site.t("enquiries.admin.received", { when: received.format(new Date(enquiry.createdAt)) }),
      next: ENQUIRY_NEXT[enquiry.status].map((status) => ({ status, label: site.t(ACTION_WORDS[status]) })),
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "enquiries.manage");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const id = formText(form, "id", 40);
  const enquiry = id ? await getEnquiry(db, id) : null;
  if (!enquiry) return { ok: false, message: site.t("enquiries.admin.changed") };

  if (formText(form, "intent", 20) === "note") {
    await saveEnquiryNote(db, id, formText(form, "note", 500));
    return { ok: true, message: site.t("enquiries.admin.saved") };
  }
  const from = formText(form, "from", 20) as EnquiryStatus;
  const to = formText(form, "to", 20) as EnquiryStatus;
  if (!ENQUIRY_STATUSES.includes(from) || !ENQUIRY_STATUSES.includes(to) || !(await setEnquiryStatus(db, id, from, to))) {
    return { ok: false, message: site.t("enquiries.admin.changed") };
  }
  await logActivity(db, {
    actor: staff.name,
    module: "enquiries",
    summary: site.t("enquiries.activity.status", { name: enquiry.name, status: site.t(`enquiries.status.${to}`).toLowerCase() }),
  });
  return { ok: true, message: site.t("enquiries.admin.saved") };
}

type Data = Awaited<ReturnType<typeof loader>>;

export default function EnquiriesInbox() {
  const data = useLoaderData<typeof loader>();
  const w = data.words;
  return (
    <AdminPage title={w["enquiries.admin.title"]} description={w["enquiries.admin.intro"]}>
      <nav aria-label={w["enquiries.admin.title"]} className="flex flex-wrap gap-2">
        {data.views.map((view) => (
          <Link
            key={view.key}
            to={view.href}
            aria-current={view.current ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${view.current ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground"}`}
          >
            {view.label}
          </Link>
        ))}
      </nav>
      {data.enquiries.length === 0 ? <p className="text-muted-foreground">{data.empty}</p> : null}
      <ul className="grid gap-4 lg:grid-cols-2">
        {data.enquiries.map((enquiry) => (
          <EnquiryCard key={enquiry.id} enquiry={enquiry} words={w} />
        ))}
      </ul>
      {data.showing ? <p className="text-sm text-muted-foreground">{data.showing}</p> : null}
    </AdminPage>
  );
}

function EnquiryCard({ enquiry, words: w }: { enquiry: Data["enquiries"][number]; words: Data["words"] }) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-foreground">{enquiry.name}</p>
          {enquiry.details.length > 0 ? <p className="text-sm text-foreground">{enquiry.details.join(" · ")}</p> : null}
        </div>
        <span className="flex gap-1.5">
          <Badge tone={enquiry.isQuote ? "primary" : "neutral"}>{enquiry.kind}</Badge>
          <Badge tone={enquiry.status === "new" ? "accent" : enquiry.status === "replied" ? "success" : "neutral"}>{enquiry.statusLabel}</Badge>
        </span>
      </div>
      <p className="whitespace-pre-line text-sm text-foreground">{enquiry.message}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {enquiry.phone ? (
          <a href={enquiry.phone.href} className="text-primary underline-offset-4 hover:underline">
            {w["enquiries.admin.call"]} {enquiry.phone.text}
          </a>
        ) : null}
        {enquiry.email ? (
          <a href={enquiry.email.href} className="text-primary underline-offset-4 hover:underline">
            {w["enquiries.admin.emailBack"]} {enquiry.email.text}
          </a>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{enquiry.received}</p>
      {fetcher.data && !fetcher.data.ok ? <Notice tone="danger">{fetcher.data.message}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {enquiry.next.map((next) => (
          <fetcher.Form key={next.status} method="post">
            <input type="hidden" name="id" value={enquiry.id} />
            <input type="hidden" name="from" value={enquiry.status} />
            <input type="hidden" name="to" value={next.status} />
            <Button size="sm" tone={next.status === "replied" ? "primary" : "secondary"} disabled={busy}>
              {next.label}
            </Button>
          </fetcher.Form>
        ))}
      </div>
      <fetcher.Form method="post" className="flex flex-col gap-2">
        <input type="hidden" name="id" value={enquiry.id} />
        <input type="hidden" name="intent" value="note" />
        <label className="text-xs font-medium text-muted-foreground" htmlFor={`note-${enquiry.id}`}>
          {w["enquiries.admin.note"]} · {w["enquiries.admin.noteHint"]}
        </label>
        <TextArea id={`note-${enquiry.id}`} name="note" rows={2} maxLength={500} defaultValue={enquiry.staffNote} />
        <Button size="sm" tone="ghost" className="self-start" disabled={busy}>
          {w["enquiries.admin.saveNote"]}
        </Button>
      </fetcher.Form>
    </li>
  );
}
