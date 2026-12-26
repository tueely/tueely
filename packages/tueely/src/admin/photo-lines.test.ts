import { describe, expect, it } from "vitest";
import { changePhoto, newPhotoLines, photoLines, placePhoto, removePhoto } from "./photo-lines.js";

const TEXT = 'Before.\n\n![A loaf](/a.jpg "Still warm")\n![](/b.jpg)\n\n![C](/c.jpg)\n\nAfter.';

describe("the photos in a text", () => {
  it("are found, with which are beside the one above and which could be", () => {
    expect(photoLines(TEXT)).toEqual([
      { src: "/a.jpg", alt: "A loaf", caption: "Still warm", line: 2, isBeside: false, canBeBeside: false },
      { src: "/b.jpg", alt: "", caption: "", line: 3, isBeside: true, canBeBeside: true },
      { src: "/c.jpg", alt: "C", caption: "", line: 5, isBeside: false, canBeBeside: true },
    ]);
  });

  it("aren't what's shown as code", () => {
    expect(photoLines("```\n![A](/a.jpg)\n```\n![B](/b.jpg)").map((photo) => photo.src)).toEqual(["/b.jpg"]);
  });

  it("change one line and nothing else, a space at the end too", () => {
    const changed = changePhoto(TEXT, 3, { src: "/b.jpg", alt: "Two ", caption: "" });
    expect(changed).toBe(TEXT.replace("![](/b.jpg)", "![Two ](/b.jpg)"));
    expect(photoLines(changed)[1]!.alt).toBe("Two ");
    // One in a list keeps its place in it.
    expect(changePhoto("- a\n  ![](/b.jpg)", 1, { src: "/b.jpg", alt: "B", caption: "" })).toBe("- a\n  ![B](/b.jpg)");
  });

  it("go without leaving a gap", () => {
    expect(removePhoto(TEXT, 5)).toBe('Before.\n\n![A loaf](/a.jpg "Still warm")\n![](/b.jpg)\n\nAfter.');
    expect(removePhoto(TEXT, 3)).toBe(TEXT.replace("![](/b.jpg)\n", ""));
    expect(removePhoto("![A](/a.jpg)", 0)).toBe("");
  });

  it("move beside the one above, and away from it", () => {
    const beside = placePhoto(TEXT, 5, true);
    expect(photoLines(beside).map((photo) => photo.isBeside)).toEqual([false, true, true]);
    expect(placePhoto(beside, 4, false)).toBe(TEXT);
  });

  it("go in on lines of their own, together when they're chosen together", () => {
    expect(newPhotoLines("", 0, ["/a.jpg"])).toBe("![](/a.jpg)\n\n");
    expect(newPhotoLines("Words", 5, ["/a.jpg", "/b.jpg"])).toBe("\n\n![](/a.jpg)\n![](/b.jpg)\n\n");
    expect(newPhotoLines("Words\n", 6, ["/a.jpg"])).toBe("\n![](/a.jpg)\n\n");
    expect(newPhotoLines("Words\n\n", 7, ["/a.jpg"])).toBe("![](/a.jpg)\n\n");
  });
});
