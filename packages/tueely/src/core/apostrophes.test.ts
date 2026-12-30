import { describe, expect, it } from "vitest";
import { curlyApostrophes } from "./apostrophes.js";
import { resolveSite } from "./config.js";
import { searchable } from "./slug.js";
import { createTranslator, mergeVocabulary } from "./vocabulary.js";

describe("apostrophes", () => {
  it("are curly in words, wherever they are", () => {
    expect(curlyApostrophes("That page isn't here. It's Nonna's, and y'all'd like it.")).toBe("That page isn’t here. It’s Nonna’s, and y’all’d like it.");
    expect(curlyApostrophes("L'été, les années 90's, {name}'s")).toBe("L’été, les années 90’s, {name}’s");
    expect(curlyApostrophes("your customers' phones, and the owners'.")).toBe("your customers’ phones, and the owners’.");
  });

  it("leave quotes and measures alone", () => {
    expect(curlyApostrophes("He said 'like this' and left.")).toBe("He said 'like this' and left.");
    expect(curlyApostrophes("Mac 'n' cheese, 5' 11\"")).toBe("Mac 'n' cheese, 5' 11\"");
    expect(curlyApostrophes("No apostrophe")).toBe("No apostrophe");
  });

  it("are curly in every word of a site, its own too", () => {
    const t = createTranslator(mergeVocabulary({ "a.title": "What's on", "a.text": "{name}'s table" }, { "a.title": "What's in the oven" }));
    expect(t("a.title")).toBe("What’s in the oven");
    expect(t("a.text", { name: "Jo" })).toBe("Jo’s table");
  });

  it("are curly in what a site says about itself, but not in its name", () => {
    const { site } = resolveSite({ site: { name: "Nonna's", tagline: "Toronto's oldest oven", description: "It's open all day." }, modules: [] });
    expect(site).toMatchObject({ name: "Nonna's", tagline: "Toronto’s oldest oven", description: "It’s open all day." });
    expect("tagline" in resolveSite({ site: { name: "Demo" }, modules: [] }).site).toBe(false);
  });

  it("are the same thing to someone looking for a word", () => {
    expect(searchable("Nonna’s RAGÙ")).toBe(searchable("nonna's ragu"));
  });
});
