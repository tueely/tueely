/**
 * CSV files for spreadsheets: order history, sales. Excel opens them in the
 * right encoding because of the byte-order mark at the start.
 */

/**
 * Rows as a CSV file. A cell that a spreadsheet would run as a formula
 * (starting with =, +, -, @ or a tab) is written with a ' in front, so a
 * customer's name can't run code on the owner's computer. Numbers are left
 * as numbers.
 */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}

function cell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
