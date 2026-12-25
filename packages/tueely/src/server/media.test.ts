import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { rows, testContext, testDatabase } from "../testing/index.js";
import type { Database } from "./database.js";
import { deleteUpload, MAX_UPLOAD_D1, readImageField, saveUpload, serveMedia, type MediaBucket } from "./media.js";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];

let db: Database;
let sqlite: DatabaseSync;

beforeEach(() => {
  ({ db, sqlite } = testDatabase());
});

/** A file as a browser uploads it: the name and type are whatever the sender says. */
function file(start: number[] | string, size = 64, name = "photo.png", type = "image/png") {
  const head = typeof start === "string" ? new TextEncoder().encode(start) : Uint8Array.from(start);
  const bytes = new Uint8Array(Math.max(size, head.length));
  bytes.set(head);
  return new File([bytes], name, { type });
}

/** An R2 bucket kept in memory. */
function bucket() {
  const objects = new Map<string, { bytes: Uint8Array<ArrayBuffer>; contentType: string | undefined }>();
  const media: MediaBucket = {
    async put(key, value, options) {
      objects.set(key, { bytes: new Uint8Array(value), contentType: options?.httpMetadata?.contentType });
    },
    async get(key) {
      const object = objects.get(key);
      return object ? { body: new Response(object.bytes).body as ReadableStream, httpMetadata: { contentType: object.contentType } } : null;
    },
    async delete(key) {
      for (const one of [key].flat()) objects.delete(one);
    },
  };
  return { media, objects };
}

const setUp = (env: Record<string, unknown> = {}) => testContext({ site: { name: "Demo" }, modules: [], admin: true }, { db, env }).tueely;

describe("photos kept in D1", () => {
  it("are saved, then served with a long cache and never sniffed", async () => {
    const tueely = setUp();
    const saved = await saveUpload(tueely, file(PNG));
    expect(saved).toEqual({ ok: true, url: expect.stringMatching(/^\/media\/[\w-]{8,40}\.png$/) });
    const id = saved.ok ? saved.url.slice("/media/".length) : "";

    const response = await serveMedia(tueely, id);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "image/png",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    });
    expect([...new Uint8Array(await response.arrayBuffer())].slice(0, 8)).toEqual(PNG);
  });

  it("are taken by their contents, not their name: no SVG, HTML or anything else", async () => {
    const tueely = setUp();
    expect(await saveUpload(tueely, file('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 64, "logo.svg", "image/svg+xml"))).toEqual({ ok: false, problem: "type" });
    expect(await saveUpload(tueely, file("<!doctype html><script>alert(1)</script>", 64, "photo.png", "image/png"))).toEqual({ ok: false, problem: "type" });
    expect(await saveUpload(tueely, file(JPEG, 64, "photo.png", "image/png"))).toEqual({ ok: true, url: expect.stringMatching(/\.jpg$/) });
    expect(rows(sqlite, "SELECT content_type FROM core_media")).toEqual([{ content_type: "image/jpeg" }]);
  });

  it("have their size in their address, which is served like any other", async () => {
    const tueely = setUp();
    const saved = await saveUpload(tueely, file([...PNG, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 6, 64, 0, 0, 4, 43]));
    expect(saved).toEqual({ ok: true, url: expect.stringMatching(/^\/media\/[\w-]{16}-1600x1067\.png$/) });
    expect((await serveMedia(tueely, saved.ok ? saved.url.slice("/media/".length) : "")).status).toBe(200);
  });

  it("are at most 1.5 MB, to fit in a D1 row", async () => {
    expect(await saveUpload(setUp(), file(PNG, MAX_UPLOAD_D1 + 1))).toEqual({ ok: false, problem: "size" });
    expect((await saveUpload(setUp(), file(PNG, MAX_UPLOAD_D1))).ok).toBe(true);
  });
});

describe("photos kept in R2", () => {
  it("go to the MEDIA bucket, up to 8 MB, and are served from it", async () => {
    const { media, objects } = bucket();
    const tueely = setUp({ MEDIA: media });
    const saved = await saveUpload(tueely, file(PNG, 2_000_000));
    expect(saved.ok).toBe(true);
    const id = saved.ok ? saved.url.slice("/media/".length) : "";
    expect([...objects.keys()]).toEqual([`media/${id}`]);
    expect(rows(sqlite, "SELECT id, size, data FROM core_media")).toEqual([{ id, size: 2_000_000, data: null }]);

    const response = await serveMedia(tueely, id);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect((await response.arrayBuffer()).byteLength).toBe(2_000_000);
    expect(await saveUpload(tueely, file(PNG, 8_000_001))).toEqual({ ok: false, problem: "size" });
  });

  it("are deleted from the bucket and the database together", async () => {
    const { media, objects } = bucket();
    const tueely = setUp({ MEDIA: media });
    const saved = await saveUpload(tueely, file(PNG));
    await deleteUpload(tueely, "https://elsewhere.example/photo.png");
    await deleteUpload(tueely, saved.ok ? saved.url : null);
    expect(objects.size).toBe(0);
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_media")).toEqual([{ n: 0 }]);
  });
});

describe("serveMedia", () => {
  it("answers 404 for addresses that aren't an upload's", async () => {
    const tueely = setUp();
    for (const id of ["../core_staff.png", "photo.svg", "short.png", "missing-photo-id.png"]) {
      expect((await serveMedia(tueely, id)).status).toBe(404);
    }
  });
});

describe("readImageField", () => {
  const form = (fields: Record<string, string | File>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  };

  it("keeps, replaces or removes the photo", async () => {
    const tueely = setUp();
    expect(await readImageField(tueely, form({}), "image", "/media/old-photo-1.png")).toEqual({ ok: true, url: "/media/old-photo-1.png" });
    expect(await readImageField(tueely, form({ imageRemove: "on" }), "image", "/media/old-photo-1.png")).toEqual({ ok: true, url: null });
    expect(await readImageField(tueely, form({ imageFile: file(PNG) }), "image", null)).toEqual({ ok: true, url: expect.stringMatching(/^\/media\//) });
    expect(await readImageField(tueely, form({ imageFile: file("GIF89a") }), "image", null)).toEqual({ ok: false, problem: "type" });
  });

  it("takes a typed address on this site or over https, and nothing else", async () => {
    const tueely = setUp();
    for (const url of ["/images/dal.jpg", "https://images.example/dal.jpg"]) {
      expect(await readImageField(tueely, form({ imageUrl: url }), "image", null)).toEqual({ ok: true, url });
    }
    for (const url of ["javascript:alert(1)", "//elsewhere.example/dal.jpg", "/\\elsewhere.example/dal.jpg", "http://images.example/dal.jpg", "data:image/png;base64,AAAA"]) {
      expect(await readImageField(tueely, form({ imageUrl: url }), "image", null)).toEqual({ ok: false, problem: "url" });
    }
  });
});
