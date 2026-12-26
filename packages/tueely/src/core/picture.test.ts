import { describe, expect, it } from "vitest";
import { resolveSite } from "./config.js";
import { pictureWords, printedAddress, readPictureLook, USUAL_PICTURE } from "./picture.js";

describe("what pictures usually look like", () => {
  it("is what the owner kept, with the usual for whatever's missing or wrong", () => {
    expect(readPictureLook({})).toEqual(USUAL_PICTURE);
    for (const nonsense of [null, undefined, "story", 7, []]) expect(readPictureLook(nonsense)).toEqual(USUAL_PICTURE);
    const kept = { shape: "story", colours: "dark", words: "first", address: "own", own: "www.example.com", code: true, visitors: false };
    expect(readPictureLook(kept)).toEqual(kept);
    expect(readPictureLook({ ...kept, shape: "round", colours: 3, words: "some", address: "", own: 9, code: "yes", visitors: 0 })).toEqual({ ...USUAL_PICTURE, visitors: true });
    expect(readPictureLook({ own: `  ${"a".repeat(300)}` }).own).toHaveLength(120);
  });
});

describe("an address on a picture", () => {
  it("is written the way people write one down", () => {
    expect(printedAddress("https://www.example.com/")).toBe("www.example.com");
    expect(printedAddress("https://example.com/journal/overnight-ragu")).toBe("example.com/journal/overnight-ragu");
    expect(printedAddress("https://example.com/%D8%AE%D8%A8%D8%B2")).toBe("example.com/خبز");
    // Not one that can be read, so as it is.
    expect(printedAddress("https://example.com/%E0%A4%A")).toBe("example.com/%E0%A4%A");
  });
});

describe("the words of the sheet", () => {
  const site = resolveSite({ site: { name: "Demo" }, modules: [], vocabulary: { "core.picture.button": "Save this" } });

  it("are the site's own, and only the ones that are shown", () => {
    const [visitors, team] = [pictureWords(site, false), pictureWords(site, true)];
    expect(visitors.button).toBe("Save this");
    expect(visitors.close).toBeTruthy();
    expect(visitors["shape.story"]).toBeTruthy();
    expect(Object.keys(visitors).filter((key) => /^(short|usual|colours|address|visitors)/.test(key))).toEqual([]);
    expect(Object.keys(team)).toEqual(expect.arrayContaining([...Object.keys(visitors), "short", "usual", "colours.brand", "address.own", "visitors"]));
    // Every one of them is a word, and not the key of one that's missing.
    for (const word of Object.values(team)) expect(word).not.toMatch(/^core\./);
  });
});
