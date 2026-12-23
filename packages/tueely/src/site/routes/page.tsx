// Around every page a module adds to the site. It turns away requests for
// pages of features the owner switched off, and shows a page's errors where
// the page would be, between the site's own header and footer.
import { matchRoutes, Outlet, type LoaderFunctionArgs } from "react-router";
import { getTueely, missingPage } from "../../server/index.js";

export function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  if (site !== site.whole) {
    // The page's route is in the build whatever the owner chose, so work out which one this is.
    const routes = site.whole.routes.filter((route) => route.area === "site").map((route) => ({ id: route.id, path: `/${route.resolvedPath}` }));
    const match = matchRoutes(routes, new URL(request.url).pathname)?.at(-1);
    if (match?.route.id && !site.hasRoute(match.route.id)) throw missingPage(site);
  }
  return null;
}

export default function Page() {
  return <Outlet />;
}

export { PageMessage as ErrorBoundary } from "../message.js";
