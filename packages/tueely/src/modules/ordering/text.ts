// Problems and amounts in the site's words, for loaders and actions.
import { formatTime, type ResolvedSite } from "../../core/index.js";
import { formatPrice } from "../../ui/index.js";
import type { Problem } from "./orders.js";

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

/** A moment on the site's clock: "Today 6:45 pm", "Tomorrow 9:00 am", "Fri 24 Dec, 12:30 pm". */
export function whenText(site: ResolvedSite, instant: number | string, now = Date.now()): string {
  const { locale, timezone } = site.site;
  const at = typeof instant === "string" ? Date.parse(instant) : instant;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  const time = new Intl.DateTimeFormat(locale, { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(at);
  const date = day.format(at);
  if (date === day.format(now)) return `${site.t("ordering.checkout.today")} ${time}`;
  if (date === day.format(now + 86_400_000)) return `${site.t("ordering.checkout.tomorrow")} ${time}`;
  return new Intl.DateTimeFormat(locale, { timeZone: timezone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at);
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
