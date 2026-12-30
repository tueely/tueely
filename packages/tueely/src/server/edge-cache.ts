/**
 * What this site passes on from another one, kept close to whoever asked for
 * a while: a video's picture, a recording on Telegram. It's Cloudflare's
 * cache, which costs nothing and counts as no storage. It only keeps things
 * on a domain of the site's own: on a *.workers.dev address every request
 * goes to the other site again.
 *
 * https://developers.cloudflare.com/workers/runtime-apis/cache/
 */
import type { TueelyServerContext } from "./context.js";

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

/** The cache, or null where there isn't one, as in a test. */
export function edgeCache(): EdgeCache | null {
  const all = (globalThis as { caches?: { default?: EdgeCache } }).caches;
  return all?.default ?? null;
}

/** What a file is kept under: its address, and nothing of who asked for it. */
export const cacheKey = (request: Request, headers: Readonly<Record<string, string>> = {}) => new Request(new URL(new URL(request.url).pathname, request.url), { headers });

const DAY = 86_400;

/** The picture of a video on YouTube or Vimeo, at /media/youtube/<id>.jpg: visitors get it from here, so the other site isn't told about them. */
export async function servePoster(tueely: Pick<TueelyServerContext, "waitUntil">, request: Request, service: "youtube" | "vimeo", name: string): Promise<Response> {
  const id = (service === "youtube" ? /^([\w-]{11})\.jpg$/ : /^(\d{5,15})\.jpg$/).exec(name)?.[1];
  if (!id) return new Response("Not found", { status: 404 });
  const cache = edgeCache();
  const key = cacheKey(request);
  const kept = await cache?.match(key);
  if (kept) return kept;
  const picture = await findPicture(service, id).catch(() => null);
  // Asked again tomorrow: a video that's just been put up doesn't have a big one yet.
  if (!picture) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  const response = new Response(picture.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": `public, max-age=${DAY}`, "X-Content-Type-Options": "nosniff" } });
  if (cache) tueely.waitUntil(cache.put(key, response.clone()));
  return response;
}

async function findPicture(service: "youtube" | "vimeo", id: string): Promise<Response | null> {
  const addresses =
    service === "youtube"
      ? // The biggest isn't there for every video.
        ["maxresdefault", "hqdefault"].map((size) => `https://i.ytimg.com/vi/${id}/${size}.jpg`)
      : await fetch(`https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(`https://vimeo.com/${id}`)}`)
          .then((response) => (response.ok ? (response.json() as Promise<{ thumbnail_url?: string }>) : null))
          .then((said) => (said?.thumbnail_url?.startsWith("https://i.vimeocdn.com/") ? [said.thumbnail_url] : []));
  for (const address of addresses) {
    const response = await fetch(address);
    if (response.ok && /^image\/(jpeg|webp|png)/.test(response.headers.get("Content-Type") ?? "")) return response;
  }
  return null;
}
