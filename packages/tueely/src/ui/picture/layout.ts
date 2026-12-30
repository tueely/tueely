/**
 * Where everything goes on a picture of something on the site: its photo,
 * its name set like the sign over the door, its words, and a foot in another
 * colour with the business's name and where to find it. A text that's too
 * long for one goes on in more of them, the way people post them.
 *
 * It only works out places and sizes. See words.ts for the text, and
 * paint.ts for what draws it.
 */
import { markdownText, parseMarkdown, type Block, type Logo, type PictureShape, type PictureWords } from "../../core/index.js";
import { cutShort, filled, heightOf, inset, isRtl, linesOf, paragraph, placed, rowsOf, stacked, type Face, type Measure, type Part, type Row } from "./words.js";

export interface PictureContent {
  readonly title: string;
  /** When and where it is, or who's heard. Small, over the title. */
  readonly line: string;
  /** In markdown. */
  readonly text: string;
  /** For a saying: who said it and where it's from, or "". It stands on the foot. */
  readonly by?: string | null;
  /** Photos and how wide each is for its height. The first is on the front. */
  readonly photos: readonly { readonly src: string; readonly shape: number }[];
  /** There's something to play at the address. */
  readonly plays: boolean;
}

export interface PictureFoot {
  readonly name: string;
  readonly logo: (Logo & { readonly shape: number }) | null;
  /** As it's printed: "www.example.com/ramadan". Empty for none. */
  readonly address: string;
  /** What leads to it when it's scanned, and the words beside that. */
  readonly code: readonly (readonly boolean[])[] | null;
  readonly scan: string;
}

export interface PictureChoices {
  readonly shape: PictureShape;
  readonly words: PictureWords;
  /** What the display typeface makes of letters: capitals, or what's typed. */
  readonly display: (text: string) => string;
  readonly shapeOf: (src: string) => number | null;
}

export interface Picture {
  readonly width: number;
  readonly height: number;
  readonly parts: readonly Part[];
}

interface Sheet {
  readonly width: number;
  readonly height: number;
  /** The space beside the words. */
  readonly edge: number;
  /** Where words begin. An app covers the top of a story with its own buttons, and the bottom. */
  readonly top: number;
  readonly under: number;
}

const SHEETS: Readonly<Record<PictureShape, Sheet>> = {
  portrait: { width: 1080, height: 1350, edge: 72, top: 76, under: 0 },
  square: { width: 1080, height: 1080, edge: 72, top: 72, under: 0 },
  story: { width: 1080, height: 1920, edge: 80, top: 240, under: 200 },
  wide: { width: 1600, height: 900, edge: 84, top: 80, under: 0 },
  long: { width: 1080, height: 0, edge: 72, top: 84, under: 0 },
};

/** As many as fit in one post nearly everywhere. */
const MOST = 10;
/** The tallest one picture gets: taller ones aren't drawn on some phones. */
const TALLEST = 12_000;
/** The space between a photo, the words and the foot. */
const GAP = 52;
/** The space between the name and the words. */
const BELOW = 56;
/** The size of the words where there's room to read, in a picture that's 1080 wide. */
const READING = 40;
/** And of what's around them: when and where it is, or who said it. */
const SMALL = 34;

export function layPictures(content: PictureContent, foot: PictureFoot, choices: PictureChoices, measure: Measure): Picture[] {
  return choices.shape === "long" ? [longPicture(content, foot, choices, measure)] : severalPictures(content, foot, choices, measure);
}

function severalPictures(content: PictureContent, footer: PictureFoot, choices: PictureChoices, measure: Measure): Picture[] {
  const sheet = SHEETS[choices.shape];
  const foot = footOf(footer, sheet, measure);
  const bottom = sheet.height - foot.height;
  const picture = (parts: readonly Part[]): Picture => ({ width: sheet.width, height: sheet.height, parts: [...parts, ...foot.draw(bottom)] });

  const front = frontOf(content, sheet, bottom, choices, measure);
  if (choices.words !== "all") return [picture(front.parts)];

  // The other photos get pictures of their own, after the words.
  const others = content.photos.slice(1, MOST);
  const most = Math.max(1, MOST - others.length - (front.isEmpty ? 0 : 1));
  const start = sheet.top + 98 - inset(READING);
  const room = bottom - GAP + inset(READING) - start;
  const width = sheet.width - sheet.edge * 2;
  const chunks: (readonly Row[])[] = [];
  let rows: readonly Row[] = front.rest ?? textRows(parseMarkdown(content.text).slice(front.from), READING, width, room * 0.72, choices, measure);
  // A saying that's too long for one picture begins with who's heard, and ends with where it's from.
  if (isSaying(content) && rows.length > 0)
    rows = [...(front.isEmpty ? smallRows(content.line, width, measure) : []), ...rows.slice(0, -1), { ...rows.at(-1)!, keeps: true }, ...smallRows(content.by, width, measure)];
  while (rows.length > 0 && chunks.length < most) {
    const [here, after] = filled(rows, room);
    chunks.push(chunks.length === most - 1 && after.length > 0 ? cutShort(here) : here);
    rows = after;
  }

  const total = (front.isEmpty ? 0 : 1) + chunks.length + others.length;
  const name = choices.display(content.title);
  return [
    ...(front.isEmpty ? [] : [picture(front.parts)]),
    ...chunks.map((chunk, index) => {
      const number = `${index + (front.isEmpty ? 1 : 2)}/${total}`;
      const wide = measure(number, "strong", 32).width;
      const line = sheet.top + 30;
      const rtl = isRtl(name);
      return picture([
        // Which text this is, for whoever sees only this one.
        ...(name ? placed(oneLine(name, width - wide - 40, 42, measure), rtl ? sheet.edge + wide + 40 : sheet.edge, line, { size: 42, width: width - wide - 40 }, rtl, measure) : []),
        ...(total > 1 ? placed([{ text: number, face: "strong" }], rtl ? sheet.edge : sheet.width - sheet.edge - wide, line, { size: 32, width: wide }, false, measure) : []),
        { type: "box", x: sheet.edge, y: sheet.top + 58, width, height: 4, colour: "letters" },
        ...stacked(chunk, sheet.edge, start),
      ]);
    }),
    ...others.map((photo) => picture([photoIn(photo, sheet.width, bottom)])),
  ];
}

/** Up to here a saying is set bold, and as big as it fits. */
const SHORT_SAYING = 420;
const isSaying = ({ by }: PictureContent) => by !== undefined && by !== null;
/** What's around the words of a saying, where it stands between or under them. */
const smallRows = (text: string | null | undefined, width: number, measure: Measure) => (text ? paragraph([{ text, face: "strong" }], SMALL * 1.1, { size: SMALL, width, colour: "mark", leading: 1.32 }, measure, true) : []);

/** Cut to fill the picture when that takes little of it, else whole. */
function photoIn({ src, shape }: PictureContent["photos"][number], width: number, height: number): Part {
  const fits = shape / (width / height);
  return { type: "photo", src, x: 0, y: 0, width, height, whole: fits > 1.4 || fits < 1 / 1.4 };
}

const textRows = (text: readonly Block[], size: number, width: number, photos: number, { display, shapeOf }: PictureChoices, measure: Measure, face: Face = "text") => rowsOf(text, { face, size, width, photos, display, shapeOf }, measure);

/** One line of the display typeface, cut when there's more. */
function oneLine(text: string, width: number, size: number, measure: Measure) {
  const run = { text, face: "display" as const };
  const [line, more] = linesOf([run], width, size, measure);
  return more ? [{ text: `${(line ?? [run]).map((part) => part.text).join("").replace(/[\s.,;:!?-]+$/, "")}…`, face: "display" as const }] : [run];
}

interface Front {
  readonly parts: readonly Part[];
  /** Words that go on in the next picture, or null for the text's own from a paragraph on. */
  readonly rest: readonly Row[] | null;
  /** How many paragraphs are on the front already. */
  readonly from: number;
  /** There's nothing to put on a front: the words begin right away. */
  readonly isEmpty: boolean;
}

/** The first picture, which has to say it all by itself: most people see no other. */
function frontOf(content: PictureContent, sheet: Sheet, bottom: number, choices: PictureChoices, measure: Measure): Front {
  const { width, height, edge } = sheet;
  const [photo] = content.photos;
  const saying = isSaying(content);
  const isBeside = photo !== undefined && choices.shape === "wide" && Boolean(content.title || content.line || content.text);
  const isOver = photo !== undefined && !isBeside;
  const column = isBeside ? Math.round(width / 2) - edge : width - edge * 2;
  const left = Math.round(width * 0.55);
  /** What a photo keeps, however many words there are. */
  const least = isOver ? height * 0.36 : 0;

  // Without a name, the words are what it's about.
  const text = choices.words === "title" && (content.title || photo) ? "" : content.text;
  // Who said it stands on the foot, under the words.
  const source = saying && text ? smallRows(content.by, column, measure).slice(0, 4) : [];
  const sourceHeight = source.length > 0 ? heightOf(source) - inset(SMALL, 1.32) * 2 : 0;
  const under = sourceHeight > 0 ? sourceHeight + GAP : 0;
  const title = choices.display(content.title);
  const build = (words: string) => {
    const start = isOver ? least + GAP : sheet.top;
    const room = bottom - GAP - under - start;
    const head = headOf({ ...content, title }, column, { sign: height * (words ? (isOver ? 0.2 : 0.4) : isOver ? 0.3 : 0.64), all: words ? room * 0.62 : room }, !isOver, measure);
    const between = head.height > 0 && words ? BELOW : 0;
    return { head, between, room: room - head.height - between };
  };

  let { head, between, room } = build(text);
  let rows: readonly Row[] = [];
  let rest: readonly Row[] | null = [];
  let from = 0;
  let size = READING;
  if (text) {
    const blocks = parseMarkdown(text);
    // Without a name over them the words are the biggest thing there is, and a saying's always are.
    const isAlone = head.height === 0 || (saying && !content.title);
    const isNote = isAlone && text.length < (saying ? SHORT_SAYING : 260);
    const sizes = isAlone ? [...(isNote && !isOver ? [...(saying ? [148, 128] : []), 112, 100, 90, 80, 71] : []), 63, 56, 50, 45, 40, 36] : isOver ? [46, 42, 38, 35] : [64, 58, 52, 47, 43, 39, 35];
    const set = (at: number, count = blocks.length) => textRows(blocks.slice(0, count), at, column, 0, choices, measure, isNote ? "strong" : "text");
    const tall = (at: number, count?: number) => heightOf(set(at, count)) - inset(at) * 2;
    /** As many whole paragraphs as fit at that size, if they say enough. */
    const opening = (at: number, most: number) => {
      let count = 0;
      while (count < Math.min(most, blocks.length) && tall(at, count + 1) <= room) count++;
      while (count > 0 && blocks[count - 1]!.type === "heading") count--;
      return count > 0 && tall(at, count) >= room * 0.28 ? count : 0;
    };
    // The biggest sizes are wide enough to break a word in two.
    const longest = Math.max(0, ...markdownText(text).split(/\s+/).map((word) => measure(word, "strong", 100).width / 100));
    const fits = sizes.find((at) => tall(at) <= room && (at <= 71 || longest * at <= column));
    const isAll = choices.words === "all";
    const starts = fits ? undefined : sizes.find((at) => at < 60 && opening(at, isAll ? 1 : blocks.length) > 0);
    if (fits) {
      size = fits;
      rows = set(fits);
    } else if (!content.title && !photo && isAll) {
      return { parts: [], rest: null, from: 0, isEmpty: true };
    } else if (starts && (content.title || !isAll)) {
      size = starts;
      const count = opening(starts, isAll ? 1 : blocks.length);
      rows = set(starts, count);
      if (isAll) [rest, from] = [null, count];
    } else if (!isAll) {
      size = 38;
      rows = cutShort(filled(set(size), room + inset(size) * 2)[0]);
    } else if (content.title) {
      // A name and a photo say more than half a paragraph would. The words get the next ones to themselves.
      ({ head, between, room } = build(""));
      rest = null;
    } else {
      [rows, rest] = filled(set(size), room + inset(size) * 2);
    }
  }

  const words = rows.length > 0 ? heightOf(rows) - inset(size) * 2 : 0;
  // When the words go on in the next picture, who said them is under the last of them.
  const says = rest?.length === 0 ? source : [];
  const said = says.length > 0 ? under : 0;
  const parts: Part[] = [];
  let at = sheet.top;
  if (photo && isBeside) parts.push({ type: "photo", src: photo.src, x: left, y: 0, width: width - left, height: bottom });
  if (photo && isOver) {
    const isAlone = head.height === 0 && words === 0;
    const tall = isAlone ? bottom : bottom - GAP * 2 - head.height - between - words - said;
    parts.push({ type: "photo", src: photo.src, x: 0, y: 0, width, height: tall, whole: saying });
    at = tall + GAP;
  }
  if (photo && content.plays) parts.push({ type: "play", x: isBeside ? (left + width) / 2 : width / 2, y: isBeside ? bottom / 2 : (at - GAP) / 2, size: 150 });
  parts.push(...head.draw(edge, at));
  // Over nothing but colour, the name hangs from the top and the words stand on the foot. Those of a saying hang there too, with who said it on the foot.
  const begins = isOver || saying || head.height === 0 ? at + head.height + between : bottom - GAP - words;
  parts.push(...stacked(rows, edge, begins - inset(size)));
  if (says.length > 0) parts.push(...stacked(says, edge, bottom - GAP - sourceHeight - inset(SMALL, 1.32)));
  return { parts, rest, from, isEmpty: false };
}

interface Piece {
  readonly height: number;
  readonly draw: (x: number, y: number) => readonly Part[];
}

/** The small line and the sign. With something to play and no photo to put the button on, that's here too. `tallest` is for the sign, and for all of it. */
function headOf({ title, line, plays, photos, by }: PictureContent, width: number, tallest: { readonly sign: number; readonly all: number }, isWide: boolean, measure: Measure): Piece {
  const hasButton = plays && photos.length === 0;
  const button = hasButton ? 112 : 0;
  const beside = hasButton ? button + 32 : 0;
  // Who's heard in a saying can be a chain of names.
  const small = line ? paragraph([{ text: line, face: "strong" }], 0, { size: SMALL, width: width - beside, colour: "mark", leading: 1.32 }, measure).slice(0, by || by === "" ? 8 : 3) : [];
  const smallHeight = small.length > 0 ? heightOf(small) - inset(SMALL, 1.32) * 2 : 0;
  const over = Math.max(smallHeight, button);
  const between = over > 0 && title ? (hasButton ? 44 : 34) : 0;
  const sign = title ? signOf(title, width, Math.max(90, Math.min(tallest.sign, tallest.all - over - between)), isWide ? 6 : 4, measure) : null;
  return {
    height: over + between + (sign?.height ?? 0),
    draw: (x, y) => [
      ...(hasButton ? [{ type: "play" as const, x: x + button / 2, y: y + button / 2, size: button }] : []),
      ...stacked(small, x + beside, y + (over - smallHeight) / 2 - inset(SMALL, 1.32)),
      ...(sign?.draw(x, y + over + between) ?? []),
    ],
  };
}

/** How wide the letters themselves are, from the first one's edge to the last one's. */
const inkOf = ({ width, before, after }: ReturnType<Measure>) => width - before - after;

/** How much bigger than the smallest line another may be. */
const BIGGER = 1.7;
/** The space between lines, for the size of the smallest. */
const BETWEEN = 0.2;

/**
 * The name, set the way a painter fits a shop's name to its board: broken
 * between words so that each line fills the width and the letters cover as
 * much as they can. A name that's a sentence is set in lines of one size.
 */
function signOf(text: string, width: number, tallest: number, most: number, measure: Measure): Piece {
  const words = text.trim().split(/\s+/);
  const rtl = isRtl(text);
  const known = new Map<string, ReturnType<Measure>>();
  const at100 = (line: string) => {
    const before = known.get(line);
    if (before) return before;
    const extent = measure(line, "display", 100);
    // A comma hangs in the space between lines. Letters that go further down need some of their own.
    const said = extent.under < 16 ? { ...extent, under: 0 } : extent;
    known.set(line, said);
    return said;
  };
  /** Each line's size, so that all of it is no taller than it may be. */
  const sized = (lines: readonly string[], fit: (extents: readonly ReturnType<Measure>[]) => readonly number[]) => {
    const extents = lines.map(at100);
    const sizes = fit(extents);
    const gap = BETWEEN * Math.min(...sizes);
    const height = extents.reduce((sum, { over, under }, index) => sum + ((over + under) * sizes[index]!) / 100, gap * (lines.length - 1));
    const scale = Math.min(1, tallest / height);
    const wide = extents.map((extent, index) => (inkOf(extent) * sizes[index]! * scale) / 100);
    // Big letters are good, and so are lines that reach the other side.
    const filled = wide.reduce((sum, one) => sum + one, 0) / width / lines.length;
    const covered = filled * extents.reduce((sum, { over }, index) => sum + (wide[index]! * over * sizes[index]! * scale) / 100, 0);
    return { lines, extents, sizes: sizes.map((size) => size * scale), gap: gap * scale, height: height * scale, covered };
  };
  const filling = (extents: readonly ReturnType<Measure>[]) => {
    const sizes = extents.map((extent) => (width / Math.max(1, inkOf(extent))) * 100);
    return sizes.map((size) => Math.min(size, Math.min(...sizes) * BIGGER));
  };

  let best = sized([words.join(" ")], filling);
  if (words.length <= 10) {
    const tryLines = (from: number, left: number, lines: readonly string[]) => {
      if (left === 1) {
        const next = sized([...lines, words.slice(from).join(" ")], filling);
        // One more line has to be worth it.
        if (next.covered > best.covered * (next.lines.length > best.lines.length ? 1.06 : 1.001)) best = next;
        return;
      }
      for (let to = from + 1; to <= words.length - left + 1; to++) tryLines(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
    };
    for (let count = 2; count <= Math.min(most, words.length); count++) tryLines(0, count, []);
  } else {
    for (let size = 128; size >= 48; size -= 4) {
      const lines = linesOf([{ text: words.join(" "), face: "display" }], width, size, measure).map((line) => line.map((run) => run.text).join(""));
      best = sized(lines, () => lines.map(() => size));
      if (best.sizes[0]! > size * 0.995) break;
    }
  }
  const { lines, extents, sizes, gap, height } = best;
  return {
    height,
    draw: (x, y) => {
      let top = y;
      return lines.flatMap((line, index) => {
        const size = sizes[index]!;
        const { over, under, before, after } = extents[index]!;
        // The bigger a letter, the more it shows that it doesn't begin where its space does.
        const hang = ((rtl ? after : -before) * size) / 100;
        const parts = placed([{ text: line, face: "display" }], x + hang, top + (over * size) / 100, { size, width }, rtl, measure);
        top += ((over + under) * size) / 100 + gap;
        return parts;
      });
    },
  };
}

/** The foot: the logo, the name, the address, and the code when there is one. */
function footOf({ name, logo, address, code, scan }: PictureFoot, { width, edge, under }: Sheet, measure: Measure): { readonly height: number; readonly draw: (y: number) => readonly Part[] } {
  const tile = 92;
  const square = 260;
  const inner = code ? square : tile;
  const pad = 30;
  // On a tile, or in the colour of the letters beside it. "As it is" was said of the brand colour, and the foot can have another.
  const isBare = logo?.style === "white";
  const room = isBare ? 0 : 11;
  const tileWidth = logo ? Math.min(280, Math.max(isBare ? 0 : tile, (tile - room * 2) * logo.shape + room * 2)) : 0;
  const from = edge + (tileWidth > 0 ? tileWidth + 26 : 0);
  const to = width - edge - (code ? square + 40 : 0);
  // A logo that wide is the name already.
  const said = logo?.hasName || tileWidth > 220 ? "" : name;
  const face = (text: string, kind: "display" | "strong", room: number, sizes: readonly number[]) => sizes.find((size) => measure(text, kind, size).width <= room) ?? null;
  const at = (text: string, kind: "display" | "strong", size: number, x: number, y: number): Part => ({ type: "text", text, face: kind, size, x, y, colour: "onFoot", isRtl: isRtl(text) });

  return {
    height: inner + pad * 2 + under,
    draw: (y) => {
      const parts: Part[] = [{ type: "box", x: 0, y, width, height: inner + pad * 2 + under, colour: "foot" }];
      const middle = y + pad + tile / 2;
      if (logo && !isBare) parts.push({ type: "box", x: edge, y: y + pad, width: tileWidth, height: tile, colour: "tile", round: 20 });
      if (logo) parts.push({ type: "photo", src: logo.src, x: edge + room, y: y + pad + room, width: tileWidth - room * 2, height: tile - room * 2, whole: true, ...(isBare ? { colour: "onFoot" } : {}) });

      if (code) {
        parts.push({ type: "code", code, x: width - edge - square, y: y + pad, size: square });
        const size = face(said, "display", to - from, [60, 54, 48, 42, 36]) ?? 32;
        if (said) parts.push(at(said, "display", size, from, middle + size * 0.35));
        const lines = address ? addressLines(address, to - edge, [40, 36, 32, 28], measure) : null;
        const last = y + pad + inner - 8;
        if (lines) {
          lines.lines.forEach((line, index) => parts.push(at(line, "strong", lines.size, edge, last - (lines.lines.length - 1 - index) * lines.size * 1.25)));
          if (scan) parts.push({ type: "text", text: scan, face: "text", size: 30, x: edge, y: last - lines.lines.length * lines.size * 1.25 - 6, colour: "onFoot", isRtl: isRtl(scan) });
        }
        return parts;
      }

      const wide = address ? measure(address, "strong", 34).width : 0;
      const size = face(said, "display", to - from - (wide > 0 ? wide + 44 : 0), [56, 52, 48, 44]);
      if (size && (said || !address)) {
        if (said) parts.push(at(said, "display", size, from, middle + size * 0.35));
        if (address) parts.push(at(address, "strong", 34, to - wide, middle + 34 * 0.35));
        return parts;
      }
      // Not beside each other: the name over the address.
      const lines = address ? addressLines(address, to - from, [34, 31, 28, 25, 22], measure) : null;
      const top = face(said, "display", to - from, [48, 44, 40, 36, 32]) ?? 28;
      if (said) parts.push(at(said, "display", top, from, lines ? y + pad + top * 0.7 + (lines.lines.length > 1 ? 0 : 5) : middle + top * 0.35));
      lines?.lines.forEach((line, index) => parts.push(at(line, "strong", lines.size, from, y + pad + tile - (lines.lines.length > 1 ? 0 : 5) - (lines.lines.length - 1 - index) * lines.size * 1.2)));
      return parts;
    },
  };
}

/** An address as big as it fits in one line, or in two that part where it does. */
function addressLines(address: string, room: number, sizes: readonly number[], measure: Measure): { readonly size: number; readonly lines: readonly string[] } {
  const wide = (text: string, size: number) => measure(text, "strong", size).width;
  const one = sizes.find((size) => wide(address, size) <= room);
  if (one) return { size: one, lines: [address] };
  const size = sizes.at(-1)!;
  const pieces = address.split(/(?<=[/-])/);
  let first = "";
  while (pieces.length > 1 && wide(first + pieces[0]!, size) <= room) first += pieces.shift()!;
  let second = pieces.join("");
  // Nobody types one as long as that, but the site's own name is still worth reading.
  while (wide(second, size) > room && second.length > 1) second = `${second.slice(0, -2)}…`;
  return { size, lines: first ? [first, second] : [second] };
}

/** One picture with everything on it, as tall as that takes. */
function longPicture(content: PictureContent, footer: PictureFoot, choices: PictureChoices, measure: Measure): Picture {
  const sheet = SHEETS.long;
  const { width, edge } = sheet;
  const column = width - edge * 2;
  const foot = footOf(footer, sheet, measure);
  const [photo, ...others] = content.photos;
  const parts: Part[] = [];
  let at = sheet.top;
  if (photo) {
    const height = Math.min(width / photo.shape, 1250);
    parts.push({ type: "photo", src: photo.src, x: 0, y: 0, width, height });
    if (content.plays) parts.push({ type: "play", x: width / 2, y: height / 2, size: 150 });
    at = height + GAP;
  }
  const head = headOf({ ...content, title: choices.display(content.title) }, column, { sign: 460, all: Infinity }, true, measure);
  parts.push(...head.draw(edge, at));
  if (head.height > 0) at += head.height + BELOW;
  const more: Row[] = others.map(({ src, shape }) => ({ height: Math.min(column / shape, 1250), before: 28, draw: (x, y) => [{ type: "photo", src, x, y, width: column, height: Math.min(column / shape, 1250), round: 18 }] }));
  const text = parseMarkdown(choices.words === "title" && content.title ? "" : content.text);
  const isShort = isSaying(content) && !content.title && content.text.length < SHORT_SAYING;
  const set = (at: number) => textRows(text, at, column, 1100, choices, measure, isShort ? "strong" : "text");
  // A few words would be lost in the size a long text is read in.
  const size = (isShort ? [100, 90, 80, 71, 63, 56, 50, 45] : []).find((at) => heightOf(set(at)) < 900) ?? READING;
  const all = [...set(size), ...(isSaying(content) && text.length > 0 ? smallRows(content.by, column, measure) : []), ...more];
  if (all.length > 0) {
    const [here, after] = filled(all, TALLEST - at - foot.height - GAP);
    const rows = after.length > 0 ? cutShort(here) : here;
    parts.push(...stacked(rows, edge, at - inset(size)));
    at += heightOf(rows) - inset(size);
  } else if (head.height > 0) at -= BELOW;
  const height = Math.round(at + (photo && head.height === 0 && all.length === 0 ? -GAP : GAP - inset(READING) / 2) + foot.height);
  return { width, height, parts: [...parts, ...foot.draw(height - foot.height)] };
}
