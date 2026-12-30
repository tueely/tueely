// Apostrophes. A keyboard has the straight one of a typewriter, and a phone
// the curly one that belongs in a text. Pages show the curly one either way.

/** "Nonna's" as a book would print it: "Nonna’s". Quotes, feet and inches stay as they're typed. */
export function curlyApostrophes(text: string): string {
  if (!text.includes("'")) return text;
  // After a letter, a number or a word that's filled in, and before a letter: "isn't", "1990's", "{name}'s".
  const inside = text.replace(/([\p{L}\p{N}}])'(?=\p{L})/gu, "$1’");
  // After a word: "the owners' page". Unless it closes a quote that was opened before it.
  return /(?:^|[\s([])'/.test(inside) ? inside : inside.replace(/(\p{L})'(?!\p{L})/gu, "$1’");
}
