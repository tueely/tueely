// The admin's frame: the site's name, the links this person may use, and
// signing out. Every admin page shows inside it.
import { Form, Link, NavLink, Outlet, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { STAFF_PAGE } from "../../ui/index.js";
import { adminFrame } from "../data.js";

export const handle = STAFF_PAGE;

export async function loader({ context, request }: LoaderFunctionArgs) {
  return adminFrame(context, request);
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.words.admin} · ${loaderData.siteName}` : "Admin" },
  { name: "robots", content: "noindex, nofollow" },
];

export default function AdminLayout() {
  const { siteName, staff, links, home, signOut, words } = useLoaderData<typeof loader>();
  const navLink = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
    }`;
  const nav = (
    <ul className="flex flex-col gap-1">
      <li>
        <NavLink to={home} end className={navLink}>
          {words.home}
        </NavLink>
      </li>
      {links.map((link) => (
        <li key={link.href}>
          <NavLink to={link.href} className={navLink}>
            <span>{link.label}</span>
            {link.count ? <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground">{link.count}</span> : null}
          </NavLink>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to={home} className="flex items-baseline gap-2">
            <span className="font-display text-lg font-semibold text-foreground">{siteName}</span>
            <span className="text-sm text-muted-foreground">{words.admin}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">
              {staff.name} · {staff.role}
            </span>
            <a href="/" className="text-foreground hover:text-primary">
              {words.viewSite}
            </a>
            <Form method="post" action={signOut} reloadDocument>
              <button type="submit" className="text-foreground hover:text-primary">
                {words.signOut}
              </button>
            </Form>
          </div>
        </div>
        <details className="border-t border-border px-4 py-2 lg:hidden">
          <summary className="cursor-pointer text-sm font-medium text-foreground">{words.menu}</summary>
          <nav aria-label={words.admin} className="mt-2">
            {nav}
          </nav>
        </details>
      </header>
      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8">
        <nav aria-label={words.admin} className="hidden w-56 shrink-0 lg:block">
          {nav}
        </nav>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function ErrorBoundary() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="font-display text-2xl font-semibold text-foreground">Something went wrong</h1>
      <p className="mt-2 text-muted-foreground">
        <a href="/" className="text-primary underline">
          Back to the site
        </a>
      </p>
    </main>
  );
}
