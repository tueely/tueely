import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { testDatabase } from "../../testing/index.js";
import { PhotoGrid } from "./ui.js";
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

describe("the grid of photos", () => {
  it("keeps the order they're in, and gives each the room its shape needs", () => {
    const words = { open: "Show larger: {alt}", close: "Close", previous: "Previous", next: "Next", photoOf: "Photo {number} of {count}" };
    const photos = ["/photos/room-1600x1067.webp", "/photos/herbs-800x1000.webp", "/media/old.jpg", "/photos/street-4000x500.webp"].map((imageUrl, index) => ({ id: String(index), imageUrl, alt: `${index}`, caption: null }));
    const html = renderToString(createElement(PhotoGrid, { photos, words }));
    // One whose name doesn't say is taken for three by two, and a very wide one is cut.
    expect([...html.matchAll(/--shape:([\d.]+)/g)].map((match) => Number(Number(match[1]).toFixed(2)))).toEqual([1.5, 0.8, 1.5, 3]);
    expect([...html.matchAll(/Show larger: (\d)/g)].map((match) => match[1])).toEqual(["0", "1", "2", "3"]);
  });
});
