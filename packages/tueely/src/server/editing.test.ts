import { describe, expect, it } from "vitest";
import { testContext, testDatabase } from "../testing/index.js";
import { editing, editingProblem, holdEditing, letGoEditing } from "./editing.js";

const NOW = Date.parse("2027-01-08T15:00:00Z");
const page = editing("website.page", "p1", "2027-01-01T00:00:00.000Z");
const person = (id: string | null, name: string, email: string | null = null) => ({ id, name, email });
const sam = { what: page.what, tab: "tab-sam", staff: person("s1", "Sam Lee") };
const alex = { what: page.what, tab: "tab-alex", staff: person("s2", "Alex Kim") };
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

describe("one person at a time", () => {
  it("holds a page for whoever opened it first, for as long as it's open", async () => {
    const { db } = testDatabase();
    expect(await holdEditing(db, sam, { now: NOW })).toBeNull();
    expect(await holdEditing(db, alex, { now: NOW + 20_000 })).toMatchObject({ name: "Sam Lee" });
    // Sam's page is still open: it says so every 30 seconds.
    expect(await holdEditing(db, sam, { now: NOW + 30_000 })).toBeNull();
    expect(await holdEditing(db, alex, { now: NOW + 120_000 })).toMatchObject({ name: "Sam Lee" });
    // It closed without saying so, such as when a laptop is shut.
    expect(await holdEditing(db, alex, { now: NOW + 200_000 })).toBeNull();
  });

  it("goes to someone else at once when it's closed, or taken over", async () => {
    const { db } = testDatabase();
    await holdEditing(db, sam, { now: NOW });
    await letGoEditing(db, page.what, alex.tab);
    expect(await holdEditing(db, alex, { now: NOW })).toMatchObject({ name: "Sam Lee" });
    expect(await holdEditing(db, alex, { now: NOW, take: true })).toBeNull();
    expect(await holdEditing(db, sam, { now: NOW + 1000 })).toMatchObject({ name: "Alex Kim" });
    await letGoEditing(db, page.what, alex.tab);
    expect(await holdEditing(db, sam, { now: NOW + 2000 })).toBeNull();
  });

  it("isn't kept from a tab by the page that tab was on before", async () => {
    const { db } = testDatabase();
    await holdEditing(db, sam, { now: NOW });
    const again = { ...sam, tab: "tab-sam-reloaded" };
    expect(await holdEditing(db, again, { now: NOW + 100, left: sam.tab })).toBeNull();
    // What the page before said last arrives late, and changes nothing.
    await letGoEditing(db, page.what, sam.tab);
    await holdEditing(db, sam, { now: NOW + 200 });
    expect(await holdEditing(db, again, { now: NOW + 300 })).toBeNull();
    // Someone else's stays theirs.
    expect(await holdEditing(db, alex, { now: NOW + 400, left: "tab-alex-before" })).toMatchObject({ name: "Sam Lee" });
  });

  it("knows someone in another tab from someone else with the same name", async () => {
    const { db } = testDatabase();
    await holdEditing(db, sam, { now: NOW });
    expect(await holdEditing(db, { ...sam, tab: "tab-2" }, { now: NOW })).toMatchObject({ name: "Sam Lee", isYou: true });
    expect(await holdEditing(db, { ...alex, staff: person("s3", "Sam Lee") }, { now: NOW })).toMatchObject({ name: "Sam Lee", isYou: false });
    // An owner from the secrets has no row on the team page.
    await holdEditing(db, { ...sam, staff: person(null, "sam@example.com", "sam@example.com") }, { now: NOW });
    expect(await holdEditing(db, { ...alex, staff: person(null, "sam@example.com", "sam@example.com") }, { now: NOW })).toMatchObject({ isYou: true });
    expect(await holdEditing(db, sam, { now: NOW })).toBeNull();
  });

  it("doesn't let what one of them saves undo the other's", async () => {
    const { db } = testDatabase();
    const { tueely } = testContext({ site: { name: "Demo" }, modules: [], admin: true }, { db });
    await holdEditing(db, sam, { now: NOW });
    const ask = (fields: Record<string, string>, key = page) => editingProblem(tueely, form(fields), key, NOW + 1000);
    expect(await ask({ editingTab: "tab-sam", editingSeen: page.seen })).toBeNull();
    expect(await ask({ editingTab: "tab-alex", editingSeen: page.seen })).toMatch(/^Sam Lee is changing this now/);
    // Nobody has it open, but it was saved since.
    expect(await ask({ editingTab: "tab-sam", editingSeen: page.seen }, editing("website.page", "p1", "2027-01-08T14:59:00.000Z"))).toMatch(/^Someone changed this after you opened it/);
    // A form sent without scripts has neither, and is taken at its word.
    expect(await ask({})).toBeNull();
  });
});
