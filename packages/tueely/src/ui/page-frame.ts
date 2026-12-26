// What a page asks of the frame around it, in its `handle` export.
//
// Staff pages (the admin, the till) draw their own frame. A site's root
// layout asks this before drawing its header and footer:
//
//   const staffPage = useIsStaffPage();
//   {staffPage ? null : <SiteHeader ... />}
import { useMatches } from "react-router";

/** A page's wishes for the frame. `export const handle = { tueely: { header: "brand" } } satisfies PageHandle`. */
export interface PageHandle<Data = unknown> {
  readonly tueely: {
    /** The page has its own frame. */
    readonly staffPage?: boolean;
    /** The header in the brand colour, running into a sign at the top of the page. */
    readonly header?: "brand";
    /** "short" when the page itself ends with the address and hours, so the footer leaves them out. */
    readonly footer?: (data: Data) => "short" | "full";
  };
}

/** What a staff page exports as its `handle`. */
export const STAFF_PAGE = Object.freeze({ tueely: { staffPage: true } });

/** Whether the page showing is a staff page, which has its own frame. */
export function useIsStaffPage(): boolean {
  return useMatches().some((match) => read(match.handle)?.staffPage === true);
}

/** What the page showing asked of the site's header and footer. */
export function usePageFrame(): { readonly header: "plain" | "brand"; readonly footer: "short" | "full" } {
  let header: "plain" | "brand" = "plain";
  let footer: "short" | "full" = "full";
  for (const match of useMatches()) {
    const asked = read(match.handle);
    if (asked?.header) header = asked.header;
    // No data means the page couldn't be loaded, and its error is showing instead.
    if (asked?.footer && match.loaderData) footer = asked.footer(match.loaderData);
  }
  return { header, footer };
}

function read(handle: unknown): PageHandle["tueely"] | undefined {
  return (handle as PageHandle | undefined)?.tueely;
}
