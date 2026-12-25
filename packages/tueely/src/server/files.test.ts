import { describe, expect, it } from "vitest";
import * as staffFile from "../admin/routes/file.js";
import * as uploadRoute from "../admin/routes/upload-file.js";
import { rows, signedIn, testContext, testDatabase } from "../testing/index.js";
import { deleteFile, deleteFiles, fileAddress, fileType, finishUpload, putPart, readFileField, readRange, saveFile, serveFile, startUpload, UPLOAD_PART } from "./files.js";
import type { MediaBucket } from "./media.js";

const text = (value: string) => new TextEncoder().encode(value);
const mp3 = (size: number) => {
  const bytes = new Uint8Array(size).map((_, index) => index % 251);
  bytes.set(text("ID3"));
  return bytes;
};
const config = { site: { name: "Demo" }, modules: [], admin: true } as const;

/** An R2 bucket kept in memory, with uploads in parts. */
function bucket() {
  const objects = new Map<string, Uint8Array>();
  const uploads = new Map<string, Map<number, Uint8Array>>();
  const media: MediaBucket = {
    async put(key, value) {
      objects.set(key, new Uint8Array(value));
    },
    async get(key, options) {
      const bytes = objects.get(key);
      const { offset, length } = options?.range ?? { offset: 0, length: bytes?.length ?? 0 };
      return bytes ? { body: new Response(bytes.slice(offset, offset + length)).body as ReadableStream } : null;
    },
    async delete(key) {
      for (const one of [key].flat()) objects.delete(one);
    },
    async createMultipartUpload() {
      const uploadId = `upload-${uploads.size + 1}`;
      uploads.set(uploadId, new Map());
      return { uploadId };
    },
    resumeMultipartUpload(key, uploadId) {
      const parts = uploads.get(uploadId)!;
      return {
        async uploadPart(partNumber, value) {
          parts.set(partNumber, new Uint8Array(value));
          return { partNumber, etag: `etag-${partNumber}` };
        },
        async complete(list) {
          objects.set(key, Uint8Array.from(list.flatMap((part) => [...parts.get(part.partNumber)!])));
        },
        async abort() {
          uploads.delete(uploadId);
        },
      };
    },
  };
  return { media, objects, uploads };
}

function setUp(env: Record<string, unknown> = {}) {
  const { db, sqlite } = testDatabase();
  return { db, sqlite, tueely: testContext(config, { db, env }).tueely };
}
const ask = (address: string, range?: string) => new Request(`https://demo.example${address}`, range ? { headers: { Range: range } } : {});

describe("a file's kind", () => {
  it("is what's in it, not what it's called", () => {
    expect(fileType("lesson.mp3", mp3(64))).toMatchObject({ contentType: "audio/mpeg", kind: "sound" });
    expect(fileType("letter.pdf", text("%PDF-1.7 …"))).toMatchObject({ extension: "pdf", kind: "document" });
    expect(fileType("letter.docx", text("PK\u0003\u0004…"))).toMatchObject({ extension: "docx" });
    expect(fileType("letter.pdf", text("<html><script>"))).toBeNull();
    expect(fileType("voice.m4a", text("\0\0\0\u0020ftypM4A "))).toMatchObject({ contentType: "audio/mp4" });
    expect(fileType("video.mov", text("\0\0\0\u0014ftypqt  "))).toBeNull();
  });

  it("isn't taken for a Word file when it's another kind of zip", () => {
    const zip = text("PK\u0003\u0004…");
    expect(fileType("Letter.ODT", zip)).toMatchObject({ extension: "odt" });
    for (const name of ["letter.pages", "photos.zip", "sums.xlsx", "letter"]) expect(fileType(name, zip)).toBeNull();
    // A name that's plainly wrong doesn't matter when there's only one thing it can be.
    expect(fileType("letter.docx", text("%PDF-1.7 …"))).toMatchObject({ extension: "pdf" });
  });
});

describe("the part of a file a player asks for", () => {
  it("is worked out as browsers write it", () => {
    expect(readRange("bytes=0-", 1000)).toEqual({ offset: 0, length: 1000 });
    expect(readRange("bytes=200-299", 1000)).toEqual({ offset: 200, length: 100 });
    expect(readRange("bytes=900-5000", 1000)).toEqual({ offset: 900, length: 100 });
    expect(readRange("bytes=-100", 1000)).toEqual({ offset: 900, length: 100 });
    expect(readRange("bytes=1000-", 1000)).toBe("none");
    for (const whole of [null, "", "bytes=-", "bytes=0-1,5-6", "rows=1-2"]) expect(readRange(whole, 1000)).toBeNull();
  });
});

describe("uploading in parts", () => {
  it("puts a big recording together, and plays it from the middle", async () => {
    const { media, objects } = bucket();
    const { db, tueely } = setUp({ MEDIA: media });
    const bytes = mp3(UPLOAD_PART + 1234);
    const started = await startUpload(tueely, { name: "C:\\Classes\\Week one (1).mp3", size: bytes.length });
    if (!started.ok) throw new Error(started.problem);
    const part = (number: number) => bytes.slice((number - 1) * UPLOAD_PART, number * UPLOAD_PART).buffer as ArrayBuffer;
    const etags: string[] = [];
    for (const number of [1, 2]) {
      const sent = await putPart(tueely, started.id, number, part(number), ["sound"]);
      if (!sent.ok) throw new Error(sent.problem);
      etags.push(sent.etag);
    }
    // Nobody can open it before it's finished.
    expect((await serveFile(tueely, ask("/x"), started.id)).status).toBe(404);
    const done = await finishUpload(tueely, started.id, etags);
    if (!done.ok) throw new Error(done.problem);
    expect(done.file).toMatchObject({ name: "Week-one-1.mp3", contentType: "audio/mpeg", size: bytes.length });
    expect(objects.get(`files/${started.id}`)).toEqual(bytes);
    const address = fileAddress(done.file);
    const middle = await serveFile(tueely, ask(address, "bytes=5000-5009"), done.file.id);
    expect(middle.status).toBe(206);
    expect(middle.headers.get("Content-Range")).toBe(`bytes 5000-5009/${bytes.length}`);
    expect(new Uint8Array(await middle.arrayBuffer())).toEqual(bytes.slice(5000, 5010));
    // A form that uses it keeps it; one that names something odd is refused.
    const form = new FormData();
    form.set("fileUrl", address);
    expect(await readFileField(tueely, form, "file")).toEqual({ ok: true, url: address });
    expect(await db.prepare("SELECT is_kept FROM core_files").first()).toEqual({ is_kept: 1 });
    form.set("fileUrl", "javascript:alert(1)");
    expect(await readFileField(tueely, form, "file")).toEqual({ ok: false, problem: "address" });
    await deleteFile(tueely, address);
    expect(objects.size).toBe(0);
  });

  it("stops at the first part of something it doesn't take", async () => {
    const { media } = bucket();
    const { sqlite, tueely } = setUp({ MEDIA: media });
    const page = text("<!doctype html>");
    const started = await startUpload(tueely, { name: "lesson.mp3", size: page.length });
    if (!started.ok) throw new Error(started.problem);
    expect(await putPart(tueely, started.id, 1, page.buffer as ArrayBuffer, ["sound"])).toEqual({ ok: false, problem: "type" });
    expect(rows(sqlite, "SELECT id FROM core_files")).toEqual([]);
  });

  it("keeps small files on a site without a bucket, and says so for a big one", async () => {
    const { tueely } = setUp();
    expect(await startUpload(tueely, { name: "long.mp3", size: 40_000_000 })).toEqual({ ok: false, problem: "room" });
    const flyer = text("%PDF-1.7 a small flyer");
    const started = await startUpload(tueely, { name: "flyer.pdf", size: flyer.length });
    if (!started.ok) throw new Error(started.problem);
    await putPart(tueely, started.id, 1, flyer.buffer as ArrayBuffer, ["document"]);
    const done = await finishUpload(tueely, started.id, [""]);
    if (!done.ok) throw new Error(done.problem);
    const response = await serveFile(tueely, ask(`${fileAddress(done.file)}?download`), done.file.id);
    expect(response.headers.get("Content-Disposition")).toContain('filename="flyer.pdf"');
    expect(await response.text()).toBe("%PDF-1.7 a small flyer");
  });

  it("sweeps away what was uploaded and never used", async () => {
    const { sqlite, tueely } = setUp();
    sqlite.prepare("INSERT INTO core_files (id, name, content_type, size, is_kept, created_at) VALUES ('old-unused', 'a', '', 1, 0, '2020-01-01'), ('old-used00', 'b', '', 1, 1, '2020-01-01')").run();
    await startUpload(tueely, { name: "flyer.pdf", size: 10 });
    expect(rows<{ id: string }>(sqlite, "SELECT id FROM core_files WHERE created_at < '2021'").map((row) => row.id)).toEqual(["old-used00"]);
  });
});

describe("deleting files", () => {
  it("takes as many as there are, in a few calls, and leaves the rest", async () => {
    const { media, objects } = bucket();
    const calls: string[] = [];
    const { db, sqlite, tueely } = setUp({ MEDIA: { ...media, delete: (keys: string | string[]) => (calls.push(`${[keys].flat().length} files`), media.delete(keys)) } });
    const add = sqlite.prepare("INSERT INTO core_files (id, name, content_type, size, is_kept) VALUES (?, 'a.pdf', 'application/pdf', 1, 1)");
    const ids = Array.from({ length: 130 }, (_, index) => `file-${String(index).padStart(4, "0")}`);
    for (const id of [...ids, "another-one"]) {
      add.run(id);
      objects.set(`files/${id}`, new Uint8Array(1));
    }
    await deleteFiles(tueely, [...ids, ids[0]!, `/media/${ids[1]}/a.pdf`, "https://elsewhere.example/a.pdf", "not-there-00", null]);
    expect(rows<{ id: string }>(sqlite, "SELECT id FROM core_files")).toEqual([{ id: "another-one" }]);
    expect([...objects.keys()]).toEqual(["files/another-one"]);
    expect(calls).toEqual(["100 files", "30 files"]);
    // An upload that was still coming in is called off.
    const started = await startUpload(tueely, { name: "long.mp3", size: UPLOAD_PART * 2 });
    if (!started.ok) throw new Error(started.problem);
    await putPart(tueely, started.id, 1, mp3(UPLOAD_PART).buffer as ArrayBuffer, ["sound"]);
    await deleteFile(tueely, started.id);
    expect(await db.prepare("SELECT COUNT(*) AS count FROM core_files").first()).toEqual({ count: 1 });
  });

  it("can start again when the bucket didn't answer", async () => {
    const { media, objects } = bucket();
    let isDown = true;
    const { sqlite, tueely } = setUp({ MEDIA: { ...media, delete: (keys: string | string[]) => (isDown ? Promise.reject(new Error("down")) : media.delete(keys)) } });
    const saved = await saveFile(tueely, new File([text("%PDF-1.7")], `${"𝒜".repeat(120)}.pdf`), { kinds: ["document"] });
    if (!saved.ok) throw new Error(saved.problem);
    // A long name is cut between letters, so its address can be written.
    expect(fileAddress(saved.file)).toMatch(/^\/media\/[\w-]+\/(%F0%9D%92%9C){100}\.pdf$/);
    await expect(deleteFile(tueely, saved.file.id)).rejects.toThrow("down");
    expect(rows(sqlite, "SELECT id FROM core_files")).toHaveLength(1);
    isDown = false;
    await deleteFile(tueely, saved.file.id);
    expect(rows(sqlite, "SELECT id FROM core_files")).toEqual([]);
    expect(objects.size).toBe(0);
  });
});

describe("a file only staff may open", () => {
  it("is for those with the permission, to save and not to show", async () => {
    const { db, tueely } = setUp();
    const saved = await saveFile(tueely, new File([text("%PDF-1.7 résumé")], "Résumé – Sam.pdf"), { permission: "core.team", kinds: ["document"] });
    if (!saved.ok) throw new Error(saved.problem);
    // Not at the address files for everyone have.
    expect((await serveFile(tueely, ask("/x"), saved.file.id)).status).toBe(404);
    const get = async (role: "owner" | "manager") => {
      const { context, cookie } = await signedIn(config, db, { id: role, name: role, role });
      return staffFile.loader({ context, request: new Request("https://demo.example/admin/files/x", { headers: { Cookie: cookie } }), params: { file: saved.file.id } } as never);
    };
    expect((await get("manager")).status).toBe(403);
    const response = await get("owner");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; .*filename\*=UTF-8''R%C3%A9sum%C3%A9-/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("can't be uploaded by someone who isn't signed in", async () => {
    const { context } = testContext(config);
    const request = new Request("https://demo.example/admin/upload/file", { method: "POST", headers: { Origin: "https://demo.example" }, body: new URLSearchParams({ intent: "start", name: "a.pdf", size: "10" }) });
    await expect(uploadRoute.action({ context, request, params: {} } as never)).rejects.toMatchObject({ status: 302 });
  });
});
