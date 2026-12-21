// The order history as a spreadsheet: the same filters as the page.
import type { LoaderFunctionArgs } from "react-router";
import { currencyDigits, localDate } from "../../../core/index.js";
import { getTueely, requireStaff } from "../../../server/index.js";
import { historyFilter, ordersCsv, readHistoryQuery } from "../history.js";
import { listOrders, orderingConfig } from "../server.js";

export async function loader({ context, request }: LoaderFunctionArgs) {
  await requireStaff(context, request, "ordering.history");
  const tueely = getTueely(context);
  const { db, site } = tueely;
  const query = readHistoryQuery(new URL(request.url));
  const [orders, config] = await Promise.all([listOrders(db, historyFilter(query, site.site.timezone, 1000)), orderingConfig(tueely)]);
  const csv = ordersCsv(site, orders, { digits: currencyDigits(site.site.currency), taxLabel: config.taxLabel });
  const name = `orders-${query.range}-${localDate(Date.now(), site.site.timezone)}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
