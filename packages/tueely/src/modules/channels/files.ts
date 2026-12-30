/**
 * The files in posts, at /posted/<file>/<name>. One that's on Telegram is
 * asked for when someone opens it and passed straight on, so the site keeps
 * no copy and needs no storage. Cloudflare's cache holds on to it for a day,
 * close to whoever is listening.
 *
 * Players ask for a part at a time, which is how they skip ahead.
 */
import { redirect } from "react-router";
import { photoSizeName } from "../../core/index.js";
import { cacheKey, edgeCache, otherSiteAddress, readRange, type TueelyServerContext } from "../../server/index.js";
import type { ChannelFile } from "./posts.js";
import { fetchFile, telegramToken } from "./telegram.js";

/** What a browser may show by itself. Anything else is saved, never opened: it would run as part of the site. */
const SHOWN = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/[\w.+-]+|application\/pdf)$/;
const ENDINGS: Readonly<Record<string, string>> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "application/pdf": "pdf" };
/** A smaller picture of it has this in front of its name. */
const SMALL = "small";
/** How long a small picture's longer side is. */
const SMALL_SIDE = 640;

/** The name at the end of a file's address: its own, made safe, or what it is. */
function addressName(file: Pick<ChannelFile, "name" | "contentType" | "kind">): string {
  const own = file.name
    .replace(/^.*[\\/]/, "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return own || [file.kind, ENDINGS[file.contentType]].filter(Boolean).join(".");
}

/** Where a file is, for people: on this site, or its own address elsewhere. Null for one that only Telegram opens. */
export function fileHref(href: (route: string, params: Readonly<Record<string, string>>) => string, file: ChannelFile): string | null {
  if (file.url) return file.url;
  if (!file.telegramId) return null;
  const size = file.kind === "photo" && file.width && file.height ? photoSizeName({ width: file.width, height: file.height }) : "";
  return href("channels.file", { file: file.id, name: size ? `photo${size}.jpg` : addressName(file) });
}

/** A smaller picture of a photo, or a video's own picture. */
export function previewHref(href: (route: string, params: Readonly<Record<string, string>>) => string, file: ChannelFile): string | null {
  if (!file.previewId) return file.kind === "photo" ? fileHref(href, file) : null;
  const scale = file.width && file.height ? Math.min(1, SMALL_SIDE / Math.max(file.width, file.height)) : 0;
  const size = scale ? photoSizeName({ width: Math.round(file.width! * scale), height: Math.round(file.height! * scale) }) : "";
  return href("channels.file", { file: file.id, name: `${SMALL}${size}.jpg` });
}

interface Row {
  readonly telegram_id: string | null;
  readonly preview_id: string | null;
  readonly name: string;
  readonly content_type: string;
  readonly kind: string;
  readonly size: number | null;
}

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

/** One file, or the part of it that's asked for. */
export async function servePosted(tueely: TueelyServerContext, request: Request, id: string, name: string): Promise<Response> {
  const token = telegramToken(tueely);
  // Asked each time, so a post that's taken off the site is gone at once.
  const row = await tueely.db
    .prepare(
      "SELECT f.telegram_id, f.preview_id, f.name, f.content_type, f.kind, f.size FROM channels_files f JOIN channels_posts p ON p.id = f.post_id JOIN channels_pages c ON c.id = p.page_id WHERE f.id = ? AND p.is_visible = 1 AND c.shown != 'none'",
    )
    .bind(id)
    .first<Row>();
  const isSmall = name.startsWith(SMALL) && row?.preview_id !== null;
  const fileId = isSmall ? row?.preview_id : row?.telegram_id;
  if (!row || !fileId) return notFound();
  // Only the bot a post came in on can ask for its files. The test site has one of its own, or none, so what was copied from the real site is fetched from there.
  const realSite = tueely.site.env === "dev" ? otherSiteAddress(tueely, request) : null;
  const elsewhere = () => (realSite ? redirect(new URL(new URL(request.url).pathname, realSite).href) : notFound());
  if (!token) return elsewhere();

  const range = request.headers.get("Range");
  const cache = edgeCache();
  const kept = await cache?.match(cacheKey(request, range ? { Range: range } : {}));
  const saves = new URL(request.url).searchParams.has("download");
  if (kept) return saves ? withHeader(kept, "Content-Disposition", attachment(row)) : kept;

  const answer = await fetchFile(token, fileId, range);
  if (!answer?.ok) return elsewhere();
  const type = isSmall ? "image/jpeg" : row.content_type;
  const isShown = SHOWN.test(type);
  const headers: Record<string, string> = {
    "Content-Type": isShown ? type : "application/octet-stream",
    "Cache-Control": "public, max-age=86400",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    ...(isShown ? {} : { "Content-Disposition": attachment(row) }),
  };
  const length = Number(answer.headers.get("Content-Length") ?? row.size ?? 0);
  if (cache) keep(tueely, cache, cacheKey(request), headers, range ? () => fetchFile(token, fileId) : () => Promise.resolve(answer.clone()));
  const said = saves ? { ...headers, "Content-Disposition": attachment(row) } : headers;

  if (answer.status === 206) return new Response(answer.body, { status: 206, headers: { ...said, ...copied(answer, "Content-Length", "Content-Range") } });
  // The whole file, when only a part was wanted: the part is taken out of it here.
  const part = range && length > 0 ? readRange(range, length) : null;
  if (part === "none") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${length}` } });
  if (part && answer.body) return new Response(answer.body.pipeThrough(cut(part.offset, part.length)), { status: 206, headers: { ...said, "Content-Length": String(part.length), "Content-Range": `bytes ${part.offset}-${part.offset + part.length - 1}/${length}` } });
  return new Response(answer.body, { headers: { ...said, ...copied(answer, "Content-Length") } });
}

const copied = (from: Response, ...names: readonly string[]) => Object.fromEntries(names.flatMap((name) => (from.headers.has(name) ? [[name, from.headers.get(name)!]] : [])));

function withHeader(response: Response, name: string, value: string): Response {
  const headers = new Headers(response.headers);
  headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

const attachment = (row: Row) => {
  const name = addressName({ name: row.name, contentType: row.content_type, kind: row.kind as ChannelFile["kind"] });
  return `attachment; filename="${name.replace(/[^\w.-]+/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;
};

// Files on their way to the cache: a player asks for several parts of one at the same time.
const onTheirWay = new Set<string>();

/** Puts the whole file in the cache for next time, once, while the visitor is already being answered. */
function keep(tueely: TueelyServerContext, cache: NonNullable<ReturnType<typeof edgeCache>>, key: Request, headers: Readonly<Record<string, string>>, whole: () => Promise<Response | null>): void {
  if (onTheirWay.has(key.url)) return;
  onTheirWay.add(key.url);
  tueely.waitUntil(
    whole()
      .then((response) => (response?.status === 200 ? cache.put(key, new Response(response.body, { headers: { ...headers, ...copied(response, "Content-Length") } })) : undefined))
      .catch((error: unknown) => console.error("A file from Telegram wasn't kept in the cache:", error))
      .finally(() => onTheirWay.delete(key.url)),
  );
}

/** Lets through only some of what goes by. */
function cut(offset: number, length: number): TransformStream<Uint8Array, Uint8Array> {
  let at = 0;
  return new TransformStream({
    transform(chunk, controller) {
      const from = Math.max(0, offset - at);
      const to = Math.min(chunk.length, offset + length - at);
      if (to > from) controller.enqueue(chunk.subarray(from, to));
      at += chunk.length;
      if (at >= offset + length) controller.terminate();
    },
  });
}
