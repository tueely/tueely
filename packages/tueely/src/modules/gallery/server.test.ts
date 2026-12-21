import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { testDatabase } from "../../testing/index.js";
import { addPhoto, deletePhoto, listFeaturedPhotos, listPhotos, movePhoto, updatePhoto, type PhotoInput } from "./server.js";

let db: Database;
beforeEach(() => {
  ({ db } = testDatabase("gallery"));
});

const photo = (alt: string, overrides: Partial<PhotoInput> = {}): PhotoInput => ({ imageUrl: `/media/${alt}.jpg`, alt, caption: null, linkUrl: null, isFeatured: false, isVisible: true, ...overrides });
const alts = async (options?: { includeHidden?: boolean }) => (await listPhotos(db, options)).map((entry) => entry.alt);

describe("gallery photos", () => {
  it("adds photos at the end and lists the visible ones in order", async () => {
    await addPhoto(db, photo("front"));
    await addPhoto(db, photo("kitchen", { isVisible: false }));
    await addPhoto(db, photo("biryani", { isFeatured: true, linkUrl: "/menu" }));
    expect(await alts()).toEqual(["front", "biryani"]);
    expect(await alts({ includeHidden: true })).toEqual(["front", "kitchen", "biryani"]);
    expect((await listFeaturedPhotos(db)).map((entry) => [entry.alt, entry.linkUrl])).toEqual([["biryani", "/menu"]]);
  });

  it("moves a photo up or down, and not past either end", async () => {
    const first = await addPhoto(db, photo("a"));
    await addPhoto(db, photo("b"));
    const last = await addPhoto(db, photo("c"));
    expect(await movePhoto(db, last.id, -1)).toBe(true);
    expect(await alts()).toEqual(["a", "c", "b"]);
    expect(await movePhoto(db, first.id, -1)).toBe(false);
    expect(await movePhoto(db, first.id, 1)).toBe(true);
    expect(await alts()).toEqual(["c", "a", "b"]);
  });

  it("changes and removes a photo", async () => {
    const added = await addPhoto(db, photo("front"));
    expect(await updatePhoto(db, added.id, photo("front", { caption: "Our front door", isVisible: false }))).toBe(true);
    expect(await listPhotos(db)).toEqual([]);
    expect((await deletePhoto(db, added.id))?.caption).toBe("Our front door");
    expect(await deletePhoto(db, added.id)).toBeNull();
    expect(await updatePhoto(db, added.id, photo("front"))).toBe(false);
  });
});
