// What the jobs page and a job's own page share on the server: the form's
// wording, and the action that takes an application.
import type { RouterContextProvider } from "react-router";
import { wordsUnder } from "../../admin/index.js";
import { attachmentWords, clientIp, formText, getTueely, isBot, overLimit, sendMail, type TueelyServerContext } from "../../server/index.js";
import { JOBS_VOCABULARY } from "./index.js";
import { apply, type Job } from "./server.js";

/** Whether an application can come with a CV, once the owner says so. */
const asksCv = async ({ settings }: Pick<TueelyServerContext, "settings">) => (await settings.get<boolean>("jobs.askCv")) === true;

/** The form's wording. `attach` says what a CV can be, or is null when the form has no place for one. */
export async function applyWords(tueely: TueelyServerContext) {
  return { ...wordsUnder(tueely.site.t, JOBS_VOCABULARY, "jobs.apply."), attach: (await asksCv(tueely)) ? attachmentWords(tueely).hint : null };
}

export type ApplyWords = Awaited<ReturnType<typeof applyWords>>;

export type ApplyResult = { readonly ok: true; readonly title: string; readonly text: string } | { readonly ok: false; readonly field: string | null; readonly message: string };

export async function takeApplication(context: Readonly<RouterContextProvider>, request: Request, job: Pick<Job, "id" | "title"> | null): Promise<ApplyResult> {
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const form = await request.formData();
  const cv = (await asksCv(tueely)) ? form.get("cv") : null;
  const name = formText(form, "name", 80);
  const done = { ok: true as const, title: site.t("jobs.apply.doneTitle", { name: name.split(" ")[0] ?? name }), text: site.t("jobs.apply.done") };
  if (isBot(form)) return done;
  if (await overLimit(db, { bucket: "jobs.apply", key: clientIp(request), limit: 6, windowMinutes: 60 })) return { ok: false, field: null, message: site.t("jobs.problem.tooMany") };
  const input = { name, email: formText(form, "email", 160), phone: formText(form, "phone", 30), message: formText(form, "message", 4000), link: formText(form, "link", 500), cv: cv instanceof File ? cv : null };
  const result = await apply(tueely, job, input);
  if (!result.ok) {
    const { problem } = result;
    if (problem === "cv.type" || problem === "cv.size" || problem === "cv.full") return { ok: false, field: "cv", message: attachmentWords(tueely)[problem.slice(3) as "type" | "size" | "full"] };
    return { ok: false, field: problem, message: site.t(`jobs.problem.${problem}`) };
  }
  sendMail(tueely, "jobs.received", {
    values: { name },
    replyTo: input.email,
    rows: [
      { label: site.t("jobs.mail.job"), value: job?.title },
      { label: site.t("core.email"), value: input.email },
      { label: site.t("core.phone"), value: input.phone },
      { label: site.t("jobs.mail.cv"), value: result.cv },
      { label: site.t("jobs.mail.link"), value: input.link },
    ],
    quote: input.message,
    href: site.admin ? site.href("jobs.applications") : undefined,
  });
  sendMail(tueely, "jobs.reply", { to: input.email, name });
  return done;
}
