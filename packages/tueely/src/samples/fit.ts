/**
 * Fits a sample to the site it's for. Its links go to the site's own
 * addresses, "/products" for a shop and "/menu" for a restaurant. A link to
 * a page the site doesn't have is left out, and so is a photo it has no file
 * for, because pages look right without a photo and not with a broken one.
 *
 * A sample writes a link as a route: "to:catalog.index#section-4". On its
 * own that's a field, such as link_url. In text it's a markdown link's
 * address: "[book ahead](to:bookings.index)".
 */
import type { ResolvedSite } from "../core/index.js";
import type { SampleRow, SampleTable } from "./sql.js";

/** The sample's photos a site has, as paths: "/photos/room.webp". null for all of them. */
export type SamplePhotos = ReadonlySet<string> | null;

const PHOTO = /^\/photos\/[\w-]+\.webp$/;
const TEXT_LINK = /\[([^\]]+)\]\(to:([^)\s]+)\)/g;

/** Tables whose rows are nothing without their photo. */
const PHOTOS_ONLY: ReadonlySet<string> = new Set(["gallery_photos"]);

export function fitTables(tables: readonly SampleTable[], site: ResolvedSite, photos: SamplePhotos): SampleTable[] {
  return tables.map(({ table, rows }) => {
    const fitted = rows.map((row) => fit(row, site, photos) as SampleRow);
    return { table, rows: PHOTOS_ONLY.has(table) ? fitted.filter((row) => row.image_url !== null) : fitted };
  });
}

/** Any value of a sample's, a whole setting too. What has to be left out comes back as null, and is taken off lists. */
export function fit(value: unknown, site: ResolvedSite, photos: SamplePhotos): unknown {
  if (typeof value === "string") {
    if (value.startsWith("to:")) return addressOf(value.slice(3), site);
    if (photos && PHOTO.test(value) && !photos.has(value)) return null;
    return value.replace(TEXT_LINK, (_, label: string, target: string) => {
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

/** A picture without its file, or a link with nowhere to go. */
function isEmptied(value: unknown): boolean {
  return typeof value === "object" && value !== null && (("src" in value && value.src === null) || ("href" in value && value.href === null));
}

/** "catalog.index#section-4" as "/menu#section-4", or null when the site has no such page. */
function addressOf(target: string, site: ResolvedSite): string | null {
  const [route = "", section] = target.split("#");
  if (!site.hasRoute(route)) return null;
  return `${site.href(route)}${section ? `#${section}` : ""}`;
}
