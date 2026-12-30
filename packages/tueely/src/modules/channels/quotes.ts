/**
 * What a quote or a reminder says, taken apart to be set on a card: who's
 * heard, the words themselves, and where they're from. People write them in
 * a few ways:
 *
 *   Nadia said:                     The first loaf is for you.
 *   "The first loaf is for you."    — Nadia, The Baker's Notes
 *   [The Baker's Notes, p. 12]
 *
 * Not a word is changed, and they stay in the order they came in. Only what
 * isn't part of it is left out: a row of ornaments, and the address of the
 * channel under every post.
 */
import { markdownText } from "../../core/index.js";
import { isFromRight } from "./fit.js";

export interface Quote {
  /** What comes before the words: "Nadia said:". Plain text, and so is `by`. */
  readonly lead: string;
  /** In markdown. */
  readonly words: string;
  /** Who said it, or where it's written, from under the words. */
  readonly by: string;
}

/** Longer than this, it's more than who's heard. */
const LONGEST_LEAD = 280;
const LONGEST_BY = 180;

const OPENS = "“„«‹\"";
const CLOSES = "”“»›\"";
/** A line with nothing to read on it: stars, flowers, a row of dashes. */
const isOrnament = (line: string) => line.trim() !== "" && !/[\p{L}\p{N}]/u.test(line);
/** Where else to find the channel. Every post of some has it at the end. */
const isAddress = (line: string) => line.length < 200 && /(?:^|[^\w])(?:t\.me|telegram\.me|chat\.whatsapp\.com|whatsapp\.com\/channel)\/\S/i.test(line);
const isHandle = (line: string) => /^\W*@\w{4,40}\W*$/.test(line);

const BOOK = /^[\s>*_]*[\u{1F4D2}-\u{1F4DA}\u{1F4D6}\u{1F516}\u{1F58A}\u{1F58B}\u270D\u270F\u{1F4DD}]/u;
const DASH = /^(?:\\?[-–—―~]|ـ)+\s*(?=\p{L})/u;
const BRACKETED = /^[[(【]([^[\]()【】]{2,}(?:\([^()]*\)[^[\]()【】]*)?)[\])】]$/;
/** A dash before a name makes it the beginning of a list, in Markdown and by the time it's here from Telegram. */
const ITEM = /^\s*[-*+]\s+(?=\S)/;
const SOURCE = /^(?:source|reference|ref|taken from|from the book|المصدر|المرجع|رواه|أخرجه)(?=[\s:.])/i;

/** Whether the list under the words is who said them, and the book. Three things are a list, and so is what comes after a colon. */
function areNames(lines: readonly string[]): boolean {
  const said = lines.filter((line) => line.trim());
  let above = said.length - 1;
  while (above >= 0 && ITEM.test(said[above]!)) above--;
  const names = said.length - 1 - above;
  return names > 0 && names < 3 && above >= 0 && !/[:،,]$/.test(markdownText(said[above]!).trim());
}

/** What a line under the words says about where they're from, or null when it's more of them. */
function sourceIn(line: string, isName = false): string | null {
  const said = markdownText(line).trim();
  if (!said || said.length > LONGEST_BY) return null;
  // A full stop after the bracket is only the end of the post.
  const bare = said.replace(/^[^\p{L}\p{N}[(【–—―~-]+/u, "").replace(/(?<=[\])】])[.\s]+$/, "");
  const bracketed = BRACKETED.exec(bare)?.[1];
  if (bracketed) return bracketed.trim();
  if (DASH.test(bare)) return bare.replace(DASH, "").trim();
  if (isName && ITEM.test(line)) return bare.trim();
  return BOOK.test(line) || SOURCE.test(bare) ? bare.trim() : null;
}

/**
 * What stands over a post can be the quote itself, and no title: it's in
 * quotation marks, or in another script than what's under it, or there's only
 * who said it under it. Then it's the first of the words.
 */
export function joinTitle<Post extends { readonly title: string; readonly text: string }>(post: Post): Post {
  const title = post.title.trim();
  if (!title) return post;
  const under = post.text.split("\n").filter((line) => line.trim() && !isOrnament(line) && !isAddress(line));
  const isWords = OPENS.includes(title.charAt(0)) || isFromRight(title) !== isFromRight(post.text) || under.every((line) => sourceIn(line, true) !== null);
  return isWords ? { ...post, title: "", text: [title.replace(/[\\*_`[\]]/g, "\\$&"), post.text].filter(Boolean).join("\n\n") } : post;
}

/** `title` is what stood over it in bold. */
export function readQuote(post: { readonly title?: string; readonly text: string }): Quote {
  const { title, text } = joinTitle({ title: post.title ?? "", text: post.text });
  // Markdown has two ways to end a line, and all of this is a quote already.
  const lines = text
    .replace(/\\\n/g, "  \n")
    .replace(/^ {0,3}>[^\S\n]?/gm, "")
    .split("\n")
    .filter((line) => !isOrnament(line));
  const last = () => {
    while (lines.length > 0 && lines.at(-1)!.trim() === "") lines.pop();
    return lines.at(-1) ?? "";
  };
  while (lines.length > 1 && (isAddress(last()) || isHandle(markdownText(last())))) lines.pop();

  // A name and a book can have a line each.
  last();
  const named = areNames(lines);
  const from: string[] = [];
  while (from.length < 2 && lines.length > 1) {
    const source = sourceIn(last(), named);
    if (!source) break;
    from.unshift(source);
    lines.pop();
  }
  last();
  // The end of a line break that has nothing after it any more.
  let words = lines.join("\n").replace(/^\s*\n/, "").replace(/(?:\\| {2,})$/, "").trim();
  if (from.length === 0) {
    // Right behind the last mark, on the same line.
    const [end, , behind] = new RegExp(`([${CLOSES}][.,]?)[\\s*_]*((?:\\\\?[-–—―]\\s*\\p{L}|\\\\?[[(【])[^\\n${OPENS}${CLOSES}]{1,${LONGEST_BY}})$`, "u").exec(words) ?? [];
    const source = behind ? sourceIn(behind) : null;
    if (end && source) {
      from.push(source);
      words = words.slice(0, words.length - end.length) + end.slice(0, end.length - behind!.length).replace(/[\s*_]+$/, "");
    }
  }

  let lead = title.trim();
  const [first = "", ...rest] = words.split("\n");
  const over = markdownText(first).trim();
  if (rest.some((line) => line.trim()) && over.length <= LONGEST_LEAD && /[:،,]$/.test(over)) {
    lead = [lead, over].filter(Boolean).join("\n");
    words = rest.join("\n").trim();
  } else {
    // "Nadia said, “…”": the words begin with the mark, and end with one.
    const at = first.search(new RegExp(`(?<=[:،,]\\s*)[${OPENS}]`, "u"));
    const before = markdownText(first.slice(0, Math.max(0, at))).trim();
    if (before.length > 2 && before.length <= LONGEST_LEAD && new RegExp(`[${CLOSES}][.,]?$`, "u").test(markdownText(words).trim())) {
      lead = [lead, before].filter(Boolean).join("\n");
      words = words.slice(at);
    }
  }
  return { lead, words, by: from.join("\n") };
}

/** How many letters a card has to find room for: the words are the big ones. */
export const quoteLength = ({ lead, words, by }: Quote): number => markdownText(words).length + Math.round((lead.length + by.length) * 0.45);

/**
 * One that was typed or pasted into a field, as it was written: each line stays
 * a line of its own, and stars around words make them bold, as on WhatsApp.
 */
export function asWritten(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+$/gm, "")
    .trim()
    .replace(/(?<![*\p{L}\p{N}\\])\*(?![\s*])([^*\n]*[^\s*])\*(?![*\p{L}\p{N}])/gu, "**$1**")
    .replace(/(?<=[^\n])\n(?=[^\n])/g, "  \n");
}

/** Thanks and greetings are shorter than this, in letters. */
const A_WORD = 32;
const HOUR = /\b\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\b|o['’]?clock)|\b\d{1,2}:\d{2}\b|الساعة/i;
const LINK = /https?:\/\//i;

/**
 * Whether a message reads like something to pass on. In a group people also
 * say thanks, send links and tell others when to come. Those aren't for a wall.
 */
export function isToPassOn(message: { readonly title?: string; readonly text: string }, hasPhoto: boolean): boolean {
  const { lead, words, by } = readQuote(message);
  const said = markdownText([lead, words].filter(Boolean).join("\n")).trim();
  if (by || OPENS.includes(markdownText(words).charAt(0) || " ")) return true;
  if (!said) return hasPhoto;
  return (hasPhoto || said.length >= A_WORD) && !LINK.test(words) && !HOUR.test(said);
}
