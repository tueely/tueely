import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { dateFormat, listFormat, nameFormat, numberFormat } from "./formats.js";

describe("formatters", () => {
  it("say what the language says", () => {
    expect(dateFormat("en-CA", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date("2026-03-04T12:00:00Z"))).toBe("March 4");
    expect(numberFormat("en-CA").format(12_345)).toBe("12,345");
    // With a comma before "and" or not: that's up to the version of the language's own rules.
    expect(listFormat("en-CA").format(["bread", "butter", "salt"])).toMatch(/^bread, butter,? and salt$/);
    expect(nameFormat("fr-CA", { type: "region" }).of("CA")).toBe("Canada");
  });

  it("are made once for each language and way of writing", () => {
    const options = { month: "long", day: "numeric", timeZone: "UTC" } as const;
    expect(dateFormat("en-CA", { ...options })).toBe(dateFormat("en-CA", { ...options }));
    expect(dateFormat("fr-CA", options)).not.toBe(dateFormat("en-CA", options));
    expect(dateFormat("en-CA", { ...options, timeZone: "Asia/Tokyo" })).not.toBe(dateFormat("en-CA", options));
  });

  it("are made nowhere else: one for each row of a list is what makes a page slow", () => {
    const allowed = ["src/core/formats.ts", "src/core/config.ts"];
    const files = (readdirSync(join(PACKAGE_ROOT, "src"), { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file)).map((file) => join("src", file));
    expect(files.filter((file) => !allowed.includes(file) && /new Intl\.(DateTimeFormat|NumberFormat|ListFormat|DisplayNames)\(/.test(readFileSync(join(PACKAGE_ROOT, file), "utf8")))).toEqual([]);
  });
});
