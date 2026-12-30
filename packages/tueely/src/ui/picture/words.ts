/**
 * Words on a picture: broken into lines, and lines into rows that stand
 * under each other, so a long text can go on in the next picture. A browser
 * does this for a page and not for a canvas.
 *
 * Nothing here draws. A row says what's in it once it knows where it
 * stands, and how wide letters are is asked of whoever draws them.
 */
import { photoSize, type Block, type Inline } from "../../core/index.js";

/** The display typeface, and the text one in three ways. */
export type Face = "display" | "text" | "strong" | "em";
/** The part a colour plays. Which colour that is depends on what's behind the words: see paint.ts. */
export type Colour = "ground" | "letters" | "quiet" | "line" | "mark" | "foot" | "onFoot" | "tile";

export interface Extent {
  readonly width: number;
  /** How far the letters go over the line they stand on, and under it. */
  readonly over: number;
  readonly under: number;
  /** The empty space the first letter has before it, and the last one after it. */
  readonly before: number;
  readonly after: number;
}
export type Measure = (text: string, face: Face, size: number) => Extent;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export type Part =
  | (Box & { readonly type: "box"; readonly colour: Colour; readonly round?: number })
  /** Cut to fill its box, or all of it inside the box. A drawing can be given a colour, in place of all of its own. */
  | (Box & { readonly type: "photo"; readonly src: string; readonly round?: number; readonly whole?: boolean; readonly colour?: Colour })
  /** `x` is where it begins on the left, whichever way it's read, and `y` the line it stands on. */
  | { readonly type: "text"; readonly text: string; readonly x: number; readonly y: number; readonly face: Face; readonly size: number; readonly colour: Colour; readonly isRtl: boolean }
  /** A round button to press play, by its middle. */
  | { readonly type: "play"; readonly x: number; readonly y: number; readonly size: number }
  | { readonly type: "code"; readonly code: readonly (readonly boolean[])[]; readonly x: number; readonly y: number; readonly size: number };

export interface Row {
  readonly height: number;
  /** The space over it, left out for the first one. */
  readonly before: number;
  /** It stays on the same picture as the one after it. */
  readonly keeps?: boolean;
  readonly draw: (x: number, y: number) => readonly Part[];
  /** The same with an ellipsis at its end, for the last one of a text that goes on. */
  readonly cut?: () => Row;
}

export interface Run {
  readonly text: string;
  readonly face: Face;
}

/** How much taller a line of text is than its letters: big ones stand closer. */
const leadingFor = (size: number) => 1.42 - 0.24 * Math.min(1, Math.max(0, (size - 44) / 40));
/** The space over a line's letters, before its top. */
export const inset = (size: number, leading = leadingFor(size)) => size * (leading / 2 - 0.35);

/** Whether a text is read from the right: its first letter says. */
export function isRtl(text: string): boolean {
  const letter = /\p{L}/u.exec(text)?.[0];
  return letter !== undefined && /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(letter);
}

const textOf = (runs: readonly Run[]) => runs.map((run) => run.text).join("");
const widthOf = (runs: readonly Run[], size: number, measure: Measure) => runs.reduce((sum, { text, face }) => sum + measure(text, face, size).width, 0);

/** Marked-up text as stretches of one face each. */
function runsOf(parts: readonly Inline[], face: Face = "text"): Run[] {
  return parts.flatMap((part): Run[] => {
    switch (part.type) {
      case "text":
      case "code":
        return [{ text: part.text, face }];
      case "break":
        return [{ text: "\n", face }];
      case "image":
        return [];
      case "strong":
        return runsOf(part.children, "strong");
      case "em":
        return runsOf(part.children, face === "text" ? "em" : face);
      default:
        return runsOf(part.children, face);
    }
  });
}

interface Word {
  /** More than one when a word is only partly bold, or a comma follows a bold one. */
  readonly runs: readonly Run[];
  readonly isLast: boolean;
}

function wordsIn(runs: readonly Run[]): Word[] {
  const words: Word[] = [];
  let word: Run[] = [];
  const end = (isLast: boolean) => {
    if (word.length > 0 || isLast) words.push({ runs: word, isLast });
    word = [];
  };
  for (const { text, face } of runs)
    // A space that keeps two words together isn't one to break at.
    for (const piece of text.split(/(\n|[^\S\n\u00a0\u202f]+)/)) {
      if (piece === "\n") end(true);
      else if (/^[^\S\u00a0\u202f]/.test(piece)) end(false);
      else if (piece) word.push({ text: piece, face });
    }
  end(false);
  return words;
}

/** Breaks a text between words into lines no wider than `width`. */
export function linesOf(runs: readonly Run[], width: number, size: number, measure: Measure): Run[][] {
  const lines: Word[][] = [[]];
  let used = 0;
  const space = measure(" ", "text", size).width;
  for (const word of wordsIn(runs)) {
    const wide = widthOf(word.runs, size, measure);
    if (used > 0 && used + space + wide > width) {
      lines.push([]);
      used = 0;
    }
    if (wide > width) {
      // An address, or a language without spaces: anywhere will do.
      for (const piece of piecesOf(word, width, size, measure)) {
        if (lines.at(-1)!.length > 0) lines.push([]);
        lines.at(-1)!.push(piece);
        used = widthOf(piece.runs, size, measure);
      }
    } else if (word.runs.length > 0) {
      lines.at(-1)!.push(word);
      used += (used > 0 ? space : 0) + wide;
    }
    if (word.isLast) {
      lines.push([]);
      used = 0;
    }
  }
  if (lines.at(-1)!.length === 0) lines.pop();
  // No short word left by itself on the last line.
  const [before, last] = lines.slice(-2);
  if (before && last?.length === 1 && before.length > 2 && !before.at(-1)!.isLast && widthOf(last[0]!.runs, size, measure) < width / 5) last.unshift(before.pop()!);
  return lines.map(joined);
}

function piecesOf({ runs, isLast }: Word, width: number, size: number, measure: Measure): Word[] {
  const pieces: Word[] = [];
  let piece: Run[] = [];
  let used = 0;
  for (const { text, face } of runs)
    for (const letter of text.match(/\P{M}\p{M}*/gu) ?? []) {
      const wide = measure(letter, face, size).width;
      if (used > 0 && used + wide > width) {
        pieces.push({ runs: piece, isLast: false });
        piece = [];
        used = 0;
      }
      piece.push({ text: letter, face });
      used += wide;
    }
  return [...pieces, { runs: joined([{ runs: piece, isLast }]), isLast }].map((word) => ({ ...word, runs: merged(word.runs) }));
}

/** Words with the spaces between them, in as few stretches as there are faces: letters are set by the ones beside them. */
function joined(words: readonly Word[]): Run[] {
  return merged(words.flatMap((word, index) => (index === 0 ? word.runs : [{ text: " ", face: words[index - 1]!.runs.at(-1)?.face ?? "text" }, ...word.runs])));
}

function merged(runs: readonly Run[]): Run[] {
  const out: Run[] = [];
  for (const run of runs) {
    const last = out.at(-1);
    if (last?.face === run.face) out[out.length - 1] = { text: last.text + run.text, face: run.face };
    else out.push(run);
  }
  return out;
}

/** The line with an ellipsis, and without the words that takes the place of. */
function endedEarly(runs: readonly Run[], width: number, size: number, measure: Measure): Run[] {
  const words = wordsIn(runs);
  for (;;) {
    const line = joined(words);
    const last = line.at(-1) ?? { text: "", face: "text" as const };
    const ended = [...line.slice(0, -1), { text: `${last.text.replace(/[\s.,;:!?…–—-]+$/, "")}…`, face: last.face }];
    if (words.length <= 1 || widthOf(ended, size, measure) <= width) return ended;
    words.pop();
  }
}

export interface LineStyle {
  readonly size: number;
  readonly width: number;
  readonly colour?: Colour;
  readonly leading?: number;
}

/** One line of text where it stands: stretches after each other, from the side it's read from. */
export function placed(runs: readonly Run[], x: number, y: number, { size, width, colour = "letters" }: LineStyle, rtl: boolean, measure: Measure): Part[] {
  let at = rtl ? x + width : x;
  const move = (by: number) => (at += rtl ? -by : by);
  return runs.map(({ text, face }) => {
    // Browsers don't agree on which side of the letters a space at an end belongs, so none is drawn.
    const said = text.trim();
    const space = (part: string) => (part ? measure(" ", face, size).width * part.length : 0);
    move(space(/^ */.exec(text)![0]));
    const wide = measure(said, face, size).width;
    const part: Part = { type: "text", text: said, x: rtl ? at - wide : at, y, face, size, colour, isRtl: rtl };
    move(wide + space(said ? / *$/.exec(text)![0] : ""));
    return part;
  });
}

/** The line the letters stand on, in a row of this height: capitals are in the middle of it. */
const standsOn = (height: number, size: number) => height / 2 + size * 0.35;

/** A paragraph as rows, one for each line. Its first two stay together, and its last two. */
export function paragraph(runs: readonly Run[], before: number, style: LineStyle, measure: Measure, keeps = false): Row[] {
  const rtl = isRtl(textOf(runs));
  const { size, width, leading = leadingFor(size) } = style;
  const height = size * leading;
  const lines = linesOf(runs, width, size, measure);
  return lines.map((line, index): Row => {
    const row = (said: readonly Run[]): Row => ({
      height,
      before: index === 0 ? before : 0,
      keeps: keeps || (lines.length > 1 && (index === 0 || index === lines.length - 2)),
      draw: (x, y) => placed(said, x, y + standsOn(height, size), style, rtl, measure),
    });
    return { ...row(line), cut: () => row(endedEarly(line, width, size, measure)) };
  });
}

export interface TextStyle {
  /** The face of what isn't marked. A note without a name is set bold. */
  readonly face?: Face;
  readonly size: number;
  readonly width: number;
  /** The tallest a photo between the words may be. 0 leaves photos out. */
  readonly photos: number;
  /** What the display typeface makes of letters: capitals, or what's typed. */
  readonly display: (text: string) => string;
  /** The width of a photo for its height, when its name doesn't say. */
  readonly shapeOf: (src: string) => number | null;
}

/** A text as rows: paragraphs, headings, lists, quotes, tables and photos. */
export function rowsOf(blocks: readonly Block[], style: TextStyle, measure: Measure): Row[] {
  const { size, width, display } = style;
  return blocks.flatMap((block): Row[] => {
    switch (block.type) {
      case "paragraph":
        return paragraph(runsOf(block.children, style.face), size * 0.8, { size, width }, measure);
      case "heading": {
        const isSmall = block.level === 4;
        const runs = isSmall ? runsOf(block.children, "strong") : [{ text: display(textOf(runsOf(block.children))), face: "display" as const }];
        return paragraph(runs, size * 1.3, { size: size * (isSmall ? 1.08 : block.level === 2 ? 1.6 : 1.35), width, leading: isSmall ? 1.3 : 1.06 }, measure, true);
      }
      case "list": {
        const marks = block.items.map((_, index) => (block.ordered ? `${block.start + index}.` : ""));
        const inset = block.ordered ? Math.max(...marks.map((mark) => measure(mark, "strong", size).width)) + size * 0.45 : size * 0.95;
        return block.items.flatMap((item, index) => listItem(rowsOf(item, { ...style, width: width - inset }, measure), marks[index]!, inset, index === 0 ? size * 0.7 : size * 0.32, isRtl(blockWords(item)), style, measure));
      }
      case "quote": {
        const inset = size * 0.95;
        const rtl = isRtl(blockWords(block.children));
        return rowsOf(block.children, { ...style, width: width - inset }, measure).map((row, index) => withBar(row, index === 0 ? size * 0.9 : row.before, index > 0, inset, rtl, style));
      }
      case "table":
        return tableRows([block.head, ...block.rows], style, measure);
      case "photos":
        return style.photos > 0 ? block.photos.map((photo): Row => photoRow(photo.src, style)) : [];
      case "code":
        return paragraph([{ text: block.text, face: "text" }], size * 0.8, { size: size * 0.9, width, colour: "quiet" }, measure);
      default:
        return [{ height: 3, before: size, draw: (x, y) => [{ type: "box", x: x + width / 2 - size * 1.5, y, width: size * 3, height: 3, colour: "line" }] }];
    }
  });
}

const blockWords = (blocks: readonly Block[]): string => blocks.map((block) => ("children" in block && block.type !== "quote" ? textOf(runsOf(block.children)) : "")).join(" ");

/** Moves a row over for the mark in front of it, or behind it when it's read from the right. */
const moved = (row: Row, by: number, rtl: boolean, more: (x: number, y: number) => readonly Part[] = () => []): Row => ({
  ...row,
  draw: (x, y) => [...more(x, y), ...row.draw(rtl ? x : x + by, y)],
  ...(row.cut ? { cut: () => moved(row.cut!(), by, rtl, more) } : {}),
});

function listItem(rows: readonly Row[], mark: string, inset: number, before: number, rtl: boolean, { size, width }: TextStyle, measure: Measure): Row[] {
  const dot = size * 0.26;
  return rows.map((row, index) => {
    if (index > 0) return moved(row, inset, rtl);
    const drawMark = (x: number, y: number): Part[] => {
      const line = y + standsOn(row.height, size);
      if (!mark) return [{ type: "box", x: rtl ? x + width - dot * 1.4 : x + dot * 0.4, y: line - size * 0.27 - dot / 2, width: dot, height: dot, colour: "mark", round: dot / 2 }];
      return [{ type: "text", text: mark, x: rtl ? x + width - measure(mark, "strong", size).width : x, y: line, face: "strong", size, colour: "mark", isRtl: rtl }];
    };
    return { ...moved(row, inset, rtl, drawMark), before };
  });
}

function withBar(row: Row, before: number, goesOn: boolean, inset: number, rtl: boolean, { size, width }: TextStyle): Row {
  const over = goesOn ? before : 0;
  const thick = Math.max(5, Math.round(size * 0.14));
  return { ...moved(row, inset, rtl, (x, y) => [{ type: "box", x: rtl ? x + width - thick : x, y: y - over, width: thick, height: row.height + over, colour: "mark" }]), before };
}

function photoRow(src: string, { size, width, photos, shapeOf }: TextStyle): Row {
  const known = photoSize(src);
  const shape = shapeOf(src) ?? (known ? known.width / known.height : 1.5);
  const height = Math.min(width / shape, photos);
  return { height, before: size, draw: (x, y) => [{ type: "photo", src, x, y, width, height, round: 18 }] };
}

/** A table in as much of the width as it needs, each column as wide as what's in it. */
function tableRows(rows: readonly (readonly (readonly Inline[])[])[], { size: around, width }: TextStyle, measure: Measure): Row[] {
  const size = around * 0.92;
  const gap = size * 0.9;
  const cells = rows.map((row, index) => row.map((cell) => runsOf(cell, index === 0 ? "strong" : "text")));
  const count = cells[0]?.length ?? 0;
  if (count === 0) return [];
  const rtl = isRtl(cells.flat().map(textOf).join(" "));
  const wanted = Array.from({ length: count }, (_, column) => Math.max(size, ...cells.map((row) => widthOf(row[column] ?? [], size, measure))));
  const room = width - gap * (count - 1);
  const total = wanted.reduce((sum, wide) => sum + wide, 0);
  // Room to spare is shared out. Too little is taken from the wide ones.
  const fair = room / count;
  const small = wanted.filter((wide) => wide <= fair);
  const left = room - small.reduce((sum, wide) => sum + wide, 0);
  const widths = total <= room ? wanted.map((wide) => wide + (room - total) / count) : wanted.map((wide) => (wide <= fair ? wide : (left * wide) / (total - small.reduce((sum, one) => sum + one, 0))));
  const padding = size * 0.42;
  return cells
    .filter((row) => row.some((cell) => cell.length > 0))
    .map((row, index, all) => {
      const set = row.map((cell, column) => paragraph(cell, 0, { size, width: widths[column]!, leading: 1.3 }, measure));
      const height = Math.max(...set.map((lines) => lines.reduce((sum, line) => sum + line.height, 0))) + padding * 2;
      return {
        height,
        before: index === 0 ? around * 0.8 : 0,
        keeps: index === 0 && all.length > 1,
        draw: (x, y) => {
          let at = rtl ? x + width : x;
          const parts: Part[] = set.flatMap((lines, column) => {
            if (rtl) at -= widths[column]!;
            const drawn = stacked(lines, at, y + padding);
            at += rtl ? -gap : widths[column]! + gap;
            return drawn;
          });
          return index < all.length - 1 ? [...parts, { type: "box", x, y: y + height - 1, width, height: index === 0 ? 4 : 2, colour: index === 0 ? "letters" : "line" }] : parts;
        },
      };
    });
}

/** How tall rows stand under each other. */
export const heightOf = (rows: readonly Row[]) => rows.reduce((sum, row, index) => sum + row.height + (index > 0 ? row.before : 0), 0);

/** Rows under each other, from `y` down. */
export function stacked(rows: readonly Row[], x: number, y: number): Part[] {
  let at = y;
  return rows.flatMap((row, index) => {
    if (index > 0) at += row.before;
    const parts = row.draw(x, at);
    at += row.height;
    return parts;
  });
}

/** As many rows as there's room for, and the others. Never a heading at the foot, or one line of a paragraph by itself. */
export function filled(rows: readonly Row[], room: number): readonly [here: readonly Row[], after: readonly Row[]] {
  let used = 0;
  let fits = 0;
  let whole = 0;
  for (const [index, row] of rows.entries()) {
    used += row.height + (index > 0 ? row.before : 0);
    if (used > room + 0.5) break;
    fits = index + 1;
    if (!row.keeps || fits === rows.length) whole = fits;
  }
  // What stays together is taller than a picture: it's cut anyway, or nothing would ever fit.
  const here = whole || Math.max(1, fits);
  return [rows.slice(0, here), rows.slice(here)];
}

/** The last row with an ellipsis: there's more than this. */
export const cutShort = (rows: readonly Row[]): readonly Row[] => rows.map((row, index) => (index === rows.length - 1 && row.cut ? row.cut() : row));
