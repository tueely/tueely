import { describe, expect, it } from "vitest";
import { parseJson, readAddress, readRows, readText } from "./rows.js";

describe("lists stored as JSON", () => {
  const names = (value: unknown, most = 5) => readRows(value, most, (row, id) => (readText(row.name, 10) ? { id, name: readText(row.name, 10) } : null));

  it("keeps the rows that make sense, up to the most there can be", () => {
    expect(names([{ id: "a", name: " Mondays " }, null, "x", { id: "b" }, { id: "c", name: "A very long name" }])).toEqual([
      { id: "a", name: "Mondays" },
      { id: "c", name: "A very lon" },
    ]);
    expect(names([{ id: "a", name: "1" }, { id: "b" }, { id: "c", name: "2" }, { id: "d", name: "3" }], 2).map((row) => row.id)).toEqual(["a", "c"]);
    expect([names(null), names({ name: "x" }), names(parseJson("[oops"))]).toEqual([[], [], []]);
  });

  it("gives every row an ID of its own", () => {
    const ids = names([{ id: "a", name: "1" }, { id: "a", name: "2" }, { name: "3" }, { id: "No good!", name: "4" }]).map((row) => row.id);
    expect(ids[0]).toBe("a");
    expect(new Set(ids).size).toBe(4);
    expect(ids.every((id) => /^[a-z0-9]+$/.test(id))).toBe(true);
  });

  it("takes only addresses people can be sent to", () => {
    expect(["/about#us", "https://example.com/a?b=1", " /shop "].map(readAddress)).toEqual(["/about#us", "https://example.com/a?b=1", "/shop"]);
    expect(["//example.com", "/\\example.com", "http://example.com", "javascript:alert(1)", "about", "/a b", '/a"onload', 5].every((bad) => readAddress(bad) === "")).toBe(true);
  });
});
