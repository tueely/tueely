// Files a page answers with: a spreadsheet to download.
import { toCsv } from "../core/index.js";

/** Rows as a spreadsheet the browser saves. Never kept in a cache: it's customers' details. */
export function csvFile(name: string, rows: Parameters<typeof toCsv>[0]): Response {
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
