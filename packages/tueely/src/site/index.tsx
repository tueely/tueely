/**
 * import App, { Layout } from "tueely/site"
 *
 * The default root layout: the page's <html>, the header, the footer, the
 * cart, and what shows when something goes wrong. A site's app/root.tsx is
 * three lines: see tueely/site/server.
 *
 * Every part is exported, so a site that wants its own header can use the
 * rest as it is.
 */
import type { ReactNode } from "react";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useRouteError, useRouteLoaderData, type MetaDescriptor } from "react-router";
import { NewsletterForm } from "../modules/newsletter/ui.js";
import { CartButton, CartPanel, CartStrip } from "../modules/ordering/ui.js";
import { Announcement, JsonLd, MessagePage, SiteFooter, SiteHeader, useIsStaffPage, usePageFrame } from "../ui/index.js";
import type { FrameData } from "./frame.js";
import { waysOn } from "./message.js";

export type { FrameData } from "./frame.js";
export { PageMessage } from "./message.js";

/** The root loader's data. undefined only when the loader itself failed. */
export function useFrame(): FrameData | undefined {
  return useRouteLoaderData("root") as FrameData | undefined;
}

export function meta({ loaderData }: { loaderData?: FrameData }): MetaDescriptor[] {
  return loaderData ? [{ title: loaderData.site.name }] : [];
}

/** The page's <html>. The owner's look is written into it, so it's right from the first paint. */
export function Layout({ children }: { readonly children: ReactNode }) {
  const frame = useFrame();
  return (
    <html lang={frame?.site.locale ?? "en"}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        {/* Before the page's own, because browsers go by the first. */}
        {frame?.barColor ? <meta name="theme-color" content={frame.barColor} /> : null}
        <Meta />
        {/* First, so an icon in the site's own `links` wins. */}
        {frame?.icon ? <link rel="icon" href={frame.icon} {...(frame.icon.toLowerCase().endsWith(".svg") ? { type: "image/svg+xml" } : {})} /> : null}
        <Links />
        {/* Only colours and sizes the server made: see lookCss in core/look.ts. */}
        {frame?.look ? <style data-tueely-look="" dangerouslySetInnerHTML={{ __html: frame.look }} /> : null}
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/** Every page: the site's own in the header and footer, staff pages on their own. */
export default function App() {
  const staffPage = useIsStaffPage();
  return staffPage ? <Outlet /> : <SiteFrame>{<Outlet />}</SiteFrame>;
}

/** The header, the footer and the cart, around a page. */
export function SiteFrame({ children }: { readonly children: ReactNode }) {
  const frame = useFrame();
  const page = usePageFrame();
  const { pathname } = useLocation();
  if (!frame) return <>{children}</>;
  const { site, nav, actions, contact, hours, links, small, cart, newsletter, words, announcement } = frame;
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#page" className="sr-only z-50 bg-ink px-5 py-3 font-semibold text-ink-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {words["core.nav.skip"]}
      </a>
      <Announcement text={announcement} />
      <SiteHeader
        site={site}
        nav={nav}
        actions={actions}
        status={hours?.status ?? null}
        contact={contact}
        tone={page.header}
        words={{ main: words["core.nav.main"], menu: words["core.nav.menu"], close: words["core.nav.close"], more: words["core.nav.more"] }}
      >
        {cart ? <CartButton cart={cart} /> : null}
      </SiteHeader>
      <div id="page" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </div>
      {cart ? <CartStrip cart={cart} /> : null}
      <SiteFooter site={site} nav={nav} contact={page.footer === "short" ? null : contact} hours={page.footer === "short" ? null : hours} links={links} small={small} words={{ explore: words["core.footer.explore"] }}>
        {newsletter && pathname !== newsletter.action ? (
          <div className="grid items-end gap-x-16 gap-y-7 lg:grid-cols-2">
            <div>
              <h2 className="display-lg">{newsletter.words.heading}</h2>
              <p className="mt-3 max-w-md leading-relaxed text-ink-foreground/80">{newsletter.words.intro}</p>
            </div>
            <NewsletterForm form={newsletter} />
          </div>
        ) : null}
      </SiteFooter>
      {cart ? <CartPanel cart={cart} /> : null}
      <JsonLd data={frame.structuredData} />
    </div>
  );
}

/**
 * When a page of the site's own breaks, or the frame itself does. The
 * package's pages catch their own first: see site/routes/page.tsx.
 */
export function ErrorBoundary() {
  const error = useRouteError();
  const frame = useFrame();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  // Nothing of the site could be read: say so in the plainest way there is.
  if (!frame) {
    return (
      <MessagePage
        title={missing ? "Nothing here" : "That didn't work"}
        text={missing ? "The page may have moved, or the address has a typo in it." : "Something went wrong on our side. Try again in a minute."}
        links={[{ href: "/", label: "Go to the home page" }]}
      />
    );
  }
  const { words } = frame;
  return (
    <SiteFrame>
      <MessagePage
        title={words[missing ? "core.notFound.title" : "core.error.title"]}
        text={words[missing ? "core.notFound.text" : "core.error.text"]}
        links={waysOn(words["core.error.home"], frame.nav)}
      />
    </SiteFrame>
  );
}
