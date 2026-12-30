import { describe, expect, it } from "vitest";
import { photoSize, photoSizeName } from "./photo-size.js";

describe("a photo's size in its name", () => {
  it("is read from the end of the name, whatever comes after it", () => {
    expect(photoSize("/media/3fA_2-b-1600x1067.webp")).toEqual({ width: 1600, height: 1067 });
    expect(photoSize("https://example.com/files/loaf-880x1100.JPG?v=2#top")).toEqual({ width: 880, height: 1100 });
  });

  it("is nothing when the name doesn't say", () => {
    for (const address of ["/photos/loaf.webp", "/photos/1600x1067.webp", "/photos/loaf-1600x1067-crop.webp", "/photos/loaf-1x1.webp", "/media/a.svg", "", null, undefined]) expect(photoSize(address)).toBeNull();
  });

  it("is written the way it's read, and left out when it can't be right", () => {
    expect(photoSize(`/media/a${photoSizeName({ width: 1200, height: 900 })}.png`)).toEqual({ width: 1200, height: 900 });
    for (const size of [null, { width: 0, height: 0 }, { width: 1, height: 900 }, { width: 900, height: 4_000_000 }]) expect(photoSizeName(size)).toBe("");
  });
});
