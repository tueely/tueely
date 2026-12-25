// Messages and requests for a quote from the website, for staff to answer
// and mark.
import { useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, FilterTabs, InboxRow, wordsFor } from "../../../admin/index.js";
import { dateFormat, formatDate, formatPhone, localeRegion, phoneHref } from "../../../core/index.js";
import { formText, getTueely, isMailSent, logActivity, requireStaff } from "../../../server/index.js";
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
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const asked = new URL(request.url).searchParams.get("view");
  const view: EnquiryView = ENQUIRY_VIEWS.includes(asked as EnquiryView) ? (asked as EnquiryView) : "new";
  const [list, waiting] = await Promise.all([listEnquiries(db, view), db.prepare("SELECT COUNT(*) AS count FROM enquiries_messages WHERE status = 'new'").first<{ count: number }>()]);
  const { locale, timezone } = site.site;
  const region = localeRegion(locale);
  const received = dateFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  const href = site.href("enquiries.inbox");
  const subject = encodeURIComponent(site.t("enquiries.admin.subject", { site: site.site.name }));
  return {
    words: wordsFor(site.t, WORDS),
    intro: site.t((await isMailSent(tueely, "enquiries.reply")) ? "enquiries.admin.introMail" : "enquiries.admin.intro"),
    tabs: ENQUIRY_VIEWS.map((key) => ({ label: site.t(`enquiries.admin.view.${key}`), href: key === "new" ? href : `${href}?view=${key}`, active: key === view, count: key === "new" ? (waiting?.count ?? 0) : null })),
    empty: site.t(`enquiries.admin.empty.${view}`),
    showing: list.length >= ENQUIRY_LIST_LIMIT ? site.t("enquiries.admin.showing", { count: ENQUIRY_LIST_LIMIT }) : null,
    enquiries: list.map((enquiry) => ({
      id: enquiry.id,
      status: enquiry.status,
      statusLabel: site.t(`enquiries.status.${enquiry.status}`),
      tone: enquiry.status === "new" ? ("accent" as const) : enquiry.status === "replied" ? ("success" as const) : ("neutral" as const),
      name: enquiry.name,
      details: [
        enquiry.kind === "quote" ? site.t("enquiries.admin.kind.quote") : null,
        enquiry.eventDate ? site.t("enquiries.admin.event", { date: formatDate(enquiry.eventDate, locale) }) : null,
        enquiry.guests === null ? null : enquiry.guests === 1 ? site.t("enquiries.admin.guestsOne") : site.t("enquiries.admin.guests", { count: enquiry.guests }),
      ].filter((text): text is string => text !== null),
      phone: enquiry.phone ? { text: formatPhone(enquiry.phone, region), href: phoneHref(enquiry.phone) } : null,
      email: enquiry.email ? { text: enquiry.email, href: `mailto:${enquiry.email}?subject=${subject}` } : null,
      text: enquiry.message,
      staffNote: enquiry.staffNote ?? "",
      received: site.t("enquiries.admin.received", { when: received.format(new Date(enquiry.createdAt)) }),
      next: ENQUIRY_NEXT[enquiry.status].map((status) => ({ status, label: site.t(ACTION_WORDS[status]), tone: status === "replied" ? ("primary" as const) : ("secondary" as const) })),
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

export default function EnquiriesInbox() {
  const data = useLoaderData<typeof loader>();
  const w = data.words;
  const words = { call: w["enquiries.admin.call"], email: w["enquiries.admin.emailBack"], note: w["enquiries.admin.note"], noteHint: w["enquiries.admin.noteHint"], saveNote: w["enquiries.admin.saveNote"] };
  return (
    <AdminPage title={w["enquiries.admin.title"]} description={data.intro}>
      <FilterTabs label={w["enquiries.admin.title"]} tabs={data.tabs} />
      <AdminSection flush>
        {data.enquiries.length === 0 ? <EmptyState>{data.empty}</EmptyState> : null}
        <ul>
          {data.enquiries.map((enquiry) => (
            <InboxRow key={enquiry.id} entry={enquiry} words={words} />
          ))}
        </ul>
      </AdminSection>
      {data.showing ? <p className="text-sm text-muted-foreground">{data.showing}</p> : null}
    </AdminPage>
  );
}
