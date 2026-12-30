// The address of the page a request is for.

/**
 * Moving between pages, the browser asks only for a page's data: at the
 * page's own address with .data on the end, and that's the address its
 * loader gets. This is the page's address again, for a link to it, a
 * canonical address, or a way back:
 *
 *   /about.data?_routes=…  is  /about
 *   /_.data                is  /
 *
 * A request for the page itself has its own address already.
 */
export function pageUrl(request: Pick<Request, "url">): URL {
  const url = new URL(request.url);
  if (!url.pathname.endsWith(".data")) return url;
  // React Router 7 called the home page's /_root.data.
  url.pathname = url.pathname.replace(/\/_(?:root)?\.data$/, "/").replace(/\.data$/, "");
  url.searchParams.delete("_routes");
  return url;
}
