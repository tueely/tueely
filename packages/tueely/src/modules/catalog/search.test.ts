import { describe, expect, it } from "vitest";
import { matchesSearch, normalizeForSearch, searchTerms } from "./search.js";

describe("catalog search", () => {
  it("ignores case and accents", () => {
    expect(normalizeForSearch("Crème Brûlée")).toBe("creme brulee");
    expect(matchesSearch(["Crème brûlée"], searchTerms("CREME"))).toBe(true);
  });

  it("finds sizes however they're written", () => {
    for (const typed of ["2.5mm", "2.5 mm", "2.5 sq mm", "2.5mm²"]) {
      expect(matchesSearch(["Twin & Earth cable 2.5 mm²"], searchTerms(typed)), typed).toBe(true);
    }
    expect(normalizeForSearch("Tea... 500 g.")).toBe("tea 500g");
  });

  it("needs every word, in any field", () => {
    expect(matchesSearch(["Paint", "Crown", "Brilliant white, 5 l"], searchTerms("white crown"))).toBe(true);
    expect(matchesSearch(["Paint", "Crown"], searchTerms("white crown"))).toBe(false);
    expect(matchesSearch(["Paint", null, undefined], searchTerms("paint"))).toBe(true);
  });

  it("finds names in any alphabet", () => {
    for (const [name, typed] of [["مقلوبة", "مقلوبة"], ["宫保鸡丁", "鸡丁"], ["Борщ с говядиной", "борщ"], ["ลาบไก่", "ลาบ"], ["Bánh mì đặc biệt", "banh mi"]] as const) {
      expect(matchesSearch([name], searchTerms(typed)), typed).toBe(true);
      expect(matchesSearch(["Soup of the day"], searchTerms(typed)), typed).toBe(false);
    }
    expect(matchesSearch(["Nonna’s ragù"], searchTerms("nonna's ragu"))).toBe(true);
  });
});
