import { describe, expect, it } from "vitest";
import { formatPhone, localeRegion, normalizePhone, whatsappHref } from "./phone.js";

describe("phone numbers", () => {
  it("finds the country in the locale", () => {
    expect(localeRegion("en-CA")).toBe("CA");
    expect(localeRegion("sw-KE")).toBe("KE");
    expect(localeRegion("en")).toBe("US");
    expect(localeRegion("not a locale")).toBe("");
  });

  it("stores North American numbers in one form", () => {
    for (const typed of ["(416) 555-0199", "416.555.0199", "1 416 555 0199", "+1 416 555 0199"]) {
      expect(normalizePhone(typed, "CA")).toBe("+14165550199");
    }
    expect(normalizePhone("055 555 0199", "CA")).toBeNull();
    expect(normalizePhone("416 555 019", "CA")).toBeNull();
    expect(normalizePhone("call me", "CA")).toBeNull();
  });

  it("stores Kenyan numbers in one form", () => {
    for (const typed of ["0712 123 456", "+254 712 123456", "254712123456", "712123456"]) {
      expect(normalizePhone(typed, "KE")).toBe(normalizePhone("0712123456", "KE"));
    }
    expect(normalizePhone("0712123456", "KE")).toBe("+254712123456");
    expect(normalizePhone("0812 345 678", "KE")).toBeNull();
  });

  it("keeps other countries' numbers when they could be real", () => {
    expect(normalizePhone("+33 1 23 45 67 89", "CA")).toBe("+33123456789");
    expect(normalizePhone("0033 1 23 45 67 89", "CA")).toBe("+33123456789");
    expect(normalizePhone("030 1234567", "DE")).toBe("0301234567");
    expect(normalizePhone("123", "DE")).toBeNull();
  });

  it("writes numbers for people, and WhatsApp links", () => {
    expect(formatPhone("+14165550199", "CA")).toBe("(416) 555-0199");
    expect(formatPhone("+254712123456", "KE")).toBe("0712 123 456");
    expect(formatPhone("+33123456789", "CA")).toBe("+33123456789");
    expect(whatsappHref("+254712123456")).toBe("https://wa.me/254712123456");
    expect(whatsappHref("0301234567")).toBeNull();
  });
});
