/**
 * How big words can be set in a box. A browser can't make a text as big as
 * its box by itself, and measuring it there would make the page jump. So it's
 * worked out from about how wide letters are, which is enough to know where
 * lines break. It errs on the small side, and a box should still be able to
 * grow a little.
 */

/** Marks over and under the letters need more room between the lines than ours do. */
export const isTall = (text: string): boolean => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text);

/** Whether it's read from the right: its first letter says so. */
export const isFromRight = (text: string): boolean => /^\P{L}*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u.test(text);

/** The width of a letter for the size it's set in, in a bold text typeface. */
function letterWidth(letter: string): number {
  if (/\p{M}/u.test(letter)) return 0;
  if (letter === " " || /[ijlI.,:;'’‘!|()[\]]/.test(letter)) return 0.3;
  if (/[ftr“”"\-–/]/.test(letter)) return 0.42;
  if (/[mwMW—@%]/.test(letter)) return 0.92;
  if (isTall(letter)) return 0.48;
  return /\p{Lu}/u.test(letter) ? 0.72 : 0.58;
}

/** A word longer than this, such as an address, is broken anyway. */
const LONGEST = 13;
const widthOf = (word: string) => Math.min(LONGEST, [...word].reduce((sum, letter) => sum + letterWidth(letter), 0));
const SPACE = letterWidth(" ");

/** The box, and how big or small the words may get in the same measure. */
export interface Fit {
  readonly width: number;
  readonly height: number;
  readonly most: number;
  readonly least: number;
  /** How far lines are from each other, for the size. */
  readonly leading?: number;
  /** And paragraphs, besides that. */
  readonly between?: number;
}

/** The size at which these paragraphs fill the box and no more. `least` when they don't fit at all. */
export function fitWords(paragraphs: readonly string[], { width, height, most, least, leading = 1.2, between = 0.6 }: Fit): number {
  const lines = paragraphs.flatMap((paragraph) => paragraph.split("\n")).map((line) => line.split(/\s+/).filter(Boolean).map(widthOf));
  const isEnough = (size: number) => {
    const room = width / size;
    let count = 0;
    for (const words of lines) {
      let used = 0;
      count++;
      for (const word of words) {
        if (used > 0 && used + SPACE + word > room) {
          count++;
          used = 0;
        }
        used += (used > 0 ? SPACE : 0) + word;
      }
    }
    return (count * leading + Math.max(0, paragraphs.length - 1) * between) * size <= height;
  };
  // Its longest word goes on a line too.
  let high = Math.max(least, Math.min(most, width / Math.max(0.1, ...lines.flat())));
  if (isEnough(high)) return high;
  let low = least;
  for (let step = 0; step < 8; step++) {
    const middle = (low + high) / 2;
    if (isEnough(middle)) low = middle;
    else high = middle;
  }
  return low;
}
