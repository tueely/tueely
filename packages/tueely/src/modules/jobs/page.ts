// What the jobs page and a job's own page share on the server: the form's
// wording, and the action that takes an application.
import type { RouterContextProvider } from "react-router";
import { wordsUnder } from "../../admin/index.js";
import type { ResolvedSite } from "../../core/index.js";
import { clientIp, formText, getTueely, isBot, overLimit } from "../../server/index.js";
import { JOBS_VOCABULARY } from "./index.js";
import { apply, type Job } from "./server.js";

export const applyWords = (site: ResolvedSite) => wordsUnder(site.t, JOBS_VOCABULARY, "jobs.apply.");

export type ApplyWords = ReturnType<typeof applyWords>;

export type ApplyResult = { readonly ok: true; readonly title: string; readonly text: string } | { readonly ok: false; readonly field: string | null; readonly message: string };

export async function takeApplication(context: Readonly<RouterContextProvider>, request: Request, job: Pick<Job, "id" | "title"> | null): Promise<ApplyResult> {
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const name = formText(form, "name", 80);
  const done = { ok: true as const, title: site.t("jobs.apply.doneTitle", { name: name.split(" ")[0] ?? name }), text: site.t("jobs.apply.done") };
  if (isBot(form)) return done;
  if (await overLimit(db, { bucket: "jobs.apply", key: clientIp(request), limit: 6, windowMinutes: 60 })) return { ok: false, field: null, message: site.t("jobs.problem.tooMany") };
  const result = await apply(db, site, job, { name, email: formText(form, "email", 160), phone: formText(form, "phone", 30), message: formText(form, "message", 4000), link: formText(form, "link", 500) });
  return result.ok ? done : { ok: false, field: result.problem, message: site.t(`jobs.problem.${result.problem}`) };
}
