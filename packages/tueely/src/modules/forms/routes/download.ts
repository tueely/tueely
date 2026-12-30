// What people sent with one form, as a spreadsheet: a row each, a column for
// every question it has asked.
import type { LoaderFunctionArgs } from "react-router";
import { dateFormat, localDate } from "../../../core/index.js";
import { csvFile, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { getForm, listAnswers } from "../store.js";

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "forms.answers");
  const { db, site } = getTueely(context);
  const form = await getForm(db, { id: params.id ?? "" });
  if (!form) return new Response(site.t("forms.notFound"), { status: 404 });
  const list = await listAnswers(db, { form: form.id, limit: 10_000 });
  // The questions as they are now, then those that were only asked before.
  const columns = new Map(form.questions.filter((question) => question.kind !== "heading").map((question) => [question.id, question.label]));
  for (const entry of list) for (const answer of entry.answers) if (answer.kind !== "heading" && !columns.has(answer.id)) columns.set(answer.id, answer.label);
  const sent = dateFormat("en-CA", { dateStyle: "short", timeStyle: "short", hour12: false, timeZone: site.site.timezone });
  // People's details leaving the building are worth a line in the log.
  await logActivity(db, { actor: staff.name, module: "forms", summary: site.t("forms.activity.downloaded", { form: form.title }) });
  return csvFile(`${form.slug}-${localDate(Date.now(), site.site.timezone)}.csv`, [
    [site.t("forms.inbox.colSent"), site.t("forms.inbox.colStatus"), ...columns.values(), site.t("forms.inbox.note")],
    ...list.map((entry) => {
      const byId = new Map(entry.answers.map((answer) => [answer.id, answer.text]));
      return [sent.format(new Date(entry.createdAt)).replace(",", ""), site.t(`forms.status.${entry.status}`), ...[...columns.keys()].map((id) => byId.get(id) ?? ""), entry.staffNote];
    }),
  ]);
}
