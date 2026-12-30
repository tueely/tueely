// The other of a business's two sites, as one of them sees it: where it
// opens, and whether the real one is there yet.
import type { TueelyServerContext } from "./context.js";

/**
 * Whether this is somebody's own computer: running `react-router dev`, or a
 * built site with LOCAL_SIGN_IN in its .dev.vars, which never leaves the
 * computer. Both only at localhost.
 */
export function isOwnComputer({ mode, env }: Pick<TueelyServerContext, "mode" | "env">, request: Request): boolean {
  if (mode !== "development" && env["LOCAL_SIGN_IN"] !== "yes") return false;
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);
}

/**
 * Where the other site opens: at its address or, on somebody's own computer,
 * at the port beside this one's. The test site has the first of the two and
 * the real one the next, as `tueely dev` starts them. null when there's only
 * this one.
 */
export function otherSiteAddress(tueely: Pick<TueelyServerContext, "site" | "mode" | "env">, request: Request): string | null {
  const { otherUrl, env } = tueely.site;
  if (!otherUrl || !isOwnComputer(tueely, request)) return otherUrl;
  const { protocol, hostname, port } = new URL(request.url);
  return `${protocol}//${hostname}:${Number(port || 80) + (env === "dev" ? 1 : -1)}`;
}

/**
 * Where the real site can be opened, for its test site: at its own address
 * or, until that leads to it, at its second one. null while it's at neither.
 */
export async function openRealSite(tueely: Pick<TueelyServerContext, "site" | "mode" | "env">, request: Request): Promise<string | null> {
  const address = otherSiteAddress(tueely, request);
  const { secondUrl } = tueely.site.site;
  for (const at of [address, isOwnComputer(tueely, request) ? null : secondUrl]) if (at && (await isRealSiteOpen(tueely, at))) return at;
  return null;
}

/** Longer than a site takes to wake up, and not so long that whoever asked gives up. */
const LONGEST_ANSWER = 4000;

/**
 * Whether the real site is at its address yet. Before it opens there's
 * nothing there, or what the business had before. Its admin sends whoever
 * isn't signed in to its sign-in page, which no other site does. When it
 * can't be told, because something stands in front of it or it's slow
 * today, it's taken to be there.
 */
export async function isRealSiteOpen({ site }: Pick<TueelyServerContext, "site">, address: string): Promise<boolean> {
  try {
    const { status, headers } = await fetch(new URL(site.href("core.admin"), address).href, { redirect: "manual", signal: AbortSignal.timeout(LONGEST_ANSWER) });
    const to = headers.get("Location");
    if (status >= 300 && status < 400) return to !== null && new URL(to, address).pathname === site.href("core.signIn");
    // Cloudflare answers 530 for an address that isn't anywhere.
    return status === 403 || status === 429 || (status >= 500 && status !== 530);
  } catch (error) {
    return error instanceof Error && error.name === "TimeoutError";
  }
}
