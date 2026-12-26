// The pages the owner wrote: about us, privacy, catering.
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, fillWords, MoveButtons, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { listPages, moveEntry } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { site, db } = getTueely(context);
  const pages = await listPages(db);
  const formatter = dateFormat(site.site.locale, { dateStyle: "medium", timeZone: site.site.timezone });
  return {
    pages: pages.map((page) => ({
      id: page.id,
      title: page.title,
      isPublished: page.isPublished,
      place: page.place,
      address: site.href("website.page", { page: page.slug }),
      href: site.href("website.adminPage", { id: page.id }),
      updated: site.t("website.page.updated", { when: formatter.format(new Date(page.updatedAt)) }),
    })),
    newHref: site.href("website.adminPage", { id: "new" }),
    tabs: websiteTabs(site, "website.adminPages"),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.page."),
  };
}

export async function action({ context, request }: ActionFunctionArgs) {
  await requireStaff(context, request, "website.edit");
  const { db } = getTueely(context);
  const form = await request.formData();
  if (form.get("intent") === "move") await moveEntry(db, "pages", formText(form, "id", 40), form.get("by") === "-1" ? -1 : 1);
  return { ok: true as const };
}

export default function AdminPages() {
  const { pages, newHref, tabs, words } = useLoaderData<typeof loader>();
  const add = (
    <Link to={newHref} className={buttonClass("primary", pages.length > 0 ? "md" : "lg")}>
      <IconPlus className="size-4.5" />
      {words["website.page.add"]}
    </Link>
  );
  return (
    <AdminPage title={words["website.admin.pages"]} description={words["website.admin.pagesAbout"]} actions={pages.length > 0 ? add : undefined}>
      <WebsiteTabs tabs={tabs} />
      <AdminSection flush>
        {pages.length === 0 ? (
          <EmptyState action={add}>{words["website.page.none"]}</EmptyState>
        ) : (
          <ul>
            {pages.map((page, index) => (
              <li key={page.id} className="flex items-center gap-3 border-b border-border pr-3 last:border-0">
                <Link to={page.href} className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 hover:bg-muted/50 sm:px-6">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2.5">
                      <span className="font-semibold">{page.title}</span>
                      {page.isPublished ? null : <Badge>{words["website.page.draft"]}</Badge>}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">{page.address}</span>
                  </span>
                  <span className="text-sm text-muted-foreground">{page.updated}</span>
                </Link>
                <MoveButtons id={page.id} name={page.title} first={index === 0} last={index === pages.length - 1} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
