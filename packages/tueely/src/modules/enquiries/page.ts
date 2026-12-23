// What the contact and quote pages share on the server: their wording, and
// the form's action.
import type { RouterContextProvider } from "react-router";
import { addDays, localDate } from "../../core/index.js";
import { clientIp, formText, getSiteData, getTueely, isBot, overLimit } from "../../server/index.js";
import { createEnquiry, type EnquiryKind } from "./server.js";

const WORDS = [
  "enquiries.name",
  "enquiries.phone",
  "enquiries.email",
  "enquiries.reachHint",
  "enquiries.message",
  "enquiries.details",
  "enquiries.date",
  "enquiries.guests",
  "enquiries.send",
  "enquiries.sending",
  "enquiries.sentTitle",
  "enquiries.sendAnother",
  "enquiries.closed",
] as const;

export type EnquiryWords = Record<(typeof WORDS)[number], string>;

export async function enquiryPage(context: Readonly<RouterContextProvider>, request: Request) {
  const tueely = getTueely(context);
  const { site } = tueely;
  const today = localDate(Date.now(), site.site.timezone);
  // Another page can say what it's about: /quote?about=Private%20hire.
  const about = new URL(request.url).searchParams.get("about")?.trim().slice(0, 120);
  const { contact, hours } = await getSiteData(context, request);
  return {
    findUs: site.t("enquiries.findUs"),
    contact,
    hours,
    start: about ? `${site.t("enquiries.aboutLine", { subject: about })}\n\n` : "",
    words: Object.fromEntries(WORDS.map((key) => [key, site.t(key)])) as EnquiryWords,
    open: (await tueely.settings.get<boolean>("enquiries.open")) !== false,
    dates: { min: today, max: addDays(today, 366) },
  };
}

export type EnquiryActionData =
  | { readonly ok: true; readonly message: string }
  | { readonly ok: false; readonly message: string; readonly field: string | null };

export async function enquiryAction(context: Readonly<RouterContextProvider>, request: Request, kind: EnquiryKind): Promise<EnquiryActionData> {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const form = await request.formData();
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
  return { ok: true, message: site.t("enquiries.sent", { name: result.enquiry.name }) };
}
