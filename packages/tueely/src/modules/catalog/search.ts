// Searching the catalog the way people type: any case, with or without
// accents, "2.5 mm" or "2.5mm", "m²" or "m2", in any alphabet. Plain
// functions, so the till can search in the browser and the site on the
// server the same way.

// Lengths may be squared or cubed: mm2 is "square millimetres".
const UNITS = "(?:mm|cm|m|km)[23]?|kg|g|mg|l|ml|in|ft|v|w|kw|a|mah|gb|tb|pcs|pc";

/** Text as searching compares it: lowercase, no accents, numbers joined to their units. */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/\bsq\.?\s*(mm|cm|m)\b/g, "$12")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .replace(/(^|\s)\.+|\.+(?=\s|$)/g, " ")
    .replace(new RegExp(`(\\d)\\s+(${UNITS})\\b`, "g"), "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** The words of a search, as searching compares them. */
export function searchTerms(query: string): string[] {
  return normalizeForSearch(query).split(" ").filter(Boolean).slice(0, 8);
}

/** Whether every word of a search is somewhere in the texts. */
export function matchesSearch(texts: ReadonlyArray<string | null | undefined>, terms: readonly string[]): boolean {
  const haystack = normalizeForSearch(texts.filter(Boolean).join(" "));
  return terms.every((term) => haystack.includes(term));
}
