// Every page of the site: the ones the owner wrote, such as about us and
// privacy, and the ones that come with the features, with where each is
// changed.
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { AdminErrorBoundary, AdminPage, AdminSection, EmptyState, MoveButtons, PartOfLink, wordsUnder } from "../../../admin/index.js";
import { editors, formText, getTueely, requireStaff } from "../../../server/index.js";
import { Badge, buttonClass, IconPlus, IconWrite } from "../../../ui/index.js";
import { WebsiteTabs, websiteTabs } from "../admin-parts.js";
import { WEBSITE_VOCABULARY } from "../index.js";
import { listPages, moveEntry } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "website.edit");
  const { site, db } = getTueely(context);
  const pages = await listPages(db);
  const editedAt = editors(site);
  const links = site.modules.flatMap((mod) => mod.nav ?? []);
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
    made: links.flatMap(({ route, label }) => {
      const editor = editedAt.get(route);
      return editor && staff.permissions.has(editor.permission) ? [{ id: route, title: site.t(label), address: site.href(route), href: site.href(editor.route) }] : [];
    }),
    newHref: site.href("website.adminPage", { id: "new" }),
    tabs: websiteTabs(site, "website.adminPages"),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.admin.", "website.page.", "website.contents.edit"),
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
  const { pages, made, newHref, tabs, words } = useLoaderData<typeof loader>();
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
      <AdminSection title={words["website.page.made"]} description={words["website.page.madeAbout"]} flush>
        <ul>
          {made.map((page) => (
            <li key={page.id} className="border-b border-border last:border-0">
              <PartOfLink to={page.href} from={{ title: words["website.admin.pages"] }} className="flex items-center justify-between gap-6 px-5 py-3.5 hover:bg-muted/50 sm:px-6">
                <span className="min-w-0">
                  <span className="block font-semibold">{page.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">{page.address}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <span className="max-sm:sr-only">{words["website.contents.edit"]}</span>
                  <IconWrite className="size-4.5" />
                </span>
              </PartOfLink>
            </li>
          ))}
        </ul>
      </AdminSection>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
