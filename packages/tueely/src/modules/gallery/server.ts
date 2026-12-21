// The gallery's photos. Public, for a client's home page showcase: import
// from "tueely/gallery/server".
import { newId, type Database } from "../../server/index.js";

export interface GalleryPhoto {
  readonly id: string;
  readonly imageUrl: string;
  /** What the photo shows, for people who can't see it. */
  readonly alt: string;
  readonly caption: string | null;
  /** Where the showcase links to, such as "/menu". */
  readonly linkUrl: string | null;
  readonly isFeatured: boolean;
  readonly isVisible: boolean;
  readonly position: number;
}

export interface PhotoInput {
  readonly imageUrl: string;
  readonly alt: string;
  readonly caption: string | null;
  readonly linkUrl: string | null;
  readonly isFeatured: boolean;
  readonly isVisible: boolean;
}

/** Every photo in order: the visible ones only, unless `includeHidden`. */
export async function listPhotos(db: Database, { includeHidden = false }: { includeHidden?: boolean } = {}): Promise<GalleryPhoto[]> {
  const { results } = await db
    .prepare(`SELECT * FROM gallery_photos ${includeHidden ? "" : "WHERE is_visible = 1"} ORDER BY position, created_at`)
    .all<PhotoRow>();
  return results.map(toPhoto);
}

/** The visible photos featured for the home page, in order. */
export async function listFeaturedPhotos(db: Database, limit = 12): Promise<GalleryPhoto[]> {
  const { results } = await db
    .prepare("SELECT * FROM gallery_photos WHERE is_visible = 1 AND is_featured = 1 ORDER BY position, created_at LIMIT ?")
    .bind(limit)
    .all<PhotoRow>();
  return results.map(toPhoto);
}

export async function getPhoto(db: Database, id: string): Promise<GalleryPhoto | null> {
  const row = await db.prepare("SELECT * FROM gallery_photos WHERE id = ?").bind(id).first<PhotoRow>();
  return row ? toPhoto(row) : null;
}

/** Adds a photo at the end. */
export async function addPhoto(db: Database, input: PhotoInput): Promise<GalleryPhoto> {
  const row = await db
    .prepare(
      `INSERT INTO gallery_photos (id, image_url, alt, caption, link_url, is_featured, is_visible, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM gallery_photos)) RETURNING *`,
    )
    .bind(newId(), input.imageUrl, input.alt, input.caption, input.linkUrl, input.isFeatured ? 1 : 0, input.isVisible ? 1 : 0)
    .first<PhotoRow>();
  return toPhoto(row!);
}

/** Changes a photo. False when it's gone. */
export async function updatePhoto(db: Database, id: string, input: PhotoInput): Promise<boolean> {
  const row = await db
    .prepare("UPDATE gallery_photos SET image_url = ?, alt = ?, caption = ?, link_url = ?, is_featured = ?, is_visible = ? WHERE id = ? RETURNING id")
    .bind(input.imageUrl, input.alt, input.caption, input.linkUrl, input.isFeatured ? 1 : 0, input.isVisible ? 1 : 0, id)
    .first<{ id: string }>();
  return row !== null;
}

/** Swaps a photo with the one before it (-1) or after it (1). Numbers every photo again, so ties left by older versions sort out. */
export async function movePhoto(db: Database, id: string, direction: -1 | 1): Promise<boolean> {
  const { results } = await db.prepare("SELECT id FROM gallery_photos ORDER BY position, created_at").all<{ id: string }>();
  const order = results.map((row) => row.id);
  const at = order.indexOf(id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= order.length) return false;
  [order[at], order[to]] = [order[to]!, order[at]!];
  await db.batch(order.map((photoId, index) => db.prepare("UPDATE gallery_photos SET position = ? WHERE id = ?").bind(index + 1, photoId)));
  return true;
}

/**
 * Takes a photo out of the gallery. The uploaded file stays, as the
 * catalog's do: a product or a page may show the same one.
 */
export async function deletePhoto(db: Database, id: string): Promise<GalleryPhoto | null> {
  const row = await db.prepare("DELETE FROM gallery_photos WHERE id = ? RETURNING *").bind(id).first<PhotoRow>();
  return row ? toPhoto(row) : null;
}

interface PhotoRow {
  id: string;
  image_url: string;
  alt: string;
  caption: string | null;
  link_url: string | null;
  is_featured: number;
  is_visible: number;
  position: number;
}

function toPhoto(row: PhotoRow): GalleryPhoto {
  return {
    id: row.id,
    imageUrl: row.image_url,
    alt: row.alt,
    caption: row.caption,
    linkUrl: row.link_url,
    isFeatured: row.is_featured === 1,
    isVisible: row.is_visible === 1,
    position: Number(row.position),
  };
}
