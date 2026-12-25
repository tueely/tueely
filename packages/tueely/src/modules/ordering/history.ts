// The order history's filters, read from the page's address, for the page
// and its spreadsheet download alike.
import { addDays, dateFormat, localDate, toCsv, zonedTime, type ResolvedSite } from "../../core/index.js";
import type { OrderFilter, OrderWithLines } from "./orders.js";
import { trackingText } from "./shipping.js";
import { addressText, paymentText, shippingText, statusText } from "./text.js";

export const RANGES = ["today", "yesterday", "7d", "30d", "90d", "all"] as const;
export type Range = (typeof RANGES)[number];
const STATUSES = ["all", "sales", "refunded", "pending_payment", "new", "accepted", "ready", "out_for_delivery", "completed", "cancelled", "expired"] as const;

export interface HistoryQuery {
  readonly range: Range;
  readonly status: string;
  readonly channel: "" | "online" | "counter";
  readonly search: string;
}

export function readHistoryQuery(url: URL): HistoryQuery {
  const range = url.searchParams.get("range");
  const status = url.searchParams.get("status");
  const channel = url.searchParams.get("channel");
  return {
    range: (RANGES as readonly string[]).includes(range ?? "") ? (range as Range) : "7d",
    status: (STATUSES as readonly string[]).includes(status ?? "") ? (status as string) : "all",
    channel: channel === "online" || channel === "counter" ? channel : "",
    search: (url.searchParams.get("q") ?? "").slice(0, 60),
  };
}

export function historyStatuses(): readonly string[] {
  return STATUSES;
}

/** The filter for a query, with its dates as the business's calendar days. */
export function historyFilter(query: HistoryQuery, timeZone: string, limit: number, at = Date.now()): OrderFilter {
  const today = localDate(at, timeZone);
  const start = (date: string) => new Date(zonedTime(date, 0, timeZone)).toISOString();
  const days: Record<Range, [string | undefined, string | undefined]> = {
    today: [start(today), undefined],
    yesterday: [start(addDays(today, -1)), start(today)],
    "7d": [start(addDays(today, -6)), undefined],
    "30d": [start(addDays(today, -29)), undefined],
    "90d": [start(addDays(today, -89)), undefined],
    all: [undefined, undefined],
  };
  const [from, to] = days[query.range];
  return {
    status: query.status,
    ...(query.channel ? { channel: query.channel } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    search: query.search,
    includeTests: query.status === "all",
    limit,
  };
}

/** Orders as a spreadsheet, one row per order. Money as plain numbers in the currency. */
export function ordersCsv(site: ResolvedSite, orders: readonly OrderWithLines[], { digits, taxLabel }: { digits: number; taxLabel: string }): string {
  const { timezone } = site.site;
  const when = dateFormat("sv-SE", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const amount = (minor: number) => Number((minor / 10 ** digits).toFixed(digits));
  // Only where orders are sent: what a courier's website asks for, to bring over in one go.
  const isSending = site.hasRoute("ordering.shipping");
  const header = [
    site.t("ordering.history.when"),
    site.t("ordering.history.order"),
    site.t("ordering.history.receipt"),
    site.t("ordering.history.channel"),
    site.t("ordering.history.status"),
    site.t("ordering.history.how"),
    site.t("ordering.history.customer"),
    site.t("ordering.field.phone"),
    site.t("ordering.field.email"),
    site.t("ordering.history.items"),
    site.t("ordering.totals.subtotal"),
    site.t("ordering.totals.discount"),
    site.t("ordering.totals.delivery"),
    taxLabel,
    site.t("ordering.totals.tip"),
    site.t("ordering.totals.total"),
    site.t("ordering.totals.paid"),
    site.t("ordering.totals.refunded"),
    site.t("ordering.field.payment"),
    site.t("ordering.field.staff"),
    site.t("ordering.board.test"),
    ...(isSending ? [site.t("ordering.field.address"), site.t("ordering.order.sendBy"), site.t("ordering.tracking.number")] : []),
  ];
  const rows = orders.map((order) => [
    when.format(new Date(order.createdAt)),
    order.code,
    order.receiptNo ?? "",
    site.t(`ordering.history.channel.${order.channel}`),
    statusText(site, order),
    site.t(`ordering.fulfillment.${order.fulfillment}`),
    order.customerName,
    order.customerPhone ?? "",
    order.customerEmail ?? "",
    order.lines.map((line) => `${line.quantity} × ${line.name}${line.options.length ? ` (${line.options.map((option) => option.name).join(", ")})` : ""}`).join("; "),
    amount(order.subtotalMinor),
    amount(order.discountMinor),
    amount(order.deliveryMinor),
    amount(order.taxMinor),
    amount(order.tipMinor),
    amount(order.totalMinor),
    amount(order.paidMinor),
    amount(order.refundedMinor),
    paymentText(site, order),
    order.staffLabel ?? "",
    order.isTest ? site.t("ordering.board.test") : "",
    ...(isSending ? [addressText(site, order) ?? "", shippingText(order) ?? "", trackingText(order.tracking)] : []),
  ]);
  return toCsv([header, ...rows]);
}
