// The sign: a line of display type fitted to the width of its box, the way
// a painter fits a shop's name to the board above the door. It's worked out
// from the letters' own widths, so in Tueely's typefaces it's right in the
// page the server sends, with no jump when it loads. In a site's own
// typeface that's a close guess, which the browser puts right.
import { useEffect, useRef, type CSSProperties } from "react";

// How far each letter of Bayon carries, in thousandths of its size.
// Other typefaces set wider or narrower: theme.css's --display-ratio says by how much.
const WIDTHS: Readonly<Record<string, number>> = {
  "0": 497, "1": 210, "2": 439, "3": 440, "4": 451, "5": 433, "6": 455, "7": 442, "8": 449, "9": 449,
  A: 427, B: 464, C: 453, D: 472, E: 420, F: 421, G: 450, H: 475, I: 210, J: 435, K: 469, L: 397, M: 537,
  N: 464, O: 457, P: 457, Q: 466, R: 482, S: 436, T: 400, U: 460, V: 433, W: 629, X: 404, Y: 401, Z: 414,
  " ": 260, "!": 203, "&": 497, "'": 212, "(": 326, ")": 326, ",": 203, "-": 303, ".": 203, "/": 299, ":": 203, "?": 435,
  // From bayon-accents.woff2.
  "¡": 203, "¿": 435, "‘": 203, "’": 203, "“": 359, "”": 359, "–": 463, "—": 775, "…": 608,
  Æ: 640, Œ: 684, Ø: 457, Đ: 472, Ð: 472, Ł: 397,
};
const OTHER = 470;
/** What the horn on Ơ and Ư adds. */
const HORN = 73;

// Pairs that sit closer than their widths add up to: "AT" by 60 thousandths, "LY" by 60.
const CLOSER: Readonly<Record<string, string>> = {
  A: "C20 G20 O20 Q20 T60 U20 V80 W70 Y70 '80",
  B: "A20 T20 V40 W30 X20 Y40 Z20",
  D: "A20 T20 V20 W20 X20 Y30",
  E: "V20 W20 Y20",
  F: "A70",
  G: "T20 V20 W20 Y20",
  K: "C20 G20 O20 Q20",
  L: "T70 V50 W50 Y60 '60",
  O: "A20 T20 V20 W20 X20 Y30",
  P: "A50 .120",
  Q: "A20 T20 V20 W20 X20 Y30",
  R: "C20 G20 O20 Q20 T20 U10 V30 W30 Y30",
  S: "A20 T20 V20 W20 X20 Y20",
  T: "A60 C20 G20 O20 Q20 .90",
  U: "A20",
  V: "A80 C20 G20 O20 Q20 .110",
  W: "A60 C20 G20 O20 Q20 .90",
  X: "C20 G20 O20 Q20 S10",
  Y: "A70 C30 G30 O30 Q30 S20 .80",
  "'": "A80",
};
const KERNING = new Map(Object.entries(CLOSER).flatMap(([first, pairs]) => pairs.split(" ").map((pair) => [first + pair[0], Number(pair.slice(1))] as const)));

/** How wide the text sets, in ems of Bayon. */
export function signWidth(text: string): number {
  let width = 0;
  let before = "";
  for (const letter of text.normalize("NFC").toUpperCase()) {
    // An accented letter is as wide as the plain one. It's in a file of its own, so it isn't pulled closer to the next.
    const [plain = letter, ...marks] = letter.normalize("NFD");
    width += (WIDTHS[plain] ?? OTHER) + (marks.includes("\u031b") ? HORN : 0);
    if (marks.length === 0) width -= KERNING.get(before + plain) ?? 0;
    before = marks.length === 0 ? plain : "";
  }
  return width / 1000;
}

/**
 * The text in one to `max` lines, broken between words so the letters come
 * out as big as they can without the sign standing taller than `tallest`
 * times its width.
 */
export function signLines(text: string, { max = 3, tallest = 0.4 }: { max?: number; tallest?: number } = {}): string[] {
  const words = text.trim().split(/\s+/);
  let best = [words.join(" ")];
  let bestSize = 0;
  const tryLines = (from: number, left: number, lines: string[]) => {
    if (left === 1 || from >= words.length) {
      const all = from < words.length ? [...lines, words.slice(from).join(" ")] : lines;
      const size = Math.min(1 / Math.max(...all.map(signWidth)), tallest / (all.length * 0.86));
      if (size > bestSize + 1e-6) {
        bestSize = size;
        best = all;
      }
      return;
    }
    for (let to = from + 1; to <= words.length; to++) tryLines(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
  };
  // A name of twenty words is a sentence: one line, as the caller gave it.
  if (words.length <= 12) for (let count = 1; count <= Math.min(max, words.length); count++) tryLines(0, count, []);
  return best;
}

export interface SignProps {
  readonly text: string;
  /** The most lines it may take, on a phone and on wider screens. Default 3 and 1. */
  readonly lines?: { readonly phone?: number; readonly wide?: number };
  /** How tall it may stand on a wide screen, as a share of its width. Default 0.42. */
  readonly tallest?: number;
  /** Raise the lines into place when the page opens. */
  readonly raise?: boolean;
  readonly className?: string;
}

/**
 * The sign itself. It's decoration to a screen reader: put the same words in
 * a heading, or use it inside one, where the plain text is read once.
 */
export function Sign({ text, lines, tallest = 0.42, raise = false, className }: SignProps) {
  const phone = signLines(text, { max: lines?.phone ?? 3, tallest: 1.1 });
  const wide = signLines(text, { max: lines?.wide ?? 1, tallest });
  const same = phone.join("\n") === wide.join("\n");
  return (
    <span className={`block ${className ?? ""}`}>
      <span className="sr-only">{text}</span>
      <SignBoard lines={wide} raise={raise} className={same ? "block" : "hidden sm:block"} />
      {same ? null : <SignBoard lines={phone} raise={raise} className="block sm:hidden" />}
    </span>
  );
}

/** Each line's width as --sign-em: every line fills the board, but none is more than half again as big as the smallest. */
function lineSizes(widths: readonly number[]): string[] {
  const widest = Math.max(...widths);
  return widths.map((width) => Math.max(width, widest / 1.5).toFixed(3));
}

/**
 * Measures the lines once they're showing in the site's typeface, and sets
 * them again when they're off by more than a hair. In Bayon they never are.
 */
function useTrueSizes(text: string) {
  const board = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = board.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const lines = [...box.children] as HTMLElement[];
      const ratio = Number(getComputedStyle(box).getPropertyValue("--display-ratio")) || 1;
      const range = document.createRange();
      const widths = lines.map((line) => {
        range.selectNodeContents(line.firstElementChild ?? line);
        return range.getBoundingClientRect().width / Number.parseFloat(getComputedStyle(line).fontSize) / ratio;
      });
      if (!widths.every((width) => width > 0)) return;
      lineSizes(widths).forEach((size, index) => {
        const line = lines[index]!;
        const now = Number(line.style.getPropertyValue("--sign-em"));
        if (Math.abs(Number(size) / now - 1) > 0.015) line.style.setProperty("--sign-em", size);
      });
    };
    // The board for the other screen size has no width until the window changes to it.
    const observer = new ResizeObserver(() => {
      if (box.clientWidth === 0) return;
      observer.disconnect();
      void document.fonts.ready.then(fit);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [text]);
  return board;
}

function SignBoard({ lines, raise, className }: { lines: readonly string[]; raise: boolean; className: string }) {
  const sizes = lineSizes(lines.map(signWidth));
  const board = useTrueSizes(lines.join("\n"));
  return (
    <span ref={board} aria-hidden="true" className={`sign-box ${className}`}>
      {lines.map((line, index) => (
        // The line's own box hides it while it rises, and has room for accents over and under the letters.
        <span key={index} className="sign-line -mb-[0.18em] -mt-[0.3em] overflow-hidden pb-[0.18em] pt-[0.3em]" style={{ "--sign-em": sizes[index] } as CSSProperties}>
          <span className={`block ${raise ? "tueely-raise" : ""}`} style={raise ? ({ "--raise-delay": `${index * 90}ms` } as CSSProperties) : undefined}>
            {line}
          </span>
        </span>
      ))}
    </span>
  );
}
