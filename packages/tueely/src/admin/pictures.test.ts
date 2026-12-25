// Who may make pictures, keep what they look like and hand out short
// addresses: the page for it, and what the sheet saves to.
import { describe, expect, it } from "vitest";
import { PICTURE_SHAPES, type PictureView, type SiteConfig, type StaffRole } from "../core/index.js";
import { staffPicture, visitorPicture } from "../server/index.js";
import { rows, signedIn, testContext, testDatabase } from "../testing/index.js";
import { action as save } from "./routes/picture.js";
import * as page from "./routes/pictures.js";

const config: SiteConfig = { site: { name: "Demo", url: "https://www.demo.example", logo: "/logo.svg" }, modules: [], admin: true };
const PAGE = [{ id: "core.pictures", path: "/admin/pictures", loader: page.loader, action: page.action, Component: page.default }];
const POST = { path: "/blog/bread", list: "/blog", title: "Bread", line: " January 8 ", text: "It rises.\n", photos: ["/a.webp", null, undefined, "/a.webp", "/b.webp"] };

async function setUp(role: StaffRole = "owner") {
  const { db, sqlite } = testDatabase();
  const person = await signedIn(config, db, { id: "sam", name: "Sam", role });
  /** What the sheet sends. */
  const send = async (fields: Record<string, string>) => {
    const request = new Request("https://demo.example/admin/picture", { method: "POST", headers: { Cookie: person.cookie, Origin: "https://demo.example" }, body: new URLSearchParams(fields) });
    const answer = await save({ context: person.context, request, params: {} } as unknown as Parameters<typeof save>[0]);
    return { status: answer.status, ...((await answer.json()) as Record<string, unknown>) };
  };
  return { db, sqlite, person, send };
}

describe("a picture of a page", () => {
  it("has the full addresses, each photo once, and what the owner chose for all of them", async () => {
    const { db } = testDatabase();
    const { context, tueely } = testContext(config, { db });
    const request = new Request("https://demo.example/blog/bread");
    const view = await visitorPicture(context, request, POST);
    expect(view).toMatchObject({ title: "Bread", line: "January 8", text: "It rises.", photos: ["/a.webp", "/b.webp"], plays: false, name: "Demo", logo: { src: "/logo.svg", style: "tile", hasName: false }, page: "https://www.demo.example/blog/bread", list: "https://www.demo.example/blog", home: "https://www.demo.example/", desk: null, look: { shape: "portrait" } });
    await tueely.settings.set("core.picture", { shape: "story", visitors: true });
    expect((await visitorPicture(testContext(config, { db }).context, request, POST))!.look.shape).toBe("story");
    // Kept to the team.
    await tueely.settings.set("core.picture", { visitors: false });
    expect(await visitorPicture(testContext(config, { db }).context, request, POST)).toBeNull();
  });
});

describe("the sheet, for someone on the team", () => {
  it("keeps what pictures look like for whoever sets how the site looks", async () => {
    const { send, sqlite } = await setUp();
    expect(await send({ intent: "look", look: JSON.stringify({ shape: "square", colours: "paper", code: true, more: "x" }) })).toEqual({ status: 200, ok: true });
    expect(JSON.parse(rows<{ value: string }>(sqlite, "SELECT value FROM core_settings WHERE key = 'core.picture'")[0]!.value)).toEqual({ shape: "square", colours: "paper", words: "all", address: "page", own: "", code: true, visitors: true });
    // Something else in its place changes nothing but to the usual.
    expect(await send({ intent: "look", look: "{not json" })).toMatchObject({ ok: true });
    expect(rows(sqlite, "SELECT summary FROM core_activity WHERE actor = 'Sam'").length).toBeGreaterThan(0);
  });

  it("makes a short address, printed the way it's typed", async () => {
    const { send, db } = await setUp();
    expect(await send({ intent: "short", name: "Bread", target: "https://www.demo.example/blog/bread", title: "Bread" })).toEqual({ status: 200, ok: true, address: "www.demo.example/bread" });
    expect(rows((await setUp()).sqlite, "SELECT * FROM core_short_addresses")).toEqual([]);
    expect((await db.prepare("SELECT target FROM core_short_addresses").first<{ target: string }>())!.target).toBe("/blog/bread");
    expect(await send({ intent: "short", name: "bread", target: "/", title: "" })).toMatchObject({ status: 400, ok: false, message: expect.stringContaining("www.demo.example/bread") });
  });

  it("is only for whoever may do that", async () => {
    const editor = await setUp("editor");
    expect(await editor.send({ intent: "short", name: "bread", target: "/blog/bread", title: "" })).toMatchObject({ status: 200, ok: true });
    expect(await editor.send({ intent: "look", look: "{}" })).toMatchObject({ status: 403, ok: false });
    const cook = await setUp("staff");
    expect(await cook.send({ intent: "short", name: "bread", target: "/blog/bread", title: "" })).toMatchObject({ status: 403, ok: false });
    expect(rows(cook.sqlite, "SELECT * FROM core_short_addresses")).toEqual([]);
    const staff = { name: "Cem", permissions: new Set<string>() } as unknown as Parameters<typeof staffPicture>[2];
    expect((await staffPicture(cook.person.context, new Request("https://demo.example/admin"), staff, POST)).desk).toEqual({ href: "/admin/picture", setsLook: false, shortens: false });
  });
});

describe("the page of the admin", () => {
  it("lists short addresses with what they lead to and how often they were used, and takes them away", async () => {
    const { person, db } = await setUp();
    const add = await person.send(PAGE, "/admin/pictures", { intent: "add", name: "Order", page: "elsewhere", link: "https://orders.example/demo" });
    expect(add).toMatchObject({ actionData: { ok: true, message: expect.stringContaining("www.demo.example/order") } });
    await db.prepare("UPDATE core_short_addresses SET visits = 1200").bind().run();
    const opened = await person.open(PAGE, "/admin/pictures");
    if (opened instanceof Response) throw new Error("The page didn't open");
    expect(opened.html).toContain("www.demo.example/order");
    expect(opened.html).toContain("orders.example/demo");
    expect(opened.html).toContain("1,200");
    const { blank } = opened.data["core.pictures"] as { blank: PictureView };
    expect(blank.desk).toEqual({ href: "/admin/picture", setsLook: true, shortens: true });
    expect(PICTURE_SHAPES.every((shape) => blank.words[`shape.${shape}`])).toBe(true);
    expect(await person.send(PAGE, "/admin/pictures", { intent: "add", name: "x", page: "elsewhere", link: "orders" })).toMatchObject({ actionData: { ok: false, field: "link" } });
    await person.send(PAGE, "/admin/pictures", { intent: "remove", name: "order" });
    expect(await db.prepare("SELECT COUNT(*) AS count FROM core_short_addresses").first()).toEqual({ count: 0 });
  });

  it("opens for editors and managers, and not for the rest of the team", async () => {
    for (const [role, status] of [["editor", 200], ["manager", 200], ["staff", 403]] as const) expect(await (await setUp(role)).person.open(PAGE, "/admin/pictures"), role).toMatchObject({ status });
  });
});
