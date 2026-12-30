/**
 * Files that aren't photos: a recording, a flyer to print, a résumé sent
 * with a form. With an R2 bucket bound as MEDIA they go there, however big,
 * in parts the browser sends one after another. Without one, small files
 * are kept in D1.
 *
 * A file is for everyone or for staff with a permission. One for everyone
 * is at /media/<id>/<name>, and can be read from the middle, which is how a
 * player skips ahead. One for staff is at /admin/files/<id>.
 */
import type { RouterContextProvider } from "react-router";
import { numberFormat, toCsv } from "../core/index.js";
import { getTueely, type TueelyServerContext } from "./context.js";
import { newId } from "./crypto.js";
import type { Database } from "./database.js";
import { hasRoomFor, MAX_UPLOAD_D1, mediaBucket } from "./media.js";
import { requireStaff } from "./staff.js";

/** Rows as a spreadsheet the browser saves. Never kept in a cache: it's customers' details. */
export function csvFile(name: string, rows: Parameters<typeof toCsv>[0]): Response {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export type FileKind = "sound" | "document" | "photo";

const starts = (bytes: Uint8Array, text: string, at = 0) => [...text].every((letter, index) => bytes[at + index] === letter.charCodeAt(0));

/** Every kind of file the site takes, checked by what's in it: a name can say anything. */
const TYPES: readonly { readonly extension: string; readonly contentType: string; readonly kind: FileKind; readonly matches: (bytes: Uint8Array) => boolean }[] = [
  { extension: "mp3", contentType: "audio/mpeg", kind: "sound", matches: (b) => starts(b, "ID3") || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0 && (b[1]! & 0x06) !== 0) },
  { extension: "m4a", contentType: "audio/mp4", kind: "sound", matches: (b) => starts(b, "ftyp", 4) && /^(M4A|M4B|mp4|isom|dash|MSNV|iso|3gp)/.test(String.fromCharCode(...b.slice(8, 12))) },
  { extension: "ogg", contentType: "audio/ogg", kind: "sound", matches: (b) => starts(b, "OggS") },
  { extension: "wav", contentType: "audio/wav", kind: "sound", matches: (b) => starts(b, "RIFF") && starts(b, "WAVE", 8) },
  { extension: "aac", contentType: "audio/aac", kind: "sound", matches: (b) => b[0] === 0xff && (b[1]! & 0xf6) === 0xf0 },
  { extension: "pdf", contentType: "application/pdf", kind: "document", matches: (b) => starts(b, "%PDF-") },
  { extension: "docx", contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "document", matches: (b) => starts(b, "PK\u0003\u0004") },
  { extension: "odt", contentType: "application/vnd.oasis.opendocument.text", kind: "document", matches: (b) => starts(b, "PK\u0003\u0004") },
  { extension: "doc", contentType: "application/msword", kind: "document", matches: (b) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0 },
  { extension: "jpg", contentType: "image/jpeg", kind: "photo", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { extension: "png", contentType: "image/png", kind: "photo", matches: (b) => b[0] === 0x89 && starts(b, "PNG", 1) },
  { extension: "webp", contentType: "image/webp", kind: "photo", matches: (b) => starts(b, "RIFF") && starts(b, "WEBP", 8) },
  { extension: "heic", contentType: "image/heic", kind: "photo", matches: (b) => starts(b, "ftyp", 4) && /^(hei|mif1|msf1)/.test(String.fromCharCode(...b.slice(8, 12))) },
];

/**
 * What a file is, from its first bytes. Null when the site doesn't take it.
 * Word and OpenDocument files both look like any other zip, so for those the
 * name decides: a zip called anything else is refused, not passed off as one.
 */
export function fileType(name: string, bytes: Uint8Array): { readonly extension: string; readonly contentType: string; readonly kind: FileKind } | null {
  const said = /\.(\w{1,5})$/.exec(name)?.[1]?.toLowerCase();
  const fits = TYPES.filter((type) => type.matches(bytes));
  const found = fits.find((type) => type.extension === (said === "jpeg" ? "jpg" : said)) ?? (fits.length === 1 ? fits[0] : null);
  return found ? { extension: found.extension, contentType: found.contentType, kind: found.kind } : null;
}

/** How much the browser sends at once. R2 wants at least 5 MB in every part but the last. */
export const UPLOAD_PART = 8 * 1024 * 1024;
/** The largest file staff can upload, when there's a bucket for it: three hours of speech, and then some. */
export const MAX_FILE = 1_000_000_000;
/** The largest file a visitor can attach to a form. */
export const MAX_ATTACHMENT = 10_000_000;

export type FileProblem = "type" | "size" | "room" | "full" | "gone";

export interface StoredFile {
  readonly id: string;
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
}

interface FileRow {
  readonly id: string;
  readonly name: string;
  readonly content_type: string;
  readonly size: number;
  readonly permission: string | null;
  readonly upload: string | null;
  readonly data: ArrayBuffer | Uint8Array | number[] | null;
}

const key = (id: string) => `files/${id}`;

/** A name that's safe in an address and on any computer: "Week one.mp3" gives "Week-one.mp3". */
function cleanName(name: string, extension: string): string {
  const base = name
    .replace(/^.*[\\/]/, "")
    .replace(/\.\w{1,5}$/, "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return `${[...base].slice(0, 100).join("") || "file"}.${extension}`;
}

/** The address of a file for everyone. */
export const fileAddress = (file: Pick<StoredFile, "id" | "name">) => `/media/${file.id}/${encodeURIComponent(file.name)}`;

const idIn = (address: string | null) => /^\/media\/([\w-]{8,40})\/[^/]+$/.exec(address ?? "")?.[1] ?? null;

/**
 * Begins an upload by staff. Gives the file's ID and how big a part to send
 * at a time, or why it can't be kept: "full" when a test site that's open to
 * anyone has no more room, and "room" when it's too big for a site
 * without a bucket.
 */
export async function startUpload(tueely: TueelyServerContext, { name, size }: { readonly name: string; readonly size: number }): Promise<{ readonly ok: true; readonly id: string; readonly part: number } | { readonly ok: false; readonly problem: FileProblem }> {
  const { db } = tueely;
  const bucket = mediaBucket(tueely);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_FILE) return { ok: false, problem: "size" };
  if (size > MAX_UPLOAD_D1 && !bucket) return { ok: false, problem: "room" };
  await sweepFiles(tueely);
  const id = newId();
  // Its name and kind are settled when the first part shows what it is.
  await db.prepare("INSERT INTO core_files (id, name, content_type, size, upload) VALUES (?, ?, '', ?, 'waiting')").bind(id, name.slice(0, 200), size).run();
  // Asked once this one is counted, so that many at the same moment can't all slip in.
  if (!(await hasRoomFor(tueely, 0))) {
    await db.prepare("DELETE FROM core_files WHERE id = ?").bind(id).run();
    return { ok: false, problem: "full" };
  }
  return { ok: true, id, part: UPLOAD_PART };
}

/**
 * Takes one part of an upload, counting from 1. A file that fits in one is
 * kept at once. Gives what finishUpload needs to put the others together.
 */
export async function putPart(tueely: TueelyServerContext, id: string, number: number, bytes: ArrayBuffer, kinds: readonly FileKind[]): Promise<{ readonly ok: true; readonly etag: string } | { readonly ok: false; readonly problem: FileProblem }> {
  const { db } = tueely;
  const bucket = mediaBucket(tueely);
  const row = await readFile(db, id);
  if (!row?.upload) return { ok: false, problem: "gone" };
  const parts = Math.ceil(row.size / UPLOAD_PART);
  const expected = number < parts ? UPLOAD_PART : row.size - UPLOAD_PART * (parts - 1);
  if (number < 1 || number > parts || bytes.byteLength !== expected) return { ok: false, problem: "size" };
  let { upload, name, content_type: contentType } = row;
  if (number === 1) {
    const type = fileType(name, new Uint8Array(bytes, 0, Math.min(64, bytes.byteLength)));
    if (!type || !kinds.includes(type.kind)) {
      await db.prepare("DELETE FROM core_files WHERE id = ?").bind(id).run();
      return { ok: false, problem: "type" };
    }
    name = cleanName(name, type.extension);
    contentType = type.contentType;
  }
  if (parts === 1) {
    if (bucket) await bucket.put(key(id), bytes, { httpMetadata: { contentType } });
    await db.prepare("UPDATE core_files SET name = ?, content_type = ?, data = ? WHERE id = ?").bind(name, contentType, bucket ? null : new Uint8Array(bytes), id).run();
    return { ok: true, etag: "" };
  }
  if (!bucket?.createMultipartUpload || !bucket.resumeMultipartUpload) return { ok: false, problem: "room" };
  if (number === 1) {
    ({ uploadId: upload } = await bucket.createMultipartUpload(key(id), { httpMetadata: { contentType } }));
    await db.prepare("UPDATE core_files SET name = ?, content_type = ?, upload = ? WHERE id = ?").bind(name, contentType, upload, id).run();
  }
  const { etag } = await bucket.resumeMultipartUpload(key(id), upload!).uploadPart(number, bytes);
  return { ok: true, etag };
}

/** Puts the parts together. The file is there once this says so. */
export async function finishUpload(tueely: TueelyServerContext, id: string, etags: readonly string[]): Promise<{ readonly ok: true; readonly file: StoredFile } | { readonly ok: false; readonly problem: FileProblem }> {
  const { db } = tueely;
  const row = await readFile(db, id);
  if (!row?.upload || !row.content_type) return { ok: false, problem: "gone" };
  const parts = Math.ceil(row.size / UPLOAD_PART);
  if (etags.length !== parts) return { ok: false, problem: "size" };
  if (parts > 1) {
    const bucket = mediaBucket(tueely);
    if (!bucket?.resumeMultipartUpload) return { ok: false, problem: "room" };
    await bucket.resumeMultipartUpload(key(id), row.upload).complete(etags.map((etag, index) => ({ partNumber: index + 1, etag })));
  }
  await db.prepare("UPDATE core_files SET upload = NULL WHERE id = ?").bind(id).run();
  return { ok: true, file: toFile(row) };
}

/**
 * Keeps a file someone sent, in one go. With a permission only staff who
 * have it can open it; without one, everybody can.
 */
export async function saveFile(tueely: TueelyServerContext, file: File, { permission = null, kinds, max = MAX_ATTACHMENT }: { readonly permission?: string | null; readonly kinds: readonly FileKind[]; readonly max?: number }): Promise<{ readonly ok: true; readonly file: StoredFile } | { readonly ok: false; readonly problem: FileProblem }> {
  const bucket = mediaBucket(tueely);
  if (file.size > max) return { ok: false, problem: "size" };
  if (file.size > MAX_UPLOAD_D1 && !bucket) return { ok: false, problem: "size" };
  if (!(await hasRoomFor(tueely, file.size))) return { ok: false, problem: "full" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = fileType(file.name, bytes);
  if (!type || !kinds.includes(type.kind)) return { ok: false, problem: "type" };
  const stored: StoredFile = { id: newId(), name: cleanName(file.name, type.extension), contentType: type.contentType, size: bytes.length };
  if (bucket) await bucket.put(key(stored.id), bytes.buffer, { httpMetadata: { contentType: stored.contentType } });
  await tueely.db
    .prepare("INSERT INTO core_files (id, name, content_type, size, permission, is_kept, data) VALUES (?, ?, ?, ?, ?, 1, ?)")
    .bind(stored.id, stored.name, stored.contentType, stored.size, permission, bucket ? null : bytes)
    .run();
  return { ok: true, file: stored };
}

/** How much visitors can attach in a day, all of them together: many more forms than any business gets, and less than a script could fill a storage with that somebody pays for. */
export const MOST_ATTACHED = { bucket: 1_000_000_000, database: 100_000_000 };

async function hasRoomToday(tueely: TueelyServerContext, size: number, now = Date.now()): Promise<boolean> {
  const row = await tueely.db
    .prepare("SELECT coalesce(sum(size), 0) AS bytes FROM core_files WHERE permission IS NOT NULL AND created_at > ?")
    .bind(new Date(now - 86_400_000).toISOString())
    .first<{ bytes: number }>();
  return Number(row?.bytes ?? 0) + size <= (mediaBucket(tueely) ? MOST_ATTACHED.bucket : MOST_ATTACHED.database);
}

/** The largest file this site can take from a visitor. */
export const attachmentLimit = (tueely: TueelyServerContext) => (mediaBucket(tueely) ? MAX_ATTACHMENT : MAX_UPLOAD_D1);

/** What a form says about attaching a file here: what fits, and what was wrong with one that didn't. */
export function attachmentWords(tueely: TueelyServerContext): { readonly hint: string; readonly type: string; readonly size: string; readonly full: string } {
  const { t, site } = tueely.site;
  const size = numberFormat(site.locale, { maximumFractionDigits: 1 }).format(attachmentLimit(tueely) / 1_000_000);
  return { hint: t("core.attach.hint", { size }), type: t("core.attach.type"), size: t("core.attach.size", { size }), full: t("core.attach.full") };
}

/** Keeps a file a visitor attached: a document, or a photo of one. Only staff with the permission can open it. */
export async function saveAttachment(tueely: TueelyServerContext, file: File, permission: string): Promise<{ readonly ok: true; readonly file: StoredFile } | { readonly ok: false; readonly problem: "type" | "size" | "full" }> {
  if (!(await hasRoomToday(tueely, file.size))) return { ok: false, problem: "full" };
  const saved = await saveFile(tueely, file, { permission, kinds: ["document", "photo"], max: attachmentLimit(tueely) });
  return saved.ok ? saved : { ok: false, problem: saved.problem === "type" || saved.problem === "full" ? saved.problem : "size" };
}

/** Whether big files can be uploaded: a site without a bucket only takes small ones. */
export const takesBigFiles = (tueely: TueelyServerContext) => mediaBucket(tueely) !== null;

/** Ends an upload that isn't finished, and forgets what came of it. */
export async function stopUpload(tueely: TueelyServerContext, id: string): Promise<void> {
  const row = await readFile(tueely.db, id);
  if (row?.upload) await remove(tueely, [row]);
}

/**
 * A FileField in an admin form: gives the address to store, or a problem. A
 * file that was just uploaded is kept from here on, and the one it takes the
 * place of is deleted once the new address is stored: call deleteFile.
 */
export async function readFileField({ db }: Pick<TueelyServerContext, "db">, form: FormData, name: string): Promise<{ readonly ok: true; readonly url: string | null } | { readonly ok: false; readonly problem: "address" }> {
  const typed = String(form.get(`${name}Url`) ?? "").trim().slice(0, 1000);
  if (!typed) return { ok: true, url: null };
  if (!/^(\/(?![/\\])|https:\/\/)[^\s"'<>]+$/.test(typed)) return { ok: false, problem: "address" };
  await keepFile(db, typed);
  return { ok: true, url: typed };
}

/** Marks an uploaded file as used, by its address, so it isn't swept away. */
export async function keepFile(db: Database, address: string | null): Promise<void> {
  const id = idIn(address);
  if (id) await db.prepare("UPDATE core_files SET is_kept = 1 WHERE id = ?").bind(id).run();
}

/** Deletes a file, by its ID or its address. An address that's elsewhere is left alone. */
export const deleteFile = (tueely: TueelyServerContext, idOrAddress: string | null): Promise<void> => deleteFiles(tueely, [idOrAddress]);

/**
 * Deletes files, however many, in a few calls. Do it before deleting the
 * rows that name them: if it's cut short, what's left can still be found.
 */
export async function deleteFiles(tueely: TueelyServerContext, idsOrAddresses: Iterable<string | null>): Promise<void> {
  const ids = [...new Set([...idsOrAddresses].flatMap((entry) => (entry && /^[\w-]{8,40}$/.test(entry) ? entry : (idIn(entry) ?? []))))];
  // D1 takes a hundred values at a time.
  for (let at = 0; at < ids.length; at += 100) {
    const some = ids.slice(at, at + 100);
    const { results } = await tueely.db.prepare(`SELECT id, upload FROM core_files WHERE id IN (${some.map(() => "?").join(", ")})`).bind(...some).all<Pick<FileRow, "id" | "upload">>();
    await remove(tueely, results);
  }
}

/** Up to a hundred files. What's in the bucket goes first: a row can be found again, a file without one can't. */
async function remove(tueely: TueelyServerContext, rows: readonly Pick<FileRow, "id" | "upload">[]): Promise<void> {
  if (rows.length === 0) return;
  const bucket = mediaBucket(tueely);
  const isInParts = (row: Pick<FileRow, "upload">) => row.upload !== null && row.upload !== "waiting";
  for (const row of rows.filter(isInParts)) await bucket?.resumeMultipartUpload?.(key(row.id), row.upload!).abort().catch(() => {});
  const whole = rows.filter((row) => !isInParts(row)).map((row) => key(row.id));
  if (whole.length > 0) await bucket?.delete(whole);
  await tueely.db.prepare(`DELETE FROM core_files WHERE id IN (${rows.map(() => "?").join(", ")})`).bind(...rows.map((row) => row.id)).run();
}

/** Deletes uploads nothing used within two days: a form that was never saved, an upload that was stopped. */
async function sweepFiles(tueely: TueelyServerContext, now = Date.now()): Promise<void> {
  const { results } = await tueely.db.prepare("SELECT id, upload FROM core_files WHERE is_kept = 0 AND created_at < ? LIMIT 20").bind(new Date(now - 2 * 86_400_000).toISOString()).all<Pick<FileRow, "id" | "upload">>();
  await remove(tueely, results);
}

const readFile = (db: Database, id: string) => db.prepare("SELECT * FROM core_files WHERE id = ?").bind(id).first<FileRow>();
const toFile = (row: FileRow): StoredFile => ({ id: row.id, name: row.name, contentType: row.content_type, size: Number(row.size) });

/**
 * The part of a file a request asks for: "bytes=1000-" from a player that
 * skipped ahead. Null for the whole file, "none" for a part it doesn't have.
 */
export function readRange(header: string | null, size: number): { readonly offset: number; readonly length: number } | "none" | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  const last = size - 1;
  const from = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const to = match[1] && match[2] ? Math.min(Number(match[2]), last) : last;
  return from > last || to < from ? "none" : { offset: from, length: to - from + 1 };
}

/** The response for /media/<id>/<name>, or 404. Answers part of it when that's what's asked for. */
export async function serveFile(tueely: TueelyServerContext, request: Request, id: string): Promise<Response> {
  const row = /^[\w-]{8,40}$/.test(id) ? await readFile(tueely.db, id) : null;
  if (!row || row.permission || row.upload) return new Response("Not found", { status: 404 });
  return answerWith(tueely, row, {
    range: readRange(request.headers.get("Range"), Number(row.size)),
    headers: {
      // A file never changes: another one gets another address.
      "Cache-Control": "public, max-age=31536000, immutable",
      ...(new URL(request.url).searchParams.has("download") ? { "Content-Disposition": attachment(row.name) } : {}),
    },
  });
}

/** The response for a file only staff may open. Always saved, never shown: someone from outside sent it. */
export async function serveStaffFile(context: Readonly<RouterContextProvider>, request: Request, id: string): Promise<Response> {
  const staff = await requireStaff(context, request);
  const tueely = getTueely(context);
  const row = await readFile(tueely.db, id);
  if (!row || !row.permission || row.upload) return new Response("Not found", { status: 404 });
  if (!staff.permissions.has(row.permission)) return new Response(tueely.site.t("core.admin.noAccess"), { status: 403 });
  return answerWith(tueely, row, { range: null, headers: { "Cache-Control": "private, no-store", "Content-Disposition": attachment(row.name) } });
}

const attachment = (name: string) => `attachment; filename="${name.replace(/[^\w.-]+/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

async function answerWith(tueely: TueelyServerContext, row: FileRow, { range, headers: given }: { readonly range: ReturnType<typeof readRange>; readonly headers: Readonly<Record<string, string>> }): Promise<Response> {
  const size = Number(row.size);
  if (range === "none") return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const headers: Record<string, string> = {
    ...given,
    "Content-Type": row.content_type,
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Length": String(range?.length ?? size),
    ...(range ? { "Content-Range": `bytes ${range.offset}-${range.offset + range.length - 1}/${size}` } : {}),
  };
  const status = range ? 206 : 200;
  if (row.data) {
    // D1 gives a BLOB back as an array of numbers; SQLite elsewhere as bytes.
    const bytes = Uint8Array.from(row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : row.data);
    return new Response(range ? bytes.slice(range.offset, range.offset + range.length) : bytes, { status, headers });
  }
  const object = await mediaBucket(tueely)?.get(key(row.id), range ? { range } : undefined);
  return object ? new Response(object.body, { status, headers }) : new Response("Not found", { status: 404 });
}
