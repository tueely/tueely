/**
 * Fits a sample to the site it's for. Its links go to the site's own
 * addresses, "/products" for a shop and "/menu" for a restaurant. A link to
 * a page the site doesn't have is left out, and so is a photo it has no file
 * for, because pages look right without a photo and not with a broken one.
 * Recordings and other files are the same. A photo's file may have its size in its name, as
 * uploads do: "/photos/room.webp" finds "room-1300x867.webp".
 *
 * A sample writes a link as a route: "to:catalog.index#section-4", or
 * "to:forms.form/cake" for a page of something. On its own that's a field,
 * such as link_url. In text it's a markdown link's address:
 * "[book ahead](to:bookings.index)".
 */
import { readPhotoLine, writePhotoLine, type ResolvedSite } from "../core/index.js";
import type { SampleRow, SampleTable } from "./sql.js";

/** The sample's photos, recordings and other files a site has, as paths: "/photos/room.webp", "/audio/two-tones.mp3". null for all of them. */
export type SamplePhotos = ReadonlySet<string> | null;

const FILE = /^\/(?:photos\/[\w-]+\.(?:webp|jpg)|audio\/[\w-]+\.mp3|files\/[\w-]+\.pdf)$/;
const TEXT_LINK = /\[([^\]]+)\]\(to:([^)\s]+)\)/g;

/** Tables whose rows are nothing without their file, and the column it's in. */
const NEEDS_FILE: Readonly<Record<string, string>> = { gallery_photos: "image_url", sharing_items: "image_url", channels_files: "url" };

/** Tables whose rows are nothing without a row in another table, that table, and the columns that go together: `by` there, and `own` here ("id" when it isn't said). Each comes after the one it needs. */
const NEEDS_ROW: readonly { readonly table: string; readonly from: string; readonly by: string; readonly own?: string; readonly unless?: (row: SampleRow) => boolean }[] = [
  { table: "channels_posts", from: "channels_files", by: "post_id", unless: (row) => row.kind === "text" || row.kind === "link" },
  { table: "channels_listed", from: "channels_posts", by: "id", own: "post_id" },
  // A playlist has what's listed in it, and any other page its own posts.
  { table: "channels_pages", from: "channels_listed", by: "list_id", unless: (row) => !row.parent_id },
  { table: "channels_pages", from: "channels_posts", by: "page_id", unless: (row) => Boolean(row.parent_id) },
];

export function fitTables(tables: readonly SampleTable[], site: ResolvedSite, photos: SamplePhotos): SampleTable[] {
  const fitted = tables.map(({ table, rows }) => {
    const file = NEEDS_FILE[table];
    const all = rows.map((row) => fit(row, site, photos) as SampleRow);
    return { table, rows: file ? all.filter((row) => row[file] !== null) : all };
  });
  for (const { table, from, by, own = "id", unless } of NEEDS_ROW) {
    const there = new Set(fitted.filter((entry) => entry.table === from).flatMap((entry) => entry.rows.map((row) => row[by])));
    for (const entry of fitted) if (entry.table === table) entry.rows = entry.rows.filter((row) => unless?.(row) || there.has(row[own]));
  }
  return fitted;
}

/** The file a site has for one of the sample's, or null. */
function fileFor(path: string, photos: ReadonlySet<string>): string | null {
  return photos.has(path) ? path : ([...photos].find((file) => file.replace(/-\d+x\d+(?=\.\w+$)/, "") === path) ?? null);
}

/** Any value of a sample's, a whole setting too. What has to be left out comes back as null, and is taken off lists. */
export function fit(value: unknown, site: ResolvedSite, photos: SamplePhotos): unknown {
  if (typeof value === "string") {
    if (value.startsWith("to:")) return addressOf(value.slice(3), site);
    if (photos && FILE.test(value)) return fileFor(value, photos);
    return withPhotos(value, photos).replace(TEXT_LINK, (_, label: string, target: string) => {
      const address = addressOf(target, site);
      return address ? `[${label}](${address})` : label;
    });
  }
  if (Array.isArray(value)) return value.map((item) => fit(item, site, photos)).filter((item) => !isEmptied(item));
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).map(([key, item]) => [key, fit(item, site, photos)] as const);
    return Object.fromEntries(entries.map(([key, item]) => [key, isEmptied(item) ? null : item]));
  }
  return value;
}

/** A text with the photos the site has. A line for one it hasn't goes. */
function withPhotos(text: string, photos: SamplePhotos): string {
  if (!photos || !text.includes("](/photos/")) return text;
  const lines = text.split("\n").flatMap((line) => {
    const photo = readPhotoLine(line);
    if (!photo || !FILE.test(photo.src)) return [line];
    const src = fileFor(photo.src, photos);
    return src ? [writePhotoLine({ ...photo, src })] : [];
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

/** A picture without its file, or a link with nowhere to go. */
function isEmptied(value: unknown): boolean {
  return typeof value === "object" && value !== null && (("src" in value && value.src === null) || ("href" in value && value.href === null));
}

/** "catalog.index#section-4" as "/menu#section-4" and "forms.form/cake" as "/forms/cake", or null when the site has no such page. */
function addressOf(target: string, site: ResolvedSite): string | null {
  const [page = "", section] = target.split("#");
  const [route = "", ...values] = page.split("/");
  const found = site.routes.find((entry) => entry.id === route);
  if (!found) return null;
  // What comes after the route fills in its address, in order.
  const params = [...found.resolvedPath.matchAll(/:(\w+)/g)].map(([, name], index) => [name, values[index] ?? ""]);
  return `${site.href(route, Object.fromEntries(params))}${section ? `#${section}` : ""}`;
}
