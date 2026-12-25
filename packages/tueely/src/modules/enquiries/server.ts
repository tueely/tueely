// Messages from the website: checking and keeping one, and the staff's
// list. Public, for a client's own contact page: import from
// "tueely/enquiries/server".
import { addDays, isEmailAddress, isLocalDate, localDate, localeRegion, normalizePhone } from "../../core/index.js";
import { clientIp, formText, isBot, newId, overLimit, type Database, type TueelyServerContext } from "../../server/index.js";
import { mailAboutEnquiry } from "./mail.js";

export type EnquiryKind = "message" | "quote";
export const ENQUIRY_STATUSES = ["new", "replied", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

/** Where staff can move a message from each status. */
export const ENQUIRY_NEXT: Readonly<Record<EnquiryStatus, readonly EnquiryStatus[]>> = {
  new: ["replied", "closed"],
  replied: ["closed", "new"],
  closed: ["new"],
};

export interface Enquiry {
  readonly id: string;
  readonly kind: EnquiryKind;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  /** Quotes: the day it's for, "2027-03-14", when given. */
  readonly eventDate: string | null;
  readonly guests: number | null;
  readonly message: string;
  readonly status: EnquiryStatus;
  readonly staffNote: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EnquiryInput {
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly message: string;
  /** Quotes only. "2027-03-14", or empty. */
  readonly date?: string;
  /** Quotes only. A whole number, or empty. */
  readonly guests?: string;
}

export interface EnquiryProblem {
  readonly key: string;
}

export type EnquiryResult =
  | { readonly ok: true; readonly enquiry: Enquiry }
  | { readonly ok: false; readonly problem: EnquiryProblem; readonly field?: keyof EnquiryInput };

/** How far ahead a quote's date can be. */
const QUOTE_DAYS = 366;

/** Checks a message from the website and keeps it for staff to answer. */
export async function createEnquiry(tueely: TueelyServerContext, kind: EnquiryKind, input: EnquiryInput, now = Date.now()): Promise<EnquiryResult> {
  const { site, db } = tueely;
  const fail = (key: string, field?: keyof EnquiryInput): EnquiryResult => ({ ok: false, problem: { key }, ...(field ? { field } : {}) });
  if ((await tueely.settings.get<boolean>("enquiries.open")) === false) return fail("enquiries.problem.closed");

  const name = input.name.trim().slice(0, 80);
  if (name.length < 2) return fail("enquiries.problem.name", "name");
  const phoneText = input.phone.trim();
  const phone = phoneText ? normalizePhone(phoneText, localeRegion(site.site.locale)) : null;
  if (phoneText && !phone) return fail("enquiries.problem.phone", "phone");
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (email && !isEmailAddress(email)) return fail("enquiries.problem.email", "email");
  if (!phone && !email) return fail("enquiries.problem.reach", "phone");
  const message = input.message.replace(/\r\n/g, "\n").trim().slice(0, 2000);
  if (message.length < 2) return fail("enquiries.problem.message", "message");

  let eventDate: string | null = null;
  let guests: number | null = null;
  if (kind === "quote") {
    const date = (input.date ?? "").trim();
    if (date) {
      const today = localDate(now, site.site.timezone);
      if (!isLocalDate(date) || date < today || date > addDays(today, QUOTE_DAYS)) return fail("enquiries.problem.date", "date");
      eventDate = date;
    }
    const count = (input.guests ?? "").trim();
    if (count) {
      if (!/^\d{1,6}$/.test(count) || Number(count) < 1) return fail("enquiries.problem.guests", "guests");
      guests = Number(count);
    }
  }

  const row = await db
    .prepare(
      `INSERT INTO enquiries_messages (id, kind, name, phone, email, event_date, guests, message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .bind(newId(), kind, name, phone, email || null, eventDate, guests, message)
    .first<EnquiryRow>();
  return { ok: true, enquiry: toEnquiry(row!) };
}

/** What whoever wrote gets back. */
export type EnquiryAnswer = { readonly ok: true; readonly message: string } | { readonly ok: false; readonly message: string; readonly field: string | null };

/** Everything a form with a message needs: keeps bots out, checks it, keeps it and lets the business know. */
export async function takeEnquiry(tueely: TueelyServerContext, request: Request, kind: EnquiryKind, form: FormData): Promise<EnquiryAnswer> {
  const { site, db } = tueely;
  // A bot filled in the field people can't see: say thanks and keep nothing.
  if (isBot(form)) return { ok: true, message: site.t("enquiries.thanks") };
  if (await overLimit(db, { bucket: "enquiries.send", key: clientIp(request), limit: 6, windowMinutes: 30 })) {
    return { ok: false, message: site.t("enquiries.problem.tooMany"), field: null };
  }
  const result = await createEnquiry(tueely, kind, {
    name: formText(form, "name", 80),
    phone: formText(form, "phone", 30),
    email: formText(form, "email", 120),
    message: formText(form, "message", 2000),
    date: formText(form, "date", 10),
    guests: formText(form, "guests", 7),
  });
  if (!result.ok) return { ok: false, message: site.t(result.problem.key), field: result.field ?? null };
  mailAboutEnquiry(tueely, result.enquiry);
  return { ok: true, message: site.t("enquiries.sent", { name: result.enquiry.name }) };
}

export type EnquiryView = "new" | "replied" | "all";
export const ENQUIRY_VIEWS: readonly EnquiryView[] = ["new", "replied", "all"];
export const ENQUIRY_LIST_LIMIT = 200;

/** new: still to answer, oldest first. replied: newest first. all: the latest, newest first. */
export async function listEnquiries(db: Database, view: EnquiryView): Promise<Enquiry[]> {
  const query =
    view === "new"
      ? db.prepare("SELECT * FROM enquiries_messages WHERE status = 'new' ORDER BY created_at ASC LIMIT ?")
      : view === "replied"
        ? db.prepare("SELECT * FROM enquiries_messages WHERE status = 'replied' ORDER BY updated_at DESC LIMIT ?")
        : db.prepare("SELECT * FROM enquiries_messages ORDER BY created_at DESC LIMIT ?");
  const { results } = await query.bind(ENQUIRY_LIST_LIMIT).all<EnquiryRow>();
  return results.map(toEnquiry);
}

export async function getEnquiry(db: Database, id: string): Promise<Enquiry | null> {
  const row = await db.prepare("SELECT * FROM enquiries_messages WHERE id = ?").bind(id).first<EnquiryRow>();
  return row ? toEnquiry(row) : null;
}

/** Moves a message on, only if it's still in the status the staff member saw. */
export async function setEnquiryStatus(db: Database, id: string, from: EnquiryStatus, to: EnquiryStatus): Promise<boolean> {
  if (!ENQUIRY_NEXT[from]?.includes(to)) return false;
  const row = await db
    .prepare("UPDATE enquiries_messages SET status = ?, updated_at = ? WHERE id = ? AND status = ? RETURNING id")
    .bind(to, new Date().toISOString(), id, from)
    .first<{ id: string }>();
  return row !== null;
}

export async function saveEnquiryNote(db: Database, id: string, note: string): Promise<void> {
  await db
    .prepare("UPDATE enquiries_messages SET staff_note = ?, updated_at = ? WHERE id = ?")
    .bind(note.trim().slice(0, 500) || null, new Date().toISOString(), id)
    .run();
}

interface EnquiryRow {
  id: string;
  kind: EnquiryKind;
  name: string;
  phone: string | null;
  email: string | null;
  event_date: string | null;
  guests: number | null;
  message: string;
  status: EnquiryStatus;
  staff_note: string | null;
  created_at: string;
  updated_at: string;
}

function toEnquiry(row: EnquiryRow): Enquiry {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    phone: row.phone,
    email: row.email,
    eventDate: row.event_date,
    guests: row.guests === null ? null : Number(row.guests),
    message: row.message,
    status: row.status,
    staffNote: row.staff_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
