import type { DatabaseSync } from "node:sqlite";
import type { LoaderFunctionArgs } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "../../server/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase } from "../../testing/index.js";
import { newsletter } from "./index.js";
import * as exportFile from "./routes/admin-export.js";
import * as joinPage from "./routes/join-page.js";
import * as leavePage from "./routes/leave-page.js";
import { countSubscribers, eraseSubscriber, getSubscriber, joinList, listSubscribers, setListed } from "./server.js";

const config = { site: { name: "Demo Kitchen", timezone: "America/Toronto", url: "https://demo.example" }, modules: [newsletter()] };
let sqlite: DatabaseSync;
let db: Database;
beforeEach(() => {
  ({ db, sqlite } = testDatabase("newsletter"));
});

const token = () => rows<{ token: string }>(sqlite, "SELECT token FROM newsletter_subscribers")[0]!.token;

describe("the list", () => {
  it("answers the same whether or not someone is on it already", async () => {
    const first = await joinList(db, { email: " Ada@Example.com ", name: "Ada", consent: "Emails about the kitchen." });
    expect(first).toEqual({ ok: true, email: "ada@example.com" });
    expect(await joinList(db, { email: "ada@example.com" })).toEqual(first);
    expect(rows(sqlite, "SELECT email, name FROM newsletter_subscribers")).toEqual([{ email: "ada@example.com", name: "Ada" }]);
    for (const email of ["", "ada", "ada@", "ada @example.com"]) expect(await joinList(db, { email })).toEqual({ ok: false, problem: "email" });
  });

  it("never lets staff put back someone who left, only themselves", async () => {
    await joinList(db, { email: "ada@example.com" });
    await setListed(db, token(), false);
    expect(await joinList(db, { email: "ada@example.com" }, "staff")).toEqual({ ok: false, problem: "left" });
    expect(await getSubscriber(db, token())).toMatchObject({ status: "off", leftAt: expect.any(String) });
    expect(await joinList(db, { email: "ada@example.com" })).toMatchObject({ ok: true });
    expect(await getSubscriber(db, token())).toMatchObject({ status: "on", leftAt: null });
  });

  it("finds, counts and erases", async () => {
    await joinList(db, { email: "ada@example.com", name: "Ada" });
    await joinList(db, { email: "b_a@example.com", name: "Bea" });
    expect((await listSubscribers(db, "on", { search: "_a@" })).map((entry) => entry.name)).toEqual(["Bea"]);
    expect(await listSubscribers(db, "on")).toHaveLength(2);
    // An address can be longer than D1 looks for with LIKE.
    const long = "someone.with.a.long.name@a-department.of-a-university.example.edu";
    await joinList(db, { email: long, name: "Cy" });
    expect((await listSubscribers(db, "on", { search: long })).map((entry) => entry.name)).toEqual(["Cy"]);
    await eraseSubscriber(db, (await listSubscribers(db, "on", { search: "Cy" }))[0]!.id);
    expect(await countSubscribers(db, "2000-01-01")).toEqual({ on: 2, off: 0, recent: 2 });
    expect(await countSubscribers(db, "2100-01-01")).toMatchObject({ recent: 0 });
    const [ada] = await listSubscribers(db, "on", { search: "ada" });
    await eraseSubscriber(db, ada!.id);
    expect(rows(sqlite, "SELECT email FROM newsletter_subscribers")).toEqual([{ email: "b_a@example.com" }]);
    expect(await getSubscriber(db, "")).toBeNull();
  });
});

describe("the page to join on", () => {
  const routes = [{ id: "join", path: "/newsletter", loader: joinPage.loader, action: joinPage.action, Component: joinPage.default }];
  const send = async (email: string) => {
    const page = await renderPage(testContext(config, { db }).context, routes, "https://demo.example/newsletter", { method: "POST", body: new URLSearchParams({ email }), headers: { Origin: "https://demo.example" } });
    return page instanceof Response ? "" : page.html;
  };

  it("says thanks, and where to go from there", async () => {
    const thanks = await send("ada@example.com");
    expect(thanks).toContain("The next one will come to ada@example.com.");
    expect(thanks).toContain('href="/"');
    expect(thanks).not.toContain("<form");
    expect(await send("ada@")).toContain("<form");
  });
});

describe("leaving", () => {
  const routes = [{ id: "leave", path: "/newsletter/leave/:token", loader: leavePage.loader, action: leavePage.action, Component: leavePage.default }];
  const at = (init?: RequestInit) => renderPage(testContext(config, { db }).context, routes, `https://demo.example/newsletter/leave/${token()}`, init);

  it("takes one press, and opening the link alone does nothing", async () => {
    await joinList(db, { email: "ada@example.com" });
    // Mail programs open links to check them.
    expect(await at()).toMatchObject({ status: 200 });
    expect(await getSubscriber(db, token())).toMatchObject({ status: "on" });
    await at({ method: "POST", body: new URLSearchParams({}), headers: { Origin: "https://demo.example" } });
    expect(await getSubscriber(db, token())).toMatchObject({ status: "off" });
    await at({ method: "POST", body: new URLSearchParams({ back: "1" }), headers: { Origin: "https://demo.example" } });
    expect(await getSubscriber(db, token())).toMatchObject({ status: "on" });
  });
});

describe("the file", () => {
  it("has everyone on the list with their own link to leave, for a manager", async () => {
    await joinList(db, { email: "ada@example.com", name: "+Ada" });
    const open = async (role: "manager" | "staff") => {
      const { context, cookie } = await signedIn(config, db, { id: role, name: role, role });
      return exportFile.loader({ context, params: {}, request: new Request("https://demo.example/admin/subscribers/csv", { headers: { Cookie: cookie } }) } as unknown as LoaderFunctionArgs);
    };
    const file = await (await open("manager")).text();
    expect(file).toContain("ada@example.com");
    expect(file).toContain(`https://demo.example/newsletter/leave/${token()}`);
    expect(file).not.toMatch(/(^|,|")\+Ada/m);
    await expect(open("staff")).rejects.toMatchObject({ status: 403 });
  });
});
