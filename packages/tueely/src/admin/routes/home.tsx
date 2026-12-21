// The admin's first page: a card for each thing this person can do.
import { Link, useLoaderData, useRouteLoaderData, type LoaderFunctionArgs } from "react-router";
import { getTueely, requireStaff } from "../../server/index.js";
import { AdminErrorBoundary, AdminPage, ADMIN_LAYOUT_ID } from "../index.js";
import type { loader as layoutLoader } from "./layout.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const staff = await requireStaff(context, request);
  const { site } = getTueely(context);
  return { title: site.t("core.admin.welcome", { name: staff.name }), none: site.t("core.admin.none") };
}

export default function AdminHome() {
  const frame = useRouteLoaderData<typeof layoutLoader>(ADMIN_LAYOUT_ID);
  const { title, none } = useLoaderData<typeof loader>();
  const links = frame?.links ?? [];
  return (
    <AdminPage title={title}>
      {links.length === 0 ? <p className="text-muted-foreground">{none}</p> : null}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link to={link.href} className="flex h-full flex-col gap-2 rounded-card border border-border bg-card p-5 transition-colors hover:border-primary">
              <span className="flex items-center justify-between gap-3">
                <span className="text-lg font-semibold text-foreground">{link.label}</span>
                {link.count ? <span className="rounded-full bg-accent px-2.5 py-0.5 text-sm font-medium text-accent-foreground">{link.count}</span> : null}
              </span>
              {link.description ? <span className="text-sm text-muted-foreground">{link.description}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}

export { AdminErrorBoundary as ErrorBoundary };
