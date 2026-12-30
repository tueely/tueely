// The owner's forms: which are open, and how many people sent each.
import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, wordsFor } from "../../../admin/index.js";
import { formatDate } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus } from "../../../ui/index.js";
import { listForms, takesAnswers } from "../store.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "forms.edit");
  const { db, site } = getTueely(context);
  const seesAnswers = staff.permissions.has("forms.answers");
  return {
    words: wordsFor(site.t, ["forms.title", "forms.admin.about", "forms.admin.add", "forms.admin.none"]),
    newHref: site.href("forms.adminForm", { id: "new" }),
    forms: (await listForms(db)).map((form) => {
      const status = takesAnswers(site, form) ? "open" : form.isOpen ? "past" : "closed";
      const asks = form.questions.filter((question) => question.kind !== "heading").length;
      return {
        id: form.id,
        title: form.title,
        href: site.href("forms.adminForm", { id: form.id }),
        status: { label: site.t(`forms.admin.status.${status}`), tone: status === "open" ? ("success" as const) : status === "past" ? ("accent" as const) : ("neutral" as const) },
        facts: [asks === 1 ? site.t("forms.admin.asksOne") : site.t("forms.admin.asks", { count: asks }), form.closesOn && status === "open" ? site.t("forms.admin.until", { date: formatDate(form.closesOn, site.site.locale) }) : null].filter((fact): fact is string => fact !== null),
        answers: form.answers === 0 ? site.t("forms.admin.countNone") : form.answers === 1 ? site.t("forms.admin.countOne") : site.t("forms.admin.count", { count: form.answers }),
        fresh: form.fresh > 0 ? site.t("forms.admin.countFresh", { count: form.fresh }) : null,
        answersHref: seesAnswers && form.answers > 0 ? `${site.href("forms.answers")}?${new URLSearchParams({ form: form.id, view: "all" })}` : null,
      };
    }),
  };
}

export default function AdminForms() {
  const { forms, newHref, words: w } = useLoaderData<typeof loader>();
  const add = (
    <Link to={newHref} className={buttonClass("primary")}>
      <IconPlus className="size-4.5" />
      {w["forms.admin.add"]}
    </Link>
  );
  return (
    <AdminPage title={w["forms.title"]} description={w["forms.admin.about"]} {...(forms.length > 0 ? { actions: add } : {})}>
      <AdminSection flush>
        {forms.length === 0 ? <EmptyState action={add}>{w["forms.admin.none"]}</EmptyState> : null}
        <ul>
          {forms.map((form) => (
            <li key={form.id} className="relative flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-5 py-4 last:border-0 hover:bg-muted/50 sm:px-6">
              <div className="min-w-0 flex-1 basis-64">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link to={form.href} className="font-bold after:absolute after:inset-0">
                    {form.title}
                  </Link>
                  <Badge tone={form.status.tone}>{form.status.label}</Badge>
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                  {form.facts.map((fact) => (
                    <span key={fact}>{fact}</span>
                  ))}
                </p>
              </div>
              <p className="flex items-center gap-3 text-sm">
                {form.fresh ? <Badge tone="accent">{form.fresh}</Badge> : null}
                {form.answersHref ? (
                  <Link to={form.answersHref} className="tap-box relative z-10 font-semibold underline-offset-4 hover:underline">
                    {form.answers}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">{form.answers}</span>
                )}
              </p>
            </li>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}
