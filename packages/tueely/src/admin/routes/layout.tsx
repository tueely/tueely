// The admin's frame: the business's name, everything this person may do
// down the side, and the page. On a phone the side is behind a button.
import { useEffect, useRef } from "react";
import { Form, Link, NavLink, Outlet, useLoaderData, useLocation, useNavigation, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { IconButton, IconExternalLink, IconHome, IconMenu, IconSignOut, NamedIcon, Sheet, STAFF_PAGE } from "../../ui/index.js";
import { adminFrame, type AdminFrameData } from "../data.js";
import { Finder, FinderButton } from "../finder.js";
import { useAdminFrame } from "../parts.js";

export const handle = STAFF_PAGE;

export async function loader({ context, request }: LoaderFunctionArgs) {
  return adminFrame(context, request);
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => [
  { title: loaderData ? `${loaderData.words.admin} | ${loaderData.siteName}` : "Admin" },
  { name: "robots", content: "noindex, nofollow" },
];

export default function AdminLayout() {
  const data = useLoaderData<typeof loader>();
  const frame = useAdminFrame() ?? data;
  const { siteName, logo, home, words } = frame;
  const waiting = frame.links.some((link) => link.count);
  const loading = useNavigation().state === "loading";
  const { pathname } = useLocation();
  const menu = useRef<HTMLElement>(null);
  // With everything switched on the menu is longer than the window: show where you are.
  useEffect(() => {
    menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);
  const dark = "on-ink";

  return (
    <div className="min-h-dvh bg-[color-mix(in_oklab,var(--color-muted)_60%,var(--color-background))] lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)] print:block print:bg-transparent">
      <a href="#page" className="sr-only z-50 bg-primary px-5 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {words.skip}
      </a>
      {loading ? <div aria-hidden="true" className="tueely-loading fixed inset-x-0 top-0 z-50 h-0.75 bg-primary print:hidden" /> : null}

      <aside className={`sticky top-0 hidden h-dvh flex-col ${dark} lg:flex print:hidden`}>
        <Link to={home} className="flex items-center gap-3 px-6 pb-5 pt-6">
          <Brand name={siteName} logo={logo} />
        </Link>
        <div className="px-3 pb-3">
          <FinderButton label={words.find} />
        </div>
        <nav ref={menu} aria-label={words.admin} className="min-h-0 flex-1 scroll-py-10 overflow-y-auto px-3 pb-6 [scrollbar-color:color-mix(in_oklab,var(--color-ink-foreground)_30%,transparent)_transparent] [scrollbar-width:thin]">
          <AdminMenu frame={frame} />
        </nav>
        <Person frame={frame} />
      </aside>

      <header className={`sticky top-0 z-30 flex h-14 items-center justify-between gap-3 pl-4 pr-2 ${dark} lg:hidden print:hidden`}>
        <Link to={home} className="flex min-w-0 items-center gap-2.5">
          <Brand name={siteName} logo={logo} />
        </Link>
        <IconButton aria-label={words.menu} popoverTarget="admin-menu" className="relative">
          <IconMenu className="size-6" />
          {waiting ? <span className="absolute right-2 top-2 size-2.5 rounded-full bg-primary ring-2 ring-ink" /> : null}
        </IconButton>
      </header>
      <Sheet id="admin-menu" title={siteName} closeLabel={words.close} className={`${dark} bg-ink! text-ink-foreground! *:border-ink-foreground/15!`}>
        <nav aria-label={words.menu} className="px-3 pb-4 pt-3">
          <AdminMenu frame={frame} />
        </nav>
        <Person frame={frame} />
      </Sheet>

      <main id="page" tabIndex={-1} className="min-w-0 px-4 pt-7 outline-none sm:px-6 lg:px-10 lg:pt-10 print:p-0">
        <div className="mx-auto max-w-6xl pb-16">
          <Outlet />
        </div>
      </main>
      <Finder frame={frame} />
    </div>
  );
}

function Brand({ name, logo }: { readonly name: string; readonly logo: string | null }) {
  return (
    <>
      {logo ? (
        // Logos are drawn for a white page: on the dark side it sits on a tile.
        <span className="grid h-10 min-w-10 shrink-0 place-items-center rounded-[min(var(--radius-control),0.625rem)] bg-background px-1.5">
          <img src={logo} alt="" className="h-7 w-auto max-w-20 object-contain" />
        </span>
      ) : null}
      <span className="display-xs line-clamp-2 pt-[0.1em]">{name}</span>
    </>
  );
}

function AdminMenu({ frame }: { readonly frame: AdminFrameData }) {
  const look = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-10 items-center gap-3 lg:min-h-9 rounded-[min(var(--radius-control),0.625rem)] px-3 text-[0.9375rem] transition-colors ${
      isActive ? "bg-primary font-semibold text-primary-foreground" : "text-ink-foreground/85 hover:bg-ink-foreground/10 hover:text-ink-foreground"
    }`;
  return (
    <ul className="grid gap-5">
      <li>
        <NavLink to={frame.home} end className={look}>
          <IconHome className="size-4.5 shrink-0" />
          {frame.words.home}
        </NavLink>
      </li>
      {frame.groups.map((group) => (
        <li key={group.group}>
          <p className="px-3 pb-1.5 text-[0.8125rem] font-medium text-ink-foreground/55">{group.label}</p>
          <ul className="grid gap-0.5">
            {group.links.map((link) => (
              <li key={link.href}>
                <NavLink to={link.href} prefetch="intent" className={look}>
                  {link.icon ? <NamedIcon name={link.icon} className="size-4.5 shrink-0" /> : null}
                  <span className="min-w-0 flex-1 truncate">{link.label}</span>
                  {link.count ? <span className="type-figures min-w-5.5 rounded-full bg-primary px-1.5 text-center text-xs font-bold leading-5.5 text-primary-foreground in-aria-[current=page]:bg-primary-foreground in-aria-[current=page]:text-primary">{link.count}</span> : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Person({ frame }: { readonly frame: AdminFrameData }) {
  const { staff, words } = frame;
  const link = "flex min-h-9 cursor-pointer items-center gap-2 rounded-[min(var(--radius-control),0.625rem)] px-3 text-sm text-ink-foreground/85 hover:bg-ink-foreground/10 hover:text-ink-foreground";
  return (
    <div className="border-t border-ink-foreground/15 px-3 pb-4 pt-3">
      <p className="px-3 pb-2 text-sm">
        <span className="block truncate font-semibold">{staff.name}</span>
        {staff.role === staff.name ? null : <span className="text-ink-foreground/65">{staff.role}</span>}
      </p>
      <div className="flex flex-wrap">
        <a href="/" className={link}>
          <IconExternalLink className="size-4" />
          {words.viewSite}
        </a>
        <Form method="post" action={frame.signOut} reloadDocument>
          <button type="submit" className={link}>
            <IconSignOut className="size-4" />
            {words.signOut}
          </button>
        </Form>
      </div>
    </div>
  );
}

export function ErrorBoundary() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="display-md">Something went wrong</h1>
      <p className="mt-3 text-muted-foreground">
        <a href="/" className="font-semibold text-link underline underline-offset-4">
          Back to the site
        </a>
      </p>
    </main>
  );
}
