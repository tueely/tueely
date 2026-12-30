// Picks what was typed out of a list of pages, best first. The same for the
// pages the browser has and the things the server looks up.
import { searchable } from "../core/index.js";
import type { FoundPage } from "./find.js";

const plain = (text: string) => searchable(text).replace(/'/g, "");
const split = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** What was typed, as the words to look for. */
export function plainWords(typed: string): string[] {
  return split(plain(typed));
}

/** What a longer word has in common with others of its family: "regist" for "register" and "registration", "donat" for "donate". */
export function stemOf(word: string): string {
  return word.length < 6 ? word.replace(/(?<=.{3})s$/, "") : word.slice(0, Math.max(5, Math.ceil(word.length * 0.75)));
}

type Fit = 0 | 1 | 2 | 3;

/** How well the words fit a text: 0 for how it starts, 1 for how words in it start, 2 for words of the same family, 3 for a part of a word. */
function fit(text: string, words: readonly string[], whole: string): Fit | null {
  const all = plain(text);
  const parts = split(all);
  const every = (fits: (word: string, part: string) => boolean) => words.every((word) => parts.some((part) => fits(word, part)));
  if (every((word, part) => part.startsWith(word))) return all.startsWith(whole) ? 0 : 1;
  if (every((word, part) => part.startsWith(stemOf(word)))) return 2;
  // "order" finds "Reorder", but "hat" isn't looking for "what".
  return words.every((word) => word.length > 3 && all.includes(word)) ? 3 : null;
}

const KINDS: readonly FoundPage["kind"][] = ["menu", "tab", "site", "thing", "setting", "off"];

/**
 * The pages that have every word typed. First those it's the name of, then
 * those that are also called that, then the rest that mention it. A page
 * comes before a thing with the word in its name, unless it's the whole
 * name. Without anything typed, the menu.
 */
export function findPages<Page extends Pick<FoundPage, "kind" | "label" | "place" | "note" | "also">>(pages: readonly Page[], typed: string): Page[] {
  const words = plainWords(typed);
  if (words.length === 0) return pages.filter((page) => page.kind === "menu");
  const whole = plain(typed).trim();
  const rankOf = ({ kind, label, also, place, note }: Page): number | null => {
    const named = fit(label, words, whole);
    if (named !== null && named < 2) return kind === "thing" && plain(label) !== whole ? named + 1 : named;
    const known = fit(also, words, whole);
    if (known !== null && known < 2) return 1;
    if (named !== null || known === 2) return 3;
    const anywhere = fit(`${label} ${also} ${place} ${note ?? ""}`, words, whole);
    return anywhere !== null && anywhere < 3 ? 4 : null;
  };
  return pages
    .flatMap((page, index) => {
      const rank = rankOf(page);
      return rank === null ? [] : [{ page, order: [rank, KINDS.indexOf(page.kind), index] as const }];
    })
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2])
    .map(({ page }) => page);
}
