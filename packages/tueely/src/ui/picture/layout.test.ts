import { describe, expect, it } from "vitest";
import { curlyApostrophes, PICTURE_SHAPES, scanCode, type PictureShape, type PictureWords } from "../../core/index.js";
import { layPictures, type Picture, type PictureContent, type PictureFoot } from "./layout.js";
import type { Measure, Part } from "./words.js";

/** Letters half as wide as they're tall, with a little of their own space at each end. */
const measure: Measure = (text, _face, size) => ({ width: [...text].length * size * 0.5, over: size * 0.7, under: /[gjpqy,]/.test(text) ? size * 0.2 : 0, before: size * 0.04, after: size * 0.04 });
const photo = (name: string, shape = 1.5) => ({ src: `/photos/${name}.webp`, shape });
const FOOT: PictureFoot = { name: "Sunday Oven", logo: { src: "/logo.svg", shape: 1, style: "tile", hasName: false }, address: "www.example.com/journal/overnight-ragu", code: null, scan: "" };

const PARAGRAPH = "Everything goes in the pot at ten in the evening, the oven falls through the night as the bricks cool, and by six it has done what no stove would have.";
const LONG = [
  PARAGRAPH,
  "## What goes in",
  "- Two kilos of beef shin, in pieces as big as a fist\n- One tin of tomatoes\n- **Half a bottle of stock**, warm",
  "> Leave the lid alone. It knows what it's doing.",
  "| Hours | Heat |\n| --- | --- |\n| Two | High |\n| Ten | Falling |",
  ...Array.from({ length: 6 }, () => PARAGRAPH),
  "1. Take it out\n2. Let it stand",
  "See [the menu](/menu) for the days it's on.",
].join("\n\n");

const content = (over: Partial<PictureContent> = {}): PictureContent => ({ title: "The ragù that cooks while we sleep", line: "January 8, 2027", text: LONG, photos: [], plays: false, ...over });
const lay = (what: PictureContent, shape: PictureShape, words: PictureWords = "all", foot = FOOT) => layPictures(what, foot, { shape, words, display: (text) => text.toUpperCase(), shapeOf: () => null }, measure);

type Text = Extract<Part, { type: "text" }>;
const texts = (picture: Picture) => picture.parts.filter((part): part is Text => part.type === "text");
/** Everything written on them but the foot. Names and headings are in capitals. */
const said = (pictures: readonly Picture[]) =>
  pictures
    .flatMap(texts)
    .filter(({ colour }) => colour !== "onFoot")
    .map(({ text }) => text)
    .join(" ")
    .replace(/\s+/g, " ");
const footTop = ({ parts }: Picture) => parts.find((part) => part.type === "box" && part.colour === "foot") as Extract<Part, { type: "box" }>;
/** From the edge of its first letter to the edge of the last one. */
const boxOf = ({ text, face, size, x, y }: Text) => {
  const { width, over, under, before, after } = measure(text, face, size);
  return { left: x + before, right: x + width - after, top: y - over, bottom: y + under, text };
};
/** What's wrong with a picture: words off its edge, under its foot or over each other. */
function problems(picture: Picture): string[] {
  const foot = footTop(picture);
  const boxes = texts(picture).map((text) => ({ ...boxOf(text), inFoot: text.colour === "onFoot" }));
  const found = [`${foot.x},${foot.width},${Math.round(foot.y + foot.height)}` === `0,${picture.width},${picture.height}` ? "" : "The foot isn't at the foot"];
  for (const [index, box] of boxes.entries()) {
    if (box.left < 71 || box.right > picture.width - 71) found.push(`Off the edge: ${box.text}`);
    if (box.top < 0 || (box.inFoot ? box.top < foot.y || box.bottom > picture.height : box.bottom > foot.y)) found.push(`Outside its place: ${box.text}`);
    for (const other of boxes.slice(index + 1)) if (box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 1 && other.top < box.bottom - 1) found.push(`On each other: ${box.text} / ${other.text}`);
  }
  return found.filter(Boolean);
}

const CONTENTS: Readonly<Record<string, PictureContent>> = {
  "a long text": content(),
  "a long text and a photo": content({ photos: [photo("pot")] }),
  "a long text and several photos": content({ photos: [photo("pot"), photo("tall", 0.6), photo("table", 1)], plays: true }),
  "a short text": content({ text: PARAGRAPH }),
  "a short text and a photo": content({ text: PARAGRAPH, photos: [photo("pot")] }),
  "a name": content({ text: "", line: "" }),
  "a long name": content({ title: "Everything we've learned about keeping a loaf of bread fresh for longer than a week without a freezer", text: PARAGRAPH }),
  "one long word": content({ title: "Donaudampfschifffahrtsgesellschaft", text: `https://example.com/${"a-long-address-".repeat(12)}` }),
  "a note": content({ title: "", line: "", text: "Forty out, and the rye is back." }),
  "a long note": content({ title: "", line: "", text: LONG }),
  "a photo": content({ title: "", line: "", text: "", photos: [photo("pot")] }),
  "something to play": content({ text: PARAGRAPH, plays: true }),
  "a saying": content({ title: "", line: "", text: "Bread is for sharing.", by: "Nadia" }),
  "a saying, and who's heard": content({ title: "", line: "Nadia, who had it from her grandmother and she from the baker on the corner, said:", text: PARAGRAPH, by: "The Baker's Notes, volume two, page 114" }),
  "a long saying": content({ title: "", line: "Nadia said:", text: LONG, by: "The Baker's Notes" }),
  "a saying on a photo": content({ title: "", line: "", text: PARAGRAPH, by: "The Baker's Notes", photos: [photo("pot")] }),
  "a saying that's a picture": content({ title: "", line: "", text: "", by: "", photos: [photo("words", 1)] }),
};
const FEET: readonly PictureFoot[] = [FOOT, { ...FOOT, code: scanCode("https://www.example.com/journal/overnight-ragu"), scan: "Point your phone's camera at it" }, { ...FOOT, name: "The Neighbourhood Bakery and Sunday Kitchen", logo: null }, { ...FOOT, address: "" }];

describe("where everything goes", () => {
  it.each(PICTURE_SHAPES)("keeps words on the picture, over its foot and apart from each other: %s", (shape) => {
    for (const [name, what] of Object.entries(CONTENTS))
      for (const words of ["all", "first", "title"] as const)
        for (const foot of FEET)
          for (const [index, picture] of lay(what, shape, words, foot).entries()) expect({ name, words, foot: foot.name, index, problems: problems(picture) }).toEqual({ name, words, foot: foot.name, index, problems: [] });
  });

  it.each(PICTURE_SHAPES)("leaves nothing out when all of it is wanted: %s", (shape) => {
    for (const name of ["a long text", "a long text and a photo", "a short text and a photo", "a long note"]) {
      const words = said(lay(CONTENTS[name]!, shape));
      const missing = curlyApostrophes(LONG.slice(0, name.startsWith("a short") ? PARAGRAPH.length : undefined))
        .replace(/\]\([^)]*\)/g, "")
        .split(/[\s|>#*[\]-]+/)
        .filter((word) => /\p{L}/u.test(word) && !words.toLowerCase().includes(word.toLowerCase()));
      expect({ name, missing }).toEqual({ name, missing: [] });
      expect(words.match(/goes in the pot/g)).toHaveLength(name.startsWith("a short") ? 1 : 7);
      expect(words).not.toContain("…");
    }
  });

  it("is one picture when that's what's asked for, and says when there's more", () => {
    for (const shape of PICTURE_SHAPES) {
      expect(lay(content(), shape, "first")).toHaveLength(1);
      expect(said(lay(content({ text: PARAGRAPH }), shape, "title"))).not.toContain("pot");
    }
    // A whole paragraph is an end. Part of one gets an ellipsis.
    expect(said(lay(content({ photos: [] }), "square", "first"))).toMatch(/would have\.$/);
    expect(said(lay(content({ text: Array.from({ length: 12 }, () => PARAGRAPH).join(" ") }), "square", "first"))).toMatch(/\p{L}…$/u);
  });

  it("goes on for ten at most, which is what one post takes, and numbers them", () => {
    const endless = content({ text: Array.from({ length: 90 }, () => PARAGRAPH).join("\n\n"), photos: [photo("a"), photo("b"), photo("c")] });
    const pictures = lay(endless, "portrait");
    expect(pictures).toHaveLength(10);
    const numbers = pictures.map((picture) => texts(picture).find(({ text }) => /^\d+\/\d+$/.test(text))?.text ?? null);
    expect(numbers).toEqual([null, "2/10", "3/10", "4/10", "5/10", "6/10", "7/10", "8/10", null, null]);
    // The words end before the other photos do, and say that they do.
    expect(said([pictures[7]!])).toMatch(/…$/);
    expect(pictures.slice(8).map(({ parts }) => parts.find((part) => part.type === "photo"))).toMatchObject([{ src: "/photos/b.webp" }, { src: "/photos/c.webp" }]);
  });

  it("is as tall as the words need when it's a long one, and no taller than phones can draw", () => {
    const [short] = lay(content({ text: PARAGRAPH }), "long");
    const [long] = lay(content(), "long");
    const [endless] = lay(content({ text: Array.from({ length: 200 }, () => PARAGRAPH).join("\n\n") }), "long");
    expect(short!.height).toBeLessThan(1400);
    expect(long!.height).toBeGreaterThan(short!.height * 1.8);
    expect(endless!.height).toBeLessThanOrEqual(12_000);
    expect(said([endless!])).toMatch(/…$/);
  });

  it("sets a note large, and a name so that it fills the width", () => {
    const [note] = lay(CONTENTS["a note"]!, "portrait");
    expect(texts(note!)[0]!.size).toBeGreaterThan(100);
    const [named] = lay(CONTENTS["a name"]!, "portrait");
    const lines = texts(named!).filter(({ face, colour }) => face === "display" && colour === "letters");
    expect(lines.map(({ text }) => text).join(" ")).toBe("THE RAGÙ THAT COOKS WHILE WE SLEEP");
    for (const line of lines) {
      const { left, right } = boxOf(line);
      expect(left).toBeCloseTo(72);
      expect((right - left) / (1080 - 144)).toBeGreaterThan(0.5);
    }
  });

  it("sets a saying from the top down with who said it on the foot, and says all of it", () => {
    const saying = (over: Partial<PictureContent> = {}) => content({ title: "", line: "Nadia said:", text: "Bread is for sharing.", by: "The Baker's Notes", ...over });
    const [picture] = lay(saying(), "portrait");
    const [lead, first, ...more] = texts(picture!).filter((part) => part.colour !== "onFoot");
    const by = more.at(-1)!;
    expect([lead!.text, first!.size, first!.face, by.text]).toEqual(["Nadia said:", 148, "strong", "The Baker's Notes"]);
    expect(first!.y - lead!.y).toBeLessThan(220);
    expect(footTop(picture!).y - by.y).toBeLessThan(70);
    // The longer it is the smaller it's set, and what doesn't fit on one goes on in the next.
    const sizeOf = (text: string) => texts(lay(saying({ text }), "portrait")[0]!).find((part) => part.colour === "letters")!.size;
    expect(sizeOf(PARAGRAPH)).toBeLessThan(112);
    expect(sizeOf(`${PARAGRAPH} ${PARAGRAPH}`)).toBeLessThan(sizeOf(PARAGRAPH));
    const several = lay(saying({ text: LONG }), "square");
    expect(several.length).toBeGreaterThan(1);
    const whole = said(several);
    expect(whole.startsWith("1/")).toBe(true);
    expect(whole).toContain("Nadia said:");
    expect(whole.endsWith("The Baker's Notes")).toBe(true);
    // A long word is on one line, however big the others could be.
    const long = texts(lay(saying({ text: "Breadmakers understandably overcomplicate everything." }), "portrait")[0]!).filter((part) => part.colour === "letters");
    expect(long.map((part) => part.text).join(" ")).toContain("overcomplicate");
    expect(long[0]!.size).toBeLessThan(148);
    // On one picture of a long one there's still who said it.
    const one = lay(saying({ text: LONG }), "square", "first");
    expect([one.length, said(one).startsWith("Nadia said:"), said(one).endsWith("The Baker's Notes"), said(one).length < whole.length / 2]).toEqual([1, true, true, true]);
    expect(said(lay(saying(), "long"))).toBe("Nadia said: Bread is for sharing. The Baker's Notes");
    expect(texts(lay(saying(), "long")[0]!).some((part) => part.size === 100)).toBe(true);
  });

  it("shows all of a saying's picture, which has the words in it", () => {
    const wholes = PICTURE_SHAPES.filter((shape) => shape !== "long").map((shape) => lay(content({ title: "", line: "", text: "", by: "", photos: [photo("words", 1)] }), shape)[0]!.parts.find((part) => part.type === "photo" && part.src.includes("words")));
    expect(wholes.map((part) => part?.type === "photo" && part.whole)).toEqual([true, true, true, true]);
    expect(wholes.map((part) => part?.type === "photo" && part.x)).toEqual([0, 0, 0, 0]);
  });

  it("puts the logo in the foot the way the site shows it, and the name only when the logo doesn't have it", () => {
    const foot = (logo: PictureFoot["logo"]) => {
      const [{ parts, height }] = lay(CONTENTS["a short text"]!, "square", "all", { ...FOOT, logo }) as [Picture];
      const drawn = parts.find((part): part is Extract<Part, { type: "photo" }> => part.type === "photo" && part.src === "/logo.svg");
      return { hasTile: parts.some((part) => part.type === "box" && part.colour === "tile"), colour: drawn?.colour, isIn: drawn ? drawn.y + drawn.height < height : false, says: parts.some((part) => part.type === "text" && part.text === "Sunday Oven") };
    };
    const logo = { src: "/logo.svg", shape: 1, hasName: false };
    expect(foot({ ...logo, style: "tile" })).toEqual({ hasTile: true, colour: undefined, isIn: true, says: true });
    expect(foot({ ...logo, style: "white" })).toEqual({ hasTile: false, colour: "onFoot", isIn: true, says: true });
    expect(foot({ ...logo, style: "white", hasName: true })).toMatchObject({ says: false });
    expect(foot(null)).toMatchObject({ hasTile: false, says: true });
  });

  it("keeps an app's own buttons off a story's words", () => {
    for (const picture of lay(content(), "story")) for (const text of texts(picture)) expect(boxOf(text).top).toBeGreaterThanOrEqual(200);
  });

  it("cuts a photo to fill when that takes little of it, and shows all of one that's much taller", () => {
    const [front, tall, table] = lay(content({ text: "", photos: [photo("pot"), photo("tall", 0.5), photo("table", 1)] }), "square");
    const shown = (picture: Picture) => picture.parts.find((part) => part.type === "photo") as Extract<Part, { type: "photo" }>;
    expect(shown(front!).whole).toBeFalsy();
    expect(shown(tall!)).toMatchObject({ src: "/photos/tall.webp", whole: true });
    expect(shown(table!)).toMatchObject({ src: "/photos/table.webp", whole: false });
  });

  it("puts a button to play on the photo, or beside the date when there's none", () => {
    const play = (what: PictureContent, shape: PictureShape) => lay(what, shape)[0]!.parts.find((part) => part.type === "play");
    expect(play(content({ plays: true, photos: [photo("pot")] }), "portrait")).toMatchObject({ x: 540, size: 150 });
    expect(play(content({ plays: true }), "portrait")).toMatchObject({ x: 72 + 56, size: 112 });
    expect(play(content(), "portrait")).toBeUndefined();
  });

  it("begins on the right for what's read from there", () => {
    const arabic = content({ title: "خبز الأحد", line: "", text: "نخبز كل يوم أحد في الفرن القديم، ونبيع ما نخبزه حتى الظهر أو حتى ينفد الخبز من الرفوف كلها، ومن يصل باكرا يجد كل شيء." });
    const [front] = lay(arabic, "portrait");
    const lines = texts(front!).filter(({ colour }) => colour === "letters");
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) {
      expect(line.isRtl).toBe(true);
      expect(boxOf(line).right).toBeGreaterThan(1080 - 72 - 4);
    }
  });

  it("prints an address that's too long for one line in two, parted where it is", () => {
    const [front] = lay(CONTENTS["a name"]!, "portrait", "all", { ...FOOT, address: "www.the-neighbourhood-bakery.example.com/journal/2027/everything-we-know-about-dough" });
    const lines = texts(front!).filter(({ colour, face }) => colour === "onFoot" && face === "strong");
    expect(lines).toHaveLength(2);
    expect(lines[0]!.text).toMatch(/[/-]$/);
    expect(lines.map(({ text }) => text).join("").replace(/…$/, "")).toMatch(/^www\.the-neighbourhood-bakery\.example\.com\/journal/);
  });
});
