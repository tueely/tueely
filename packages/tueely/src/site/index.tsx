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
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useRouteLoaderData, type MetaDescriptor } from "react-router";
import { AudioPlayer } from "../modules/channels/ui.js";
import { NewsletterForm } from "../modules/newsletter/ui.js";
import { CartButton, CartPanel, CartStrip } from "../modules/ordering/ui.js";
import { HelpButton } from "../modules/website/ui.js";
import { Announcement, EmbedProvider, JsonLd, PageTopsContext, PhotoViewerProvider, SiteFooter, SiteHeader, useIsStaffPage, usePageFrame } from "../ui/index.js";
import type { FrameData } from "./frame.js";
import { PageMessage } from "./message.js";
import { StaffButton } from "./staff-button.js";
import { TestSiteBand } from "./test-site-band.js";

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
  const { site, nav, actions, contact, hours, links, small, cart, newsletter, player, edit, help, tops, words, announcement, testSite } = frame;
  const onBrand = page.header === "brand" || (page.header === "top" && tops === "painted");
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#page" className="sr-only z-50 bg-ink px-5 py-3 font-semibold text-ink-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {words["core.nav.skip"]}
      </a>
      {testSite ? <TestSiteBand {...testSite} /> : null}
      <Announcement text={announcement} />
      <SiteHeader
        site={site}
        nav={nav}
        actions={actions}
        status={hours?.status ?? null}
        contact={contact}
        tone={onBrand ? "brand" : "plain"}
        tagline={false}
        sticky
        words={{ main: words["core.nav.main"], menu: words["core.nav.menu"], close: words["core.nav.close"], more: words["core.nav.more"] }}
      >
        {cart ? <CartButton cart={cart} /> : null}
      </SiteHeader>
      <div id="page" tabIndex={-1} className="flex-1 outline-none">
        <PhotoViewerProvider
          words={{ larger: words["core.photo.larger"], close: words["core.photo.close"], previous: words["core.photo.previous"], next: words["core.photo.next"], photoOf: words["core.photo.of"] }}
        >
          <EmbedProvider words={frame.embed}>
            <PageTopsContext value={tops}>{children}</PageTopsContext>
          </EmbedProvider>
        </PhotoViewerProvider>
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
      {player ? <AudioPlayer words={player} /> : null}
      {edit ? <StaffButton edit={edit} /> : null}
      {help ? <HelpButton help={help} phone={contact?.phone ?? null} status={hours?.status ?? null} /> : null}
      <JsonLd data={frame.structuredData} />
    </div>
  );
}

/**
 * When something goes wrong: on a page of the site's own, or in the frame
 * itself. The package's pages show theirs where the page would have been:
 * see tueelyRoutes. A site that exports an ErrorBoundary of its own instead
 * gets every error.
 */
export function ErrorBoundary() {
  return (
    <SiteFrame>
      <PageMessage />
    </SiteFrame>
  );
}
