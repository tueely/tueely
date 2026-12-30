import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { pictureWords, resolveSite, USUAL_PICTURE, type PictureView } from "../../core/index.js";
import { PictureButton } from "./button.js";
import PictureMaker from "./maker.js";

const site = resolveSite({ site: { name: "Demo" }, modules: [] });
const view = (over: Partial<PictureView> = {}, desk: PictureView["desk"] = null): PictureView => ({
  title: "Bread",
  line: "January 8",
  text: "It rises.",
  photos: ["/photos/bread.webp"],
  plays: false,
  by: null,
  name: "Demo",
  logo: null,
  page: "https://www.example.com/blog/bread",
  list: "https://www.example.com/blog",
  home: "https://www.example.com/",
  look: USUAL_PICTURE,
  words: pictureWords(site, desk !== null),
  desk,
  ...over,
});
const DESK = { href: "/admin/picture", setsLook: true, shortens: true };
/** The sheet as it opens, before anything's drawn. */
const sheet = (picture: PictureView) => {
  const html = renderToString(<PictureMaker picture={picture} onClose={() => undefined} />);
  const controls = [...html.matchAll(/<(?:input|textarea|select)\b[^>]*>/g)].map(([tag]) => /name="([^"]+)"/.exec(tag)?.[1] ?? "typed");
  return { html, controls: new Set(controls) };
};

describe("the button", () => {
  it("says what it does for a visitor and for the team, and isn't there without a picture", () => {
    expect(renderToString(<PictureButton picture={view()} />)).toMatch(/<button type="button" aria-haspopup="dialog"[^>]*>.*Save as a picture<\/button>/);
    expect(renderToString(<PictureButton picture={view({}, DESK)} />)).toContain("Make a picture");
    expect(renderToString(<PictureButton picture={view()} label="A poster" />)).toContain("A poster");
    expect(renderToString(<PictureButton picture={null} />)).toBe("");
  });
});

describe("the sheet", () => {
  it("gives visitors the shapes and the owner's look", () => {
    const { html, controls } = sheet(view());
    expect([...controls]).toEqual(["picture-shape"]);
    expect(html).not.toContain("undefined");
    expect(html).toMatch(/aria-labelledby/);
  });

  it("gives the team everything on it to change, and only what each may do", () => {
    const { html, controls } = sheet(view({}, DESK));
    expect([...controls]).toEqual(expect.arrayContaining(["picture-shape", "picture-colours", "picture-words", "picture-photo", "typed"]));
    for (const words of ["This page: www.example.com/blog/bread", "A shorter address for this page", "A code to scan", "Always start like this", "Visitors can save posts as pictures too"]) expect(html).toContain(words);
    expect(html).not.toContain("undefined");
    const less = sheet(view({}, { ...DESK, setsLook: false, shortens: false })).html;
    expect(less).not.toContain("A shorter address for this page");
    expect(less).not.toContain("Always start like this");
    expect(less).not.toContain("Visitors can save posts");
    // There's no shorter one than the home page's.
    expect(sheet(view({ page: "https://www.example.com/", list: null }, DESK)).html).not.toContain("A shorter address for this page");
  });
});
