import { describe, expect, it } from "vitest";
import { COUNTRIES, countryName, listCountries, placeName, postalLines, readPostalCode, regionsOf, type PostalAddress } from "./places.js";

const address = (over: Partial<PostalAddress>): PostalAddress => ({ line1: "12 Elm Street", line2: "", city: "Guelph", region: "ON", postalCode: "N1H 3R1", country: "CA", ...over });

describe("places", () => {
  it("knows every country once, each with a name", () => {
    expect(new Set(COUNTRIES).size).toBe(COUNTRIES.length);
    expect(COUNTRIES.length).toBeGreaterThan(240);
    expect(COUNTRIES.filter((code) => !/^[A-Z]{2}$/.test(code) || countryName(code, "en") === code)).toEqual([]);
  });

  it("names places in the site's language", () => {
    expect(countryName("DE", "en-CA")).toBe("Germany");
    expect(countryName("DE", "fr-CA")).toBe("Allemagne");
    expect(placeName("CA", "en-CA")).toBe("Canada");
    expect(placeName("CA-ON", "en-CA")).toBe("Ontario");
    // One it doesn't know is better named by its country than not at all.
    expect(placeName("CA-ZZ", "en-CA")).toBe("Canada");
    expect(listCountries("en", ["US", "CA", "GB"]).map((country) => country.name)).toEqual(["Canada", "United Kingdom", "United States"]);
  });

  it("has the provinces and states an address needs", () => {
    expect(regionsOf("CA")).toHaveLength(13);
    expect(regionsOf("US")).toHaveLength(51);
    expect(regionsOf("AU")).toHaveLength(8);
    expect(regionsOf("CA").find((region) => region.code === "NL")?.name).toBe("Newfoundland and Labrador");
    expect(regionsOf("FR")).toEqual([]);
  });

  it("writes an address as it goes on a parcel", () => {
    const from = { locale: "en-CA", home: "CA" };
    expect(postalLines(address({ line2: "Unit 4" }), from)).toEqual(["12 Elm Street", "Unit 4", "Guelph ON N1H 3R1"]);
    expect(postalLines(address({ city: "Buffalo", region: "NY", postalCode: "14201", country: "US" }), from)).toEqual(["12 Elm Street", "Buffalo NY 14201", "United States"]);
    expect(postalLines(address({ city: "Leeds", region: "", postalCode: "LS1 4AP", country: "GB" }), from)).toEqual(["12 Elm Street", "Leeds", "LS1 4AP", "United Kingdom"]);
    expect(postalLines(address({ line1: "Calle Mayor 3", city: "Madrid", region: "", postalCode: "28001", country: "ES" }), from)).toEqual(["Calle Mayor 3", "28001 Madrid", "Spain"]);
  });

  it.each([
    ["n1h3r1", "CA", "N1H 3R1"],
    ["N1H-3R1", "CA", "N1H 3R1"],
    ["D1H 3R1", "CA", null],
    ["", "CA", null],
    ["ls14ap", "GB", "LS1 4AP"],
    ["14201", "US", "14201"],
    ["14201-1234", "US", "14201-1234"],
    ["1420", "US", null],
    ["", "KE", ""],
    ["00100", "KE", "00100"],
  ])("reads the postal code %j in %s as %j", (typed, country, code) => {
    expect(readPostalCode(typed, country)).toBe(code);
  });
});
