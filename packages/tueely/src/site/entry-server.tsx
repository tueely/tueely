/**
 * Streams each page from the Worker: a site's app/entry.server.tsx is
 *
 *   export { default } from "tueely/site/entry-server";
 *
 * It's React Router's own code for Cloudflare. A site that needs more, such
 * as a header of its own on every page, can write that file itself.
 */
import { renderToReadableStream } from "react-dom/server";
import { ServerRouter, type EntryContext, type RouterContextProvider } from "react-router";
import { isRobot } from "../core/index.js";

export default async function handleRequest(request: Request, status: number, headers: Headers, routerContext: EntryContext, _context: RouterContextProvider): Promise<Response> {
  let isStreaming = false;
  const body = await renderToReadableStream(<ServerRouter context={routerContext} url={request.url} />, {
    onError(error: unknown) {
      status = 500;
      // An error before this is thrown below, and React Router shows it.
      if (isStreaming) console.error(error);
    },
  });
  isStreaming = true;

  // Search engines get the whole page at once.
  if (isRobot(request.headers.get("User-Agent") ?? "") || routerContext.isSpaMode) await body.allReady;

  headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(body, { headers, status });
}
