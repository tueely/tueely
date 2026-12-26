import { describe, expect, it } from "vitest";
import { minorToDecimal } from "../core/index.js";
import { formatPrice } from "./price.js";

describe("formatPrice", () => {
  it("uses the currency's minor unit", () => {
    expect(formatPrice(1250, "CAD", "en-CA")).toBe("$12.50");
    expect(formatPrice(500, "JPY", "en-CA")).toBe("JP¥500"); // yen has no minor unit
  });

  it("drops the cents where they'd be in the way", () => {
    expect(formatPrice(6500, "CAD", "en-CA", { round: true })).toBe("$65");
    expect(formatPrice(6550, "CAD", "en-CA", { round: true })).toBe("$65.50");
    expect(formatPrice(117_249, "CAD", "en-CA", { whole: true })).toBe("$1,172");
  });

  it("shows the same amount search engines are given", () => {
    for (const [minor, currency] of [[1795, "CAD"], [1500, "JPY"], [1234, "KWD"]] as const) {
      expect(formatPrice(minor, currency, "en").replace(/,/g, "")).toContain(minorToDecimal(minor, currency));
    }
  });
});
