import type { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { rows, testDatabase } from "../testing/index.js";
import type { Database } from "./database.js";
import { freeSlug, moveRow, placeRow, sqlContains } from "./rows.js";

let db: Database;
let sqlite: DatabaseSync;
beforeEach(() => {
  ({ db, sqlite } = testDatabase());
  sqlite.exec("CREATE TABLE things (id TEXT PRIMARY KEY, slug TEXT, name TEXT, list TEXT, position INTEGER NOT NULL DEFAULT 0, is_archived INTEGER NOT NULL DEFAULT 0)");
});
const add = (id: string, more: { slug?: string; list?: string | null; position?: number; archived?: boolean } = {}) =>
  sqlite.prepare("INSERT INTO things (id, slug, name, list, position, is_archived) VALUES (?, ?, ?, ?, ?, ?)").run(id, more.slug ?? id, id, more.list ?? null, more.position ?? 0, more.archived ? 1 : 0);
const order = (where = "1") => rows<{ id: string }>(sqlite, `SELECT id FROM things WHERE ${where} ORDER BY position, name`).map((row) => row.id);

describe("freeSlug", () => {
  it("numbers a name that's taken, and leaves gaps to be filled", async () => {
    add("a", { slug: "pizza-night" });
    add("b", { slug: "pizza-night-3" });
    expect(await freeSlug(db, "things", "Pizza Night!", { otherwise: "thing" })).toBe("pizza-night-2");
    expect(await freeSlug(db, "things", "Pizza Night", { id: "a", otherwise: "thing" })).toBe("pizza-night");
  });

  it("steers clear of the site's own addresses, and copes with a name that has no letters", async () => {
    expect(await freeSlug(db, "things", "Feed", { otherwise: "thing", taken: ["feed"] })).toBe("feed-2");
    expect(await freeSlug(db, "things", "!!!", { otherwise: "thing" })).toBe("thing");
  });

  it("takes a long title, which D1 won't look for with LIKE", async () => {
    const title = "How we make our sourdough bread rise slowly over three days";
    const slug = "how-we-make-our-sourdough-bread-rise-slowly-over-three-days";
    expect(await freeSlug(db, "things", title, { otherwise: "thing" })).toBe(slug);
    add("a", { slug });
    add("b", { slug: `${slug}-2` });
    add("c", { slug: `${slug}s` });
    expect(await freeSlug(db, "things", title, { otherwise: "thing" })).toBe(`${slug}-3`);
  });

  it("takes only a table's name for a table", async () => {
    await expect(freeSlug(db, "things; DROP TABLE things", "a", { otherwise: "b" })).rejects.toThrow("isn't a table or column name");
  });
});

describe("sqlContains", () => {
  const found = async (words: string) => {
    const { results } = await db.prepare(`SELECT id FROM things WHERE ${sqlContains("name")} ORDER BY id`).bind(words).all<{ id: string }>();
    return results.map((row) => row.id);
  };

  it("finds words whatever their case, and signs as they are", async () => {
    for (const name of ["Focaccia, 100% rye", "focaccia_plain", "Tiramisù"]) add(name);
    expect(await found("FOCACCIA")).toEqual(["Focaccia, 100% rye", "focaccia_plain"]);
    expect(await found("0% r")).toEqual(["Focaccia, 100% rye"]);
    expect(await found("a_p")).toEqual(["focaccia_plain"]);
    expect(await found("misù")).toEqual(["Tiramisù"]);
    expect(await found("")).toHaveLength(3);
  });

  it("looks for more than the fifty bytes D1 allows a LIKE", async () => {
    const title = "Почему хлеб на закваске поднимается медленно, три дня подряд";
    add(title);
    add("short");
    expect(await found(title.slice(2))).toEqual([title]);
  });

  it("takes both apostrophes for the same: laptops type one, phones the other", async () => {
    for (const name of ["Nonna's lasagne", "Nonna’s ragù"]) add(name);
    expect(await found("nonna's")).toHaveLength(2);
    expect(await found("nonna’s")).toHaveLength(2);
  });
});

describe("moveRow", () => {
  it("moves one place, and not past either end", async () => {
    for (const id of ["a", "b", "c"]) add(id);
    await moveRow(db, "things", "c", -1, { tie: "name" });
    expect(order()).toEqual(["a", "c", "b"]);
    await moveRow(db, "things", "a", -1, { tie: "name" });
    await moveRow(db, "things", "b", 1, { tie: "name" });
    await moveRow(db, "things", "gone", 1, { tie: "name" });
    expect(order()).toEqual(["a", "c", "b"]);
  });

  it("keeps to its own list, also the one of rows in none", async () => {
    add("a", { list: "x", position: 1 });
    add("b", { list: "y", position: 2 });
    add("c", { list: "x", position: 3 });
    add("d", { position: 4 });
    add("e", { position: 5 });
    await moveRow(db, "things", "c", -1, { tie: "name", within: "list" });
    expect(order("list = 'x'")).toEqual(["c", "a"]);
    await moveRow(db, "things", "e", -1, { tie: "name", within: "list" });
    expect(order("list IS NULL")).toEqual(["e", "d"]);
  });

  it("steps over rows nobody can see", async () => {
    add("a", { position: 1 });
    add("b", { position: 2, archived: true });
    add("c", { position: 3 });
    await moveRow(db, "things", "c", -1, { tie: "name", skip: "is_archived" });
    expect(order("is_archived = 0")).toEqual(["c", "a"]);
  });
});

describe("placeRow", () => {
  it("puts a row where another one is, past those that don't show", async () => {
    for (const [position, id] of ["a", "b", "c", "d", "e"].entries()) add(id, { position });
    // In a list of only a, c and e: e goes up one, then a goes down one.
    await placeRow(db, "things", "e", "c", { tie: "name" });
    expect(order()).toEqual(["a", "b", "e", "c", "d"]);
    await placeRow(db, "things", "a", "e", { tie: "name" });
    expect(order()).toEqual(["b", "e", "a", "c", "d"]);
    await placeRow(db, "things", "a", "gone", { tie: "name" });
    await placeRow(db, "things", "gone", "a", { tie: "name" });
    expect(order()).toEqual(["b", "e", "a", "c", "d"]);
  });
});
