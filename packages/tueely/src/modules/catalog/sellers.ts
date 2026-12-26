// Other shops that sell an item: a name and the address of its page there.
// Kept as JSON on the item, and read with the same care wherever it comes from.
import { isRecord, parseJson, readAddress, readRows, readText } from "../../core/index.js";

export interface Seller {
  readonly id: string;
  readonly name: string;
  /** Its page there: "https://example.com/the-blue-book". */
  readonly url: string;
}

export const MOST_SELLERS = 8;

/** The shops in a stored or sent list that have a name and a whole address. */
export function readSellers(json: string | null): Seller[] {
  return readRows(parseJson(json ?? "[]"), MOST_SELLERS, (row, id) => {
    const seller = { id, name: readText(row.name, 80), url: address(row.url) };
    return seller.name && seller.url ? seller : null;
  });
}

/** Whether someone started a shop in the list and left it half done, or with an address that isn't one. */
export function hasHalfSeller(json: string): boolean {
  const rows = parseJson(json);
  return (Array.isArray(rows) ? rows : []).some((row) => {
    if (!isRecord(row)) return false;
    const typed = [readText(row.name, 80), readText(row.url, 500)];
    return typed.some(Boolean) && !(typed[0] && address(row.url));
  });
}

/** Another site's address. One of our own pages isn't another shop. */
function address(value: unknown): string {
  const url = readAddress(value);
  return url.startsWith("https://") ? url : "";
}
