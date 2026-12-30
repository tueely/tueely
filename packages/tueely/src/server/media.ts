/**
 * Photos uploaded in the admin. With an R2 bucket bound as MEDIA in
 * wrangler.jsonc, files go there; without one, they're kept in D1, which
 * suits a few dozen small photos. Either way they're served at
 * /media/<id>-<width>x<height>.<ext>, with a long cache, because a file
 * never changes: a new photo gets a new address. The size is in the name so
 * that every page that shows it knows it. See core/photo-size.ts.
 */
import { photoSizeName } from "../core/index.js";
import type { TueelyServerContext } from "./context.js";
import { newId } from "./crypto.js";
import { measurePhoto } from "./measure-photo.js";
import { isOpenSite } from "./staff.js";

/** The parts of an R2 bucket binding the package uses. */
export interface MediaBucket {
  put(key: string, value: ArrayBuffer | ReadableStream, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string | string[]): Promise<void>;
  /** For files too big to send at once. See files.ts. */
  createMultipartUpload?(key: string, options?: { httpMetadata?: { contentType?: string } }): Promise<{ readonly uploadId: string }>;
  resumeMultipartUpload?(key: string, uploadId: string): BucketUpload;
}

/** An upload to a bucket that comes in parts. */
export interface BucketUpload {
  uploadPart(partNumber: number, value: ArrayBuffer): Promise<{ readonly partNumber: number; readonly etag: string }>;
  complete(parts: { partNumber: number; etag: string }[]): Promise<unknown>;
  abort(): Promise<void>;
}

const TYPES: Readonly<Record<string, { readonly extension: string; readonly matches: (bytes: Uint8Array) => boolean }>> = {
  "image/jpeg": { extension: "jpg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { extension: "png", matches: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/webp": {
    extension: "webp",
    matches: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
  "image/avif": { extension: "avif", matches: (b) => String.fromCharCode(...b.slice(4, 12)) === "ftypavif" },
};

/** The largest photo, in bytes: D1 keeps a row to 2 MB. */
export const MAX_UPLOAD_D1 = 1_500_000;
export const MAX_UPLOAD_R2 = 8_000_000;

/** How much strangers can put on a test site that's open to anyone. Somebody pays for its storage. */
export const MAX_ON_OPEN_SITE = 1_000_000_000;

/**
 * Whether a file of this size still fits. Only a test site that's open to
 * anyone is ever full, and there's room again each time the real site brings
 * it up to date.
 */
export async function hasRoomFor(tueely: TueelyServerContext, size: number): Promise<boolean> {
  if (!isOpenSite(tueely)) return true;
  const since = (await tueely.settings.get<{ readonly toTest?: { readonly at: string } | null }>("core.copied"))?.toTest?.at ?? "";
  const added = (table: string) => `(SELECT coalesce(sum(size), 0) FROM ${table} WHERE created_at > ?1)`;
  const row = await tueely.db.prepare(`SELECT ${added("core_media")} + ${added("core_files")} AS bytes`).bind(since).first<{ bytes: number }>();
  return Number(row?.bytes ?? 0) + size <= MAX_ON_OPEN_SITE;
}

export type PhotoProblem = "type" | "size" | "full";
export type UploadResult = { readonly ok: true; readonly url: string } | { readonly ok: false; readonly problem: PhotoProblem };

/** Keeps an uploaded photo and gives its address. Only JPEG, PNG, WebP and AVIF, checked by their contents. */
export async function saveUpload(tueely: TueelyServerContext, file: File): Promise<UploadResult> {
  const bucket = mediaBucket(tueely);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = Object.entries(TYPES).find(([, kind]) => kind.matches(bytes));
  if (!type) return { ok: false, problem: "type" };
  if (bytes.length > (bucket ? MAX_UPLOAD_R2 : MAX_UPLOAD_D1)) return { ok: false, problem: "size" };
  if (!(await hasRoomFor(tueely, bytes.length))) return { ok: false, problem: "full" };
  const [contentType, { extension }] = type;
  const id = `${newId()}${photoSizeName(measurePhoto(bytes))}.${extension}`;
  if (bucket) {
    await bucket.put(`media/${id}`, bytes.buffer, { httpMetadata: { contentType } });
    await tueely.db.prepare("INSERT INTO core_media (id, content_type, size) VALUES (?, ?, ?)").bind(id, contentType, bytes.length).run();
  } else {
    await tueely.db
      .prepare("INSERT INTO core_media (id, content_type, size, data) VALUES (?, ?, ?, ?)")
      .bind(id, contentType, bytes.length, bytes)
      .run();
  }
  return { ok: true, url: `/media/${id}` };
}

/** The response for /media/<id>, or 404. */
export async function serveMedia(tueely: TueelyServerContext, id: string): Promise<Response> {
  if (!/^[\w-]{8,40}\.(jpg|png|webp|avif)$/.test(id)) return new Response("Not found", { status: 404 });
  const headers = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" };
  const bucket = mediaBucket(tueely);
  if (bucket) {
    const object = await bucket.get(`media/${id}`);
    if (object) return new Response(object.body, { headers: { ...headers, "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream" } });
  }
  const row = await tueely.db
    .prepare("SELECT content_type, data FROM core_media WHERE id = ? AND data IS NOT NULL")
    .bind(id)
    .first<{ content_type: string; data: ArrayBuffer | Uint8Array | number[] }>();
  if (!row) return new Response("Not found", { status: 404 });
  // D1 gives a BLOB back as an array of numbers; SQLite elsewhere as bytes.
  const body = Uint8Array.from(row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : row.data);
  return new Response(body, { headers: { ...headers, "Content-Type": row.content_type } });
}

/** Deletes an uploaded photo by its address. Addresses that aren't uploads are left alone. */
export const deleteUpload = (tueely: TueelyServerContext, url: string | null): Promise<void> => deleteUploads(tueely, [url]);

/** Deletes uploaded photos, however many, in a few calls. */
export async function deleteUploads(tueely: TueelyServerContext, urls: Iterable<string | null>): Promise<void> {
  const ids = [...new Set([...urls].flatMap((url) => /^\/media\/(.+)$/.exec(url ?? "")?.[1] ?? []))];
  // D1 takes a hundred values at a time.
  for (let at = 0; at < ids.length; at += 100) {
    const some = ids.slice(at, at + 100);
    await mediaBucket(tueely)?.delete(some.map((id) => `media/${id}`));
    await tueely.db.prepare(`DELETE FROM core_media WHERE id IN (${some.map(() => "?").join(", ")})`).bind(...some).run();
  }
}

/**
 * A photo field in an admin form: a new file in `<name>File`, an address
 * typed in `<name>Url`, or `<name>Remove` ticked. Gives the address to
 * store, the current one when nothing changed, or a problem.
 */
export async function readImageField(
  tueely: TueelyServerContext,
  form: FormData,
  name: string,
  current: string | null,
): Promise<{ readonly ok: true; readonly url: string | null } | { readonly ok: false; readonly problem: PhotoProblem | "url" }> {
  if (form.get(`${name}Remove`) !== null) return { ok: true, url: null };
  const file = form.get(`${name}File`);
  if (file instanceof File && file.size > 0) {
    const saved = await saveUpload(tueely, file);
    return saved.ok ? { ok: true, url: saved.url } : saved;
  }
  const typed = String(form.get(`${name}Url`) ?? "").trim();
  if (typed === "" || typed === current) return { ok: true, url: current };
  if (/^\/[^/\\]/.test(typed) || /^https:\/\/[^\s]+$/.test(typed)) return { ok: true, url: typed };
  return { ok: false, problem: "url" };
}

/** What was wrong with a photo, in the site's words. */
export function photoProblem(tueely: Pick<TueelyServerContext, "site">, problem: PhotoProblem | "url"): string {
  return tueely.site.t(`core.photo.${problem === "url" ? "address" : problem}`);
}

/** The bucket files are kept in, when the site has one. */
export function mediaBucket(tueely: Pick<TueelyServerContext, "env">): MediaBucket | null {
  const bucket = tueely.env.MEDIA as MediaBucket | undefined;
  return bucket && typeof bucket.put === "function" ? bucket : null;
}
