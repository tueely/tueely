// Staff pages (the admin, the till) draw their own frame. A site's root
// layout asks this before drawing its header and footer:
//
//   const staffPage = useIsStaffPage();
//   {staffPage ? null : <SiteHeader ... />}
import { useMatches } from "react-router";

/** What a staff page exports as its `handle`. */
export const STAFF_PAGE = Object.freeze({ tueely: { staffPage: true } });

/** Whether the page showing is a staff page, which has its own frame. */
export function useIsStaffPage(): boolean {
  return useMatches().some((match) => {
    const handle = match.handle as { tueely?: { staffPage?: boolean } } | undefined;
    return handle?.tueely?.staffPage === true;
  });
}
