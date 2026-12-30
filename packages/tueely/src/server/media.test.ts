import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { rows, testBucket, testContext, testDatabase } from "../testing/index.js";
import type { Database } from "./database.js";
import { saveFile, startUpload } from "./files.js";
import { deleteUpload, MAX_ON_OPEN_SITE, MAX_UPLOAD_D1, readImageField, saveUpload, serveMedia } from "./media.js";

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
    const { media, objects } = testBucket();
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
    const { media, objects } = testBucket();
    const tueely = setUp({ MEDIA: media });
    const saved = await saveUpload(tueely, file(PNG));
    await deleteUpload(tueely, "https://elsewhere.example/photo.png");
    await deleteUpload(tueely, saved.ok ? saved.url : null);
    expect(objects.size).toBe(0);
    expect(rows(sqlite, "SELECT COUNT(*) AS n FROM core_media")).toEqual([{ n: 0 }]);
  });
});

describe("a test site that anyone can sign in to", () => {
  const fill = (bytes: number, at = "2026-05-01T00:00:00.000Z") => sqlite.prepare("INSERT INTO core_files (id, name, content_type, size, is_kept, created_at) VALUES (?, 'talk.mp3', 'audio/mpeg', ?, 1, ?)").run(`f-${at}`, bytes, at);
  const answers = async (env: Record<string, unknown>, size: number) => {
    const tueely = setUp({ MEDIA: testBucket().media, ...env });
    return [await saveUpload(tueely, file(PNG)), await startUpload(tueely, { name: "talk.mp3", size }), await saveFile(tueely, file("%PDF-1.7", 64, "flyer.pdf"), { kinds: ["document"] })].map((result) => (result.ok ? "ok" : result.problem));
  };

  it("takes only so much, all together", async () => {
    fill(MAX_ON_OPEN_SITE - 2000);
    expect(await answers({ SITE_ENV: "dev" }, 1000)).toEqual(["ok", "ok", "ok"]);
    expect(await answers({ SITE_ENV: "dev" }, 5000)).toEqual(["ok", "full", "ok"]);
    fill(5000, "2026-05-02T00:00:00.000Z");
    expect(await answers({ SITE_ENV: "dev" }, 1000)).toEqual(["full", "full", "full"]);
    // One that was refused leaves nothing behind.
    expect(rows(sqlite, "SELECT size FROM core_files WHERE upload IS NOT NULL AND size = 5000")).toEqual([]);
    // A real site belongs to people the owner knows.
    expect(await answers({ SITE_ENV: "prod" }, 5000)).toEqual(["ok", "ok", "ok"]);
  });

  it("has room again once the real site has brought it up to date", async () => {
    fill(MAX_ON_OPEN_SITE + 5000);
    expect(await answers({ SITE_ENV: "dev" }, 1000)).toEqual(["full", "full", "full"]);
    sqlite.prepare("INSERT INTO core_settings (key, value) VALUES ('core.copied', ?)").run(JSON.stringify({ toTest: { at: "2026-05-03T00:00:00.000Z", by: "" } }));
    expect(await answers({ SITE_ENV: "dev" }, 1000)).toEqual(["ok", "ok", "ok"]);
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
