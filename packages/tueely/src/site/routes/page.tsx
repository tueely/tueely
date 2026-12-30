// Around every page a module adds to the site. It turns away requests for
// pages of features the owner switched off. What goes wrong on a page goes on
// to the root layout's ErrorBoundary, unless that's the package's: see
// page-in-frame.tsx.
import { matchRoutes, Outlet, type LoaderFunctionArgs } from "react-router";
import { getTueely, pageUrl } from "../../server/index.js";
import { nowhere } from "../nowhere.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const { site } = getTueely(context);
  if (site !== site.whole) {
    // The page's route is in the build whatever the owner chose, so work out which one this is.
    const routes = site.whole.routes.filter((route) => route.area === "site").map((route) => ({ id: route.id, path: `/${route.resolvedPath}` }));
    const match = matchRoutes(routes, pageUrl(request).pathname)?.at(-1);
    if (match?.route.id && !site.hasRoute(match.route.id)) throw await nowhere(context, request);
  }
  return null;
}

export default function Page() {
  return <Outlet />;
}
