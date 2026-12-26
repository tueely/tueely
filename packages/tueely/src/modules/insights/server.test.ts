import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import type { Database, TueelyServerContext } from "../../server/index.js";
import { rows, testContext, testDatabase } from "../../testing/index.js";
import { insights } from "./index.js";
import { readInsights, recordVisit, sourceOf } from "./server.js";

const TZ = "America/Toronto";
const NOW = Date.parse("2026-12-22T17:00:00.000Z");
const DAY = 86_400_000;
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148 Safari/604.1";
const COMPUTER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";

let sqlite: DatabaseSync;
let db: Database;
let tueely: TueelyServerContext;
beforeEach(() => {
  ({ db, sqlite } = testDatabase("insights"));
  ({ tueely } = testContext({ site: { name: "Demo Kitchen", timezone: TZ }, modules: [insights()] }, { db }));
});

const visit = (path: string, { now = NOW, ip = "192.0.2.1", agent = PHONE, headers = {}, query = "" }: { now?: number; ip?: string; agent?: string; headers?: Record<string, string>; query?: string } = {}) =>
  recordVisit({ db, site: tueely.site, path, request: new Request(`https://demo.example${path}${query}`, { headers: { "User-Agent": agent, "CF-Connecting-IP": ip, ...headers } }) }, now);

describe("counting visits", () => {
  it("counts every page, and each person once a day", async () => {
    await visit("/", { headers: { Referer: "https://www.google.com/" } });
    await visit("/menu");
    await visit("/menu", { ip: "192.0.2.2", agent: COMPUTER });
    await visit("/", { now: NOW + DAY });
    const today = await readInsights(db, TZ, 7, NOW);
    expect(today).toMatchObject({ visits: 2, views: 3, phones: 1 });
    expect(today.days).toHaveLength(7);
    expect(today.days.at(-1)).toEqual({ day: "2026-12-22", visits: 2, views: 3 });
    expect(today.pages).toEqual([{ path: "/menu", views: 2 }, { path: "/", views: 1 }]);
    expect(today.sources).toEqual([{ name: "", visits: 1 }, { name: "Google", visits: 1 }]);
    expect(await readInsights(db, TZ, 7, NOW + DAY)).toMatchObject({ visits: 3, views: 4 });
  });

  it("compares with the days before", async () => {
    await visit("/", { now: NOW - 8 * DAY });
    await visit("/");
    expect(await readInsights(db, TZ, 7, NOW)).toMatchObject({ visits: 1, before: { visits: 1, views: 1 } });
  });

  it("leaves out robots, staff and pages in a frame", async () => {
    await visit("/", { agent: "Googlebot/2.1" });
    await visit("/", { agent: "" });
    await visit("/", { headers: { Cookie: "__Host-tueely_session=x" } });
    await visit("/", { headers: { "Sec-Fetch-Dest": "iframe" } });
    expect(rows(sqlite, "SELECT * FROM insights_pages")).toEqual([]);
  });

  it("keeps nothing that leads back to a person", async () => {
    await visit("/");
    const [first] = rows<{ visitor: string }>(sqlite, "SELECT visitor FROM insights_today");
    expect(JSON.stringify(first)).not.toContain("192.0.2.1");
    await visit("/", { now: NOW + DAY });
    // The next day: yesterday's key and marks are gone, and the same person has a new mark.
    expect(rows(sqlite, "SELECT day FROM insights_keys")).toEqual([{ day: "2026-12-23" }]);
    const left = rows<{ day: string; visitor: string }>(sqlite, "SELECT day, visitor FROM insights_today");
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ day: "2026-12-23" });
    expect(left[0]!.visitor).not.toBe(first!.visitor);
  });
});

describe("where a visit came from", () => {
  const from = (referer: string, query = "") => sourceOf(new Request(`https://demo.example/${query}`, { headers: referer ? { Referer: referer } : {} }));
  it("names the places people know, and the rest by address", () => {
    expect(from("https://www.google.ca/search")).toBe("Google");
    expect(from("https://l.instagram.com/")).toBe("Instagram");
    expect(from("https://www.localpaper.example/best-pizza")).toBe("localpaper.example");
    expect(from("")).toBe("");
    expect(from("https://demo.example/menu")).toBe("");
    expect(from("not an address")).toBe("");
    // Not Google at all.
    expect(from("https://notgoogle.example/")).toBe("notgoogle.example");
  });
  it("goes by the name in the link when there is one", () => {
    expect(from("https://t.co/x", "?utm_source=December%20flyer")).toBe("December flyer");
    expect(from("", "?utm_source=instagram")).toBe("Instagram");
    expect(from("", "?utm_source=%3Cscript%3E")).toBe("");
  });
});
