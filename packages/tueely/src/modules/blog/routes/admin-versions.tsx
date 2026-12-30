// How a post read before each change. Look at one, and bring it back.
import { Link, redirect, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { dateFormat } from "../../../core/index.js";
import { ActionButton, AdminErrorBoundary, AdminPage, AdminSection, EmptyState, wordsUnder } from "../../../admin/index.js";
import { formText, getTueely, logActivity, requireStaff } from "../../../server/index.js";
import { Markdown } from "../../../ui/index.js";
import { BLOG_VOCABULARY } from "../index.js";
import { getPost, listVersions, postPowers, restoreVersion } from "../server.js";

export { AdminErrorBoundary as ErrorBoundary };

export async function loader({ context, request, params }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.write");
  const { db, site } = getTueely(context);
  const id = params.id ?? "";
  const [post, versions] = await Promise.all([getPost(db, id), listVersions(db, id)]);
  if (!post) throw new Response(site.t("blog.problem.notFound"), { status: 404 });
  const powers = postPowers(staff, post);
  if (!powers.edit && !powers.publish) throw new Response(site.t("blog.problem.notAllowed"), { status: 403 });
  const when = dateFormat(site.site.locale, { dateStyle: "medium", timeStyle: "short", timeZone: site.site.timezone });
  const href = site.href("blog.adminVersions", { id });
  const asked = new URL(request.url).searchParams.get("version");
  const shown = versions.find((version) => version.id === asked) ?? null;
  const line = (savedAt: string, name: string) => site.t("blog.versions.saved", { when: when.format(new Date(savedAt)), name: name || post.author });
  return {
    words: wordsUnder(site.t, BLOG_VOCABULARY, "blog.versions."),
    back: { href: site.href("blog.adminPost", { id }), label: post.title },
    canRestore: powers.edit && shown !== null,
    shown: { id: shown?.id ?? null, title: shown?.title ?? post.title, excerpt: shown?.excerpt ?? post.excerpt, body: shown?.body ?? post.body },
    versions: [
      { id: null, href, line: line(post.updatedAt, post.updatedBy), label: site.t("blog.versions.current"), active: shown === null },
      ...versions.map((version) => ({ id: version.id, href: `${href}?version=${version.id}`, line: line(version.savedAt, version.savedBy), label: version.title, active: version.id === shown?.id })),
    ],
  };
}

export async function action({ context, request, params }: ActionFunctionArgs) {
  const staff = await requireStaff(context, request, "blog.write");
  const { db, site } = getTueely(context);
  const id = params.id ?? "";
  const post = await getPost(db, id);
  if (!post || !postPowers(staff, post).edit) throw new Response(site.t("blog.problem.notAllowed"), { status: 403 });
  if (await restoreVersion(db, id, formText(await request.formData(), "version", 40), staff)) {
    await logActivity(db, { actor: staff.name, module: "blog", summary: site.t("blog.activity.version", { title: post.title }) });
  }
  return redirect(`${site.href("blog.adminPost", { id })}?done=version`);
}

export default function AdminVersions() {
  const { words: w, back, versions, shown, canRestore } = useLoaderData<typeof loader>();
  return (
    <AdminPage title={w["blog.versions.title"]} description={w["blog.versions.about"]} back={back}>
      {versions.length === 1 ? (
        <AdminSection flush>
          <EmptyState>{w["blog.versions.none"]}</EmptyState>
        </AdminSection>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <AdminSection flush className="lg:sticky lg:top-6">
            <ul className="max-h-[70vh] overflow-y-auto">
              {versions.map((version) => (
                <li key={version.id ?? "now"} className="border-b border-border last:border-0">
                  <Link to={version.href} preventScrollReset aria-current={version.active ? "true" : undefined} className={`block px-5 py-3.5 ${version.active ? "bg-primary-soft" : "hover:bg-muted/50"}`}>
                    <span className="block truncate font-semibold">{version.label}</span>
                    <span className="block text-sm text-muted-foreground">{version.line}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </AdminSection>
          <AdminSection
            {...(canRestore && shown.id
              ? {
                  actions: (
                    <ActionButton tone="primary" fields={{ version: shown.id }}>
                      {w["blog.versions.restore"]}
                    </ActionButton>
                  ),
                }
              : {})}
          >
            <h2 className="display-md mb-4">{shown.title}</h2>
            {shown.excerpt ? <p className="mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground">{shown.excerpt}</p> : null}
            <Markdown text={shown.body} className="max-w-2xl" />
          </AdminSection>
        </div>
      )}
    </AdminPage>
  );
}
