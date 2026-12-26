// What the contact and quote pages share on the server: their wording, and
// the form's action.
import type { RouterContextProvider } from "react-router";
import { addDays, localDate } from "../../core/index.js";
import { getSiteData, getTueely } from "../../server/index.js";
import { takeEnquiry, type EnquiryAnswer, type EnquiryKind } from "./server.js";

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

export async function enquiryAction(context: Readonly<RouterContextProvider>, request: Request, kind: EnquiryKind): Promise<EnquiryAnswer> {
  return takeEnquiry(getTueely(context), request, kind, await request.formData());
}
