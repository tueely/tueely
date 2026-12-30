// Problems and amounts in the site's words, for loaders and actions.
import { addDays, dateFormat, formatTime, keepTogether, localDate, postalLines, type ResolvedSite } from "../../core/index.js";
import { formatPrice } from "../../ui/index.js";
import type { Order, Problem } from "./orders.js";

const MONEY = new Set(["amount", "fee", "total"]);
const TIMES = new Set(["from", "until"]);

/** A problem's message: amounts as money, times on the site's clock. */
export function problemText(site: ResolvedSite, problem: Problem): string {
  const { currency, locale } = site.site;
  const values: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(problem.values ?? {})) {
    if (MONEY.has(name) && typeof value === "number") values[name] = formatPrice(value, currency, locale);
    else if (TIMES.has(name) && typeof value === "string") values[name] = formatTime(value, locale);
    else values[name] = value;
  }
  return site.t(problem.key, values);
}

/** The time of a moment on the site's clock: "6:45 pm". */
const clockText = ({ site: { locale, timezone } }: ResolvedSite, at: number): string =>
  keepTogether(dateFormat(locale, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(at));

/** A moment on the site's clock: "Today 6:45 pm", "Tomorrow 9:00 am", "Fri 24 Dec, 12:30 pm". */
export function whenText(site: ResolvedSite, instant: number | string, now = Date.now()): string {
  return momentText(site, instant, now, (word) => word);
}

/** The same moment after another word: "Ordered today 6:45 pm". */
export function sinceText(site: ResolvedSite, instant: number | string, now = Date.now()): string {
  return momentText(site, instant, now, (word) => word.charAt(0).toLocaleLowerCase(site.site.locale) + word.slice(1));
}

function momentText(site: ResolvedSite, instant: number | string, now: number, write: (word: string) => string): string {
  const { locale, timezone } = site.site;
  const at = typeof instant === "string" ? Date.parse(instant) : instant;
  const time = clockText(site, at);
  const date = localDate(at, timezone);
  const today = localDate(now, timezone);
  if (date === today) return `${write(site.t("ordering.checkout.today"))} ${time}`;
  if (date === addDays(today, 1)) return `${write(site.t("ordering.checkout.tomorrow"))} ${time}`;
  return keepTogether(dateFormat(locale, { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at));
}

/** The same moment after "around": "6:45 pm" today, "9:00 am tomorrow", "Fri 24 Dec, 12:30 pm". */
export function aroundText(site: ResolvedSite, instant: number | string, now = Date.now()): string {
  const { timezone } = site.site;
  const at = typeof instant === "string" ? Date.parse(instant) : instant;
  const time = clockText(site, at);
  const date = localDate(at, timezone);
  const today = localDate(now, timezone);
  if (date === today) return time;
  if (date === addDays(today, 1)) return site.t("ordering.order.tomorrowAt", { time });
  return whenText(site, at, now);
}

/** When an order is due, for the kitchen: "Due 6:30 p.m.", "For 7:15 p.m." when a time was asked for, and "Tomorrow 12:00 p.m.". */
export function dueText(site: ResolvedSite, order: { readonly promisedAt: string; readonly scheduledFor: string | null }, now = Date.now()): string {
  const { timezone } = site.site;
  const at = Date.parse(order.promisedAt);
  if (localDate(at, timezone) !== localDate(now, timezone)) return whenText(site, at, now);
  const time = clockText(site, at);
  return site.t(order.scheduledFor ? "ordering.board.for" : "ordering.board.due", { time });
}

/** Where an order has got to, for staff. A parcel is being packed, and then it's sent. */
export function statusText(site: ResolvedSite, { status, fulfillment }: Pick<Order, "status" | "fulfillment">): string {
  return site.t(fulfillment === "shipping" && (status === "accepted" || status === "completed") ? `ordering.status.${status}.shipping` : `ordering.status.${status}`);
}

/** The same, for whoever ordered: "Picked up", "Delivered" or "Sent" at the end. */
export function customerStatusText(site: ResolvedSite, { status, fulfillment }: Pick<Order, "status" | "fulfillment">): string {
  if (status === "completed") return site.t(`ordering.customerStatus.completed.${fulfillment}`);
  return site.t(fulfillment === "shipping" && status === "accepted" ? "ordering.customerStatus.accepted.shipping" : `ordering.customerStatus.${status}`);
}

/** Where a delivery or a parcel goes, on one line, or a line each. null for an order that's collected. */
export function addressText(site: ResolvedSite, order: Pick<Order, "fulfillment" | "address" | "addressDetails" | "shipping">, between = ", "): string | null {
  if (order.fulfillment !== "delivery" && order.fulfillment !== "shipping") return null;
  const parts = order.shipping?.to ? postalLines(order.shipping.to, { locale: site.site.locale, home: site.site.contact?.address?.country }) : [order.address, order.addressDetails];
  return parts.filter(Boolean).join(between) || null;
}

/** How a parcel goes: "Standard, 3 to 7 working days". */
export function shippingText({ shipping }: Pick<Order, "shipping">): string | null {
  return shipping ? [shipping.method, shipping.takes].filter(Boolean).join(", ") : null;
}

/** How the customer chose to pay. Paying in person reads differently for a delivery. */
export function paymentText(site: ResolvedSite, order: { readonly paymentMethod: string; readonly fulfillment: string }): string {
  return order.paymentMethod === "in_store" && order.fulfillment === "delivery" ? site.t("ordering.payment.atDoor") : site.t(`ordering.payment.${order.paymentMethod}`);
}

/** Directions to an order's address in Google Maps: to its map point when known, else a search for the address. */
export function directionsUrl(order: { readonly address: string | null; readonly latitude: number | null; readonly longitude: number | null }): string | null {
  if (order.latitude !== null && order.longitude !== null) return `https://www.google.com/maps/dir/?api=1&destination=${order.latitude},${order.longitude}`;
  return order.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}` : null;
}
