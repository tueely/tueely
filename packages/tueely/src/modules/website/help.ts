// The help button's server side: whether it shows, the questions behind it,
// and the message someone sends when theirs isn't there.
import type { RouterContextProvider } from "react-router";
import { isRecord, readText } from "../../core/index.js";
import { formText, getTueely } from "../../server/index.js";
import { takeEnquiry, type EnquiryAnswer } from "../enquiries/server.js";
import type { HelpFrame } from "./help-button.js";
import { listFaqs, menuPages, shownFaqs } from "./server.js";

export type HelpAnswer = EnquiryAnswer;

export interface HelpQuestion {
  readonly id: string;
  readonly question: string;
  /** Markdown. */
  readonly answer: string;
  readonly topic: string;
}

/** What the owner chose, stored in the setting "website.help". */
export interface HelpSettings {
  readonly on: boolean;
  /** "We answer within a day." */
  readonly note: string;
}

export const readHelp = (value: unknown): HelpSettings => ({ on: isRecord(value) && value.on === true, note: isRecord(value) ? readText(value.note, 160) : "" });

/** What the button needs on every page besides its words, or null when the owner has it off, or there would be nothing behind it. */
export async function helpFrame(context: Readonly<RouterContextProvider>): Promise<Omit<HelpFrame, "words"> | null> {
  const { site, db, settings } = getTueely(context);
  if (!site.hasRoute("website.help")) return null;
  try {
    const { on, note } = readHelp(await settings.get<unknown>("website.help"));
    if (!on) return null;
    const [{ hasFaqs }, contact] = await Promise.all([menuPages(db), contactPage(context)]);
    if (!hasFaqs && !contact) return null;
    return { href: site.href("website.help"), questions: hasFaqs ? site.href("website.faq") : null, contact, note };
  } catch (error) {
    // A page is worth more than the button in its corner.
    console.error("The help button couldn't be read:", error);
    return null;
  }
}

/** The page to write to the business on, or null when it takes no messages. */
async function contactPage(context: Readonly<RouterContextProvider>): Promise<string | null> {
  const { site, settings } = getTueely(context);
  return site.hasRoute("enquiries.contact") && (await settings.get<boolean>("enquiries.open")) !== false ? site.href("enquiries.contact") : null;
}

/** The questions, with the ones the owner picked for the home page first. */
export async function helpQuestions(context: Readonly<RouterContextProvider>): Promise<HelpQuestion[]> {
  const { site, db } = getTueely(context);
  const faqs = shownFaqs(site, await listFaqs(db));
  return [...faqs.filter((faq) => faq.isFeatured), ...faqs.filter((faq) => !faq.isFeatured)].map(({ id, question, answer, topic }) => ({ id, question, answer, topic }));
}

/** Takes a message from the panel, which has one box for a phone number or an email. */
export async function takeHelp(context: Readonly<RouterContextProvider>, request: Request): Promise<HelpAnswer> {
  const tueely = getTueely(context);
  const { site } = tueely;
  if (!(await contactPage(context))) return { ok: false, message: site.t("website.help.failed"), field: null };
  const form = await request.formData();
  const reach = formText(form, "reach", 120);
  form.set(reach.includes("@") ? "email" : "phone", reach);
  const message = formText(form, "message", 1800);
  const about = formText(form, "about", 160);
  if (message && about) form.set("message", `${site.t("enquiries.aboutLine", { subject: about })}\n\n${message}`);
  const answer = await takeEnquiry(tueely, request, "message", form);
  return !answer.ok && (answer.field === "phone" || answer.field === "email") ? { ...answer, field: "reach" } : answer;
}
