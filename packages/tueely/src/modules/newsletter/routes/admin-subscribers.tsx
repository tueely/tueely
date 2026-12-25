// Who's on the list and who left it.
import { Form, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { ActionButton, ActionNotice, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, FilterTabs, useAdminWords, wordsUnder } from "../../../admin/index.js";
import { listPages } from "../../../admin/server.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Button, buttonClass, Field, IconDownload, IconSearch, Input, Pager } from "../../../ui/index.js";
import { NEWSLETTER_VOCABULARY } from "../index.js";
import { countSubscribers, eraseSubscriber, joinList, listSubscribers, setListed } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

const PAGE = 40;

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "newsletter.manage");
  const { db, site } = getTueely(context);
  const { searchParams } = new URL(request.url);
  const view = searchParams.get("view") === "off" ? "off" : "on";
  const search = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const pages = listPages(context, request, PAGE);
  const [found, counts] = await Promise.all([listSubscribers(db, view, { search, limit: pages.limit, offset: pages.offset }), countSubscribers(db, new Date().toISOString())]);
  const { rows: people, pager } = pages.take(found);
  const when = dateFormat(site.site.locale, { dateStyle: "medium", timeZone: site.site.timezone });
  const href = site.href("newsletter.admin");
  return {
    view,
    search,
    href,
    pager,
    words: { ...wordsUnder(site.t, NEWSLETTER_VOCABULARY, "newsletter.admin.") },
    tabs: [
      { label: `${site.t("newsletter.admin.on")} (${counts.on})`, href, active: view === "on" },
      { label: `${site.t("newsletter.admin.off")} (${counts.off})`, href: `${href}?view=off`, active: view === "off" },
    ],
    exportHref: counts.on > 0 ? site.href("newsletter.export") : null,
    people: people.map((person) => ({
      id: person.id,
      token: person.token,
      email: person.email,
      name: person.name,
      source: site.t(`newsletter.admin.source.${person.source}`),
      when: person.status === "on" ? site.t("newsletter.admin.joined", { when: when.format(new Date(person.joinedAt)) }) : site.t("newsletter.admin.leftOn", { when: when.format(new Date(person.leftAt ?? person.joinedAt)) }),
    })),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "newsletter.manage");
  const { db, site } = getTueely(context);
  const form = await request.formData();
  const intent = formText(form, "intent", 10);
  const log = (key: string, email = "") => logActivity(db, { actor: staff.name, module: "newsletter", summary: site.t(`newsletter.activity.${key}`, { email }) });
  if (intent === "remove") {
    await setListed(db, formText(form, "token", 80), false);
    await log("removed", formText(form, "email", 160));
  } else if (intent === "erase") {
    await eraseSubscriber(db, formText(form, "id", 40));
    await log("erased");
  } else {
    const added = await joinList(db, { email: formText(form, "email", 160), name: formText(form, "name", 80) }, "staff");
    if (!added.ok) return { ok: false as const, message: site.t(`newsletter.problem.${added.problem}`) };
    await log("added", added.email);
  }
  return { ok: true as const };
}

export default function AdminSubscribers() {
  const { view, search, href, pager, people, tabs, exportHref, words: w } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const busy = useNavigation().state !== "idle";
  const word = useAdminWords();
  return (
    <AdminPage
      title={w["newsletter.admin.title"]}
      description={w["newsletter.admin.about"]}
      actions={
        exportHref ? (
          <a href={exportHref} className={buttonClass("primary")}>
            <IconDownload className="size-4" />
            {w["newsletter.admin.download"]}
          </a>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <FilterTabs label={w["newsletter.admin.title"]} tabs={tabs} />
        <Form method="get" action={href} role="search" className="relative w-full sm:w-72">
          {view === "off" ? <input type="hidden" name="view" value="off" /> : null}
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 size-4.5 -translate-y-1/2 text-muted-foreground" />
          <Input key={search} type="search" name="q" defaultValue={search} aria-label={w["newsletter.admin.search"]} placeholder={w["newsletter.admin.search"]} maxLength={100} className="pl-10.5!" />
        </Form>
      </div>
      <ActionNotice result={result && !result.ok ? result : null} saved={word("core.admin.saved")} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <AdminSection flush>
          {people.length === 0 ? <EmptyState>{search ? w["newsletter.admin.noneFound"] : w["newsletter.admin.none"]}</EmptyState> : null}
          <ul>
            {people.map((person) => (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-border px-5 py-3.5 last:border-0 sm:px-6">
                <div className="min-w-0">
                  <p className="break-all font-semibold">{person.email}</p>
                  <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
                    {person.name ? <span>{person.name}</span> : null}
                    <span>{person.when}</span>
                    <span>{person.source}</span>
                  </p>
                </div>
                {view === "on" ? (
                  <ActionButton tone="ghost" fields={{ intent: "remove", token: person.token, email: person.email }}>
                    {w["newsletter.admin.remove"]}
                  </ActionButton>
                ) : (
                  <ActionButton tone="ghost" className="text-danger" fields={{ intent: "erase", id: person.id }} confirm={fillWords(w["newsletter.admin.eraseConfirm"], { email: person.email })}>
                    {w["newsletter.admin.erase"]}
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
          <Pager {...pager} className="border-t border-border px-5 py-3.5 sm:px-6" />
        </AdminSection>
        <div className="grid gap-6">
          <AdminSection title={w["newsletter.admin.how"]}>
            <p className="text-[0.9375rem] leading-relaxed text-muted-foreground">{w["newsletter.admin.howText"]}</p>
          </AdminSection>
          <AdminSection title={w["newsletter.admin.add"]} description={w["newsletter.admin.addHint"]}>
            <Form key={people.length} method="post" className="grid gap-4">
              <Field label={w["newsletter.admin.email"]}>{(ids) => <Input {...ids} name="email" type="email" maxLength={160} required />}</Field>
              <Field label={w["newsletter.admin.name"]}>{(ids) => <Input {...ids} name="name" maxLength={80} />}</Field>
              <Button tone="secondary" disabled={busy}>
                {w["newsletter.admin.addIt"]}
              </Button>
            </Form>
          </AdminSection>
        </div>
      </div>
    </AdminPage>
  );
}
