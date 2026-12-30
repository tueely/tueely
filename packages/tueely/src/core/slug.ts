/**
 * The words of a name as part of an address: slugify("Crème brûlée & Tea")
 * gives "creme-brulee-tea". Accents become plain letters; anything else that
 * isn't a letter or digit becomes a hyphen. Empty when nothing is left.
 */
export function slugify(text: string, maxLength = 60): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/, "");
}

/** Text to look for something in, or to look for: without accents, capitals and curly apostrophes, so "nonna's creme" finds "Nonna’s Crème". */
export function searchable(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[‘’ʼ]/g, "'").toLowerCase();
}
