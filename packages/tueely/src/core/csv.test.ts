import { describe, expect, it } from "vitest";
import { slugify } from "./slug.js";
import { toCsv } from "./csv.js";

describe("toCsv", () => {
  it("quotes what needs quoting and marks the file as UTF-8 for Excel", () => {
    expect(toCsv([["Code", "Name", "Total"], ["W-1", 'Sam "the man"', 12.5], ["W-2", "a,b", null]])).toBe(
      '\uFEFFCode,Name,Total\r\nW-1,"Sam ""the man""",12.5\r\nW-2,"a,b",\r\n',
    );
  });

  it("stops a spreadsheet running a customer's text as a formula", () => {
    expect(toCsv([["=HYPERLINK(1)", "+1", "-2", "@x", "fine"]])).toBe("\uFEFF'=HYPERLINK(1),'+1,'-2,'@x,fine\r\n");
    expect(toCsv([[-2]])).toBe("\uFEFF-2\r\n");
  });
});

describe("slugify", () => {
  it("turns a name into an address", () => {
    expect(slugify("Crème brûlée & Tea")).toBe("creme-brulee-tea");
    expect(slugify("  2.5 sq mm Cable!! ")).toBe("2-5-sq-mm-cable");
    expect(slugify("!!!")).toBe("");
    expect(slugify("a".repeat(70) + " b", 60)).toBe("a".repeat(60));
  });
});
