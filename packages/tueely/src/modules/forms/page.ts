// A form as visitors see it, and what happens when they send it. Its own
// page uses this, and so does any page with the form on it.
import type { RouterContextProvider } from "react-router";
import { wordsUnder } from "../../admin/index.js";
import { dateFormat, withoutLinks } from "../../core/index.js";
import { attachmentWords, clientIp, getTueely, isBot, overLimit, sendMail, type TueelyServerContext } from "../../server/index.js";
import { listServices, servicePrice, serviceStatus } from "../services/server.js";
import { FORMS_VOCABULARY } from "./index.js";
import { answered, whoSent, type Answer, type Question } from "./questions.js";
import { checkAnswers, keepAnswers, readAddresses, sweepAnswers, takesAnswers, type AnswerProblem, type OwnForm } from "./store.js";

export interface VisibleQuestion extends Question {
  /** What a "service" question offers. */
  readonly choices: readonly { readonly value: string; readonly label: string; /** Who it's for and what it costs. */ readonly detail: string }[];
}

const formWords = ({ site }: Pick<TueelyServerContext, "site">) => wordsUnder(site.t, FORMS_VOCABULARY, "forms.fill.");
export type FormWords = ReturnType<typeof formWords>;

export interface FormViewData {
  readonly id: string;
  /** Its own page, which is also where it's sent. */
  readonly href: string;
  readonly title: string;
  /** Markdown. */
  readonly intro: string;
  readonly questions: readonly VisibleQuestion[];
  readonly button: string;
  readonly isOpen: boolean;
  /** Markdown: why it's closed. */
  readonly closedText: string;
  /** The service it's about, when a page sent them here from one: ?for=drawing. */
  readonly about: string | null;
  readonly fileHint: string;
  readonly words: FormWords;
}

/** The services there's room for, or a waiting list. Empty when that module is off. */
async function offered({ site, db }: TueelyServerContext, questions: readonly Question[]): Promise<VisibleQuestion["choices"]> {
  if (!site.has("services") || !questions.some((question) => question.kind === "service")) return [];
  return (await listServices(db, { joinable: true })).map((service) => ({
    value: service.slug,
    label: service.name,
    detail: [service.audience, service.priceKind === "ask" ? "" : servicePrice(site, service), service.availability === "waitlist" ? serviceStatus(site, service)?.text : ""].filter(Boolean).join(", "),
  }));
}

/** The questions people see. One that asks which service leaves itself out on a site without any. */
const visible = (questions: readonly Question[], services: VisibleQuestion["choices"]) => questions.filter((question) => question.kind !== "service" || services.length > 0);

/** A form, ready for <FormView>. */
export async function formView(context: Readonly<RouterContextProvider>, form: OwnForm, request: Request): Promise<FormViewData> {
  const tueely = getTueely(context);
  const { site } = tueely;
  const services = await offered(tueely, form.questions);
  const about = new URL(request.url).searchParams.get("for");
  const words = formWords(tueely);
  return {
    id: form.id,
    href: site.href("forms.form", { form: form.slug }),
    title: form.title,
    intro: withoutLinks(form.intro, site.isOff),
    questions: visible(form.questions, services).map((question) => ({ ...question, href: question.href && !site.isOff(question.href) ? question.href : "", choices: question.kind === "service" ? services : [] })),
    button: form.button || words["forms.fill.send"],
    isOpen: takesAnswers(site, form),
    closedText: withoutLinks(form.closedText, site.isOff) || words["forms.fill.closed"],
    about: services.some((service) => service.value === about) ? about : null,
    fileHint: attachmentWords(tueely).hint,
    words,
  };
}

export type FormResult =
  | { readonly ok: true; readonly title: string; /** Markdown. */ readonly text: string }
  /** `problems` is by question. */
  | { readonly ok: false; readonly message: string; readonly problems: Readonly<Record<string, string>> };

/** An answer as people read it: a date in words, with its year, since it's often when somebody was born. */
export const answerText = (answer: Answer, locale: string) => (answer.kind === "date" && answer.text ? dateFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${answer.text}T00:00:00Z`)) : answer.text);

/** Takes what someone sent: checks it, keeps it, and tells the business. For the action of the form's page. */
export async function takeAnswer(context: Readonly<RouterContextProvider>, request: Request, form: OwnForm): Promise<FormResult> {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const no = (message: string, problems: Record<string, string> = {}): FormResult => ({ ok: false, message, problems });
  const thanks = (name: string): FormResult => {
    const first = name.split(" ")[0];
    return { ok: true, title: first ? site.t("forms.fill.sentTitle", { name: first }) : site.t("forms.fill.sentTitlePlain"), text: withoutLinks(form.thanks, site.isOff) || site.t("forms.fill.sent") };
  };
  const data = await request.formData();
  // A bot filled in the field people can't see: say thanks and keep nothing.
  if (isBot(data)) return thanks("");
  if (!takesAnswers(site, form)) return no(form.closedText || site.t("forms.fill.closed"));
  // Enough for a table by the door on the day everyone registers, all on one connection.
  if (await overLimit(db, { bucket: "forms.send", key: clientIp(request), limit: 30, windowMinutes: 60 })) return no(site.t("forms.problem.tooMany"));

  const services = await offered(tueely, form.questions);
  const attached = attachmentWords(tueely);
  const say = (problem: AnswerProblem) => (problem === "file.type" || problem === "file.size" || problem === "file.full" ? attached[problem.slice(5) as "type" | "size" | "full"] : site.t(`forms.problem.${problem}`));
  const checked = checkAnswers(site, visible(form.questions, services), data, services);
  if (Object.keys(checked.problems).length > 0) {
    return no(
      site.t("forms.fill.check"),
      Object.fromEntries(Object.entries(checked.problems).map(([question, problem]) => [question, say(problem)])),
    );
  }
  const kept = await keepAnswers(tueely, form, checked);
  if (!kept.ok) return no(site.t("forms.fill.check"), { [kept.question]: say(kept.problem) });

  const { name, email, greet } = whoSent(kept.answers);
  const given = answered(kept.answers).filter((answer) => answer.kind !== "heading");
  const notify = readAddresses(form.notify) ?? [];
  sendMail(tueely, "forms.received", {
    ...(notify.length > 0 ? { to: notify } : {}),
    replyTo: email || undefined,
    subject: name ? undefined : "forms.mail.receivedPlain",
    values: { form: form.title, name },
    rows: given.filter((answer) => !answer.isPrivate).map((answer) => ({ label: answer.label, value: answerText(answer, site.site.locale) })),
    text: given.some((answer) => answer.isPrivate) ? site.t("forms.mail.private") : undefined,
    href: site.admin ? site.href("forms.answer", { answer: kept.id }) : undefined,
  });
  if (email) sendMail(tueely, "forms.reply", { to: email, name: greet, values: { form: form.title }, text: form.reply || undefined });
  tueely.waitUntil(sweepAnswers(tueely));
  // By the name beside their address: a form about a child starts with the child's.
  return thanks(greet);
}
