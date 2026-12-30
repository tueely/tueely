// What a page asks of the frame around it, in its `handle` export.
//
// Staff pages (the admin, the till) draw their own frame. A site's root
// layout asks this before drawing its header and footer:
//
//   const staffPage = useIsStaffPage();
//   {staffPage ? null : <SiteHeader ... />}
import { createContext, useContext } from "react";
import { useMatches } from "react-router";
import type { PageTops } from "../core/index.js";

/** A page's wishes for the frame. `export const handle = { tueely: { header: "brand" } } satisfies PageHandle`. */
export interface PageHandle<Data = unknown> {
  readonly tueely: {
    /** The page has its own frame. */
    readonly staffPage?: boolean;
    /**
     * The header in the brand colour, running into what's at the top of the
     * page. "brand" is for a page that always has a sign there, as the home
     * page does. "top" is for one that starts with a PageHeader: the header
     * then goes along with it, painted or plain.
     */
    readonly header?: "brand" | "top";
    /** "short" when the page itself ends with the address and hours, so the footer leaves them out. */
    readonly footer?: (data: Data) => "short" | "full";
    /** "small" keeps the help button to its picture, on a page with something of its own in that corner. */
    readonly help?: "small";
  };
}

/** What a staff page exports as its `handle`. */
export const STAFF_PAGE = Object.freeze({ tueely: { staffPage: true } });

/** What a page that starts with a PageHeader exports as its `handle`. */
export const PAGE_TOP = Object.freeze({ tueely: { header: "top" as const } });

/**
 * How the site has the top of its pages, for PageHeader. The frame around
 * the page provides it: `<PageTopsContext value={frame.tops}>`. In a frame
 * that doesn't, they're plain.
 */
export const PageTopsContext = createContext<PageTops>("plain");
export const usePageTops = (): PageTops => useContext(PageTopsContext);

/** Whether the page showing is a staff page, which has its own frame. */
export function useIsStaffPage(): boolean {
  return useMatches().some((match) => read(match.handle)?.staffPage === true);
}

/** What the page showing asked of the site's frame. */
export function usePageFrame(): { readonly header: "plain" | "brand" | "top"; readonly footer: "short" | "full"; readonly help: "small" | "full" } {
  let header: "plain" | "brand" | "top" = "plain";
  let footer: "short" | "full" = "full";
  let help: "small" | "full" = "full";
  for (const match of useMatches()) {
    const asked = read(match.handle);
    if (asked?.header) header = asked.header;
    if (asked?.help) help = asked.help;
    // No data means the page couldn't be loaded, and its error is showing instead.
    if (asked?.footer && match.loaderData) footer = asked.footer(match.loaderData);
  }
  return { header, footer, help };
}

function read(handle: unknown): PageHandle["tueely"] | undefined {
  return (handle as PageHandle | undefined)?.tueely;
}
