/**
 * Lists that are stored as JSON in one column, such as a page's sections or
 * the times of a class. Whatever comes back, from the database or from a
 * browser, goes through here field by field, so that nothing odd gets any
 * further. Plain functions: the admin's editors use them too.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Stored or sent JSON as a value. Null when it isn't JSON. */
export function parseJson(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Text, trimmed and cut to a length. Empty for anything else. */
export function readText(value: unknown, limit: number): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

/** An address people can be sent to: a path on the site, or a full https address. Empty for anything else. */
export function readAddress(value: unknown): string {
  const text = readText(value, 500);
  return /^(\/(?![/\\])|https:\/\/)[^\s"'<>\\]*$/.test(text) ? text : "";
}

/** The rows of a list that make sense, each with an ID of its own. `read` gives null for one that doesn't. */
export function readRows<Row>(value: unknown, most: number, read: (row: Record<string, unknown>, id: string) => Row | null): Row[] {
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const [index, entry] of (Array.isArray(value) ? value : []).entries()) {
    if (rows.length === most) break;
    if (!isRecord(entry)) continue;
    const given = typeof entry.id === "string" && /^[a-z0-9]{1,24}$/.test(entry.id) && !seen.has(entry.id) ? entry.id : `r${index + 1}x${seen.size}`;
    const row = read(entry, given);
    if (row === null) continue;
    seen.add(given);
    rows.push(row);
  }
  return rows;
}
