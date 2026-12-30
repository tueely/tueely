// POST /api/cart: prices the browser's cart for the checkout page, with the
// delivery fee or the ways to send it, tax, tip, the times it can be ready,
// and anything wrong. Nothing is saved. The order is priced again when it's
// placed.
import type { ActionFunctionArgs } from "react-router";
import { addDays, dateFormat, formatDate, keepTogether, localDate, readText } from "../../../core/index.js";
import { clientIp, getTueely, overLimit } from "../../../server/index.js";
import { formatPrice } from "../../../ui/index.js";
import { aroundText, asap, buildSlots, computeTotals, dependsOnRegion, orderingConfig, priceCart, problemText, quoteDelivery, quoteShipping, readCartInput, shippingFee, type Totals } from "../server.js";

/** What the checkout page gets back. */
export interface CartPricing {
  readonly ok: boolean;
  readonly problem: string | null;
  /** The item to do something about, such as one that's sold out, or that can't be sent. */
  readonly problemItem: string | null;
  readonly lines: ReadonlyArray<{ itemId: string; name: string; unitPriceMinor: number; quantity: number; options: readonly string[]; notes: string | null }>;
  readonly totals: Totals;
  readonly delivery: { readonly ok: true; readonly label: string; readonly km: number } | { readonly ok: false; readonly message: string } | null;
  /** For an order that's sent, once it's known where to: the ways offered there, and which of them the total counts. */
  readonly shipping: { readonly ok: true; readonly chosen: string; readonly rates: ReadonlyArray<{ readonly id: string; readonly name: string; readonly takes: string; readonly price: string }> } | { readonly ok: false; readonly message: string } | null;
  readonly asap: { readonly ok: boolean; readonly text: string };
  readonly days: ReadonlyArray<{ readonly date: string; readonly label: string; readonly times: ReadonlyArray<{ readonly value: string; readonly label: string }> }>;
  readonly minimum: string | null;
  readonly deliveryMinimum: string | null;
}

export async function loader() {
  return new Response("Use POST.", { status: 405, headers: { Allow: "POST" } });
}

export async function action({ context, request }: ActionFunctionArgs) {
  if (request.method !== "POST") return new Response("Use POST.", { status: 405, headers: { Allow: "POST" } });
  const tueely = getTueely(context);
  const { db, site } = tueely;
  let body: Record<string, unknown>;
  try {
    const parsed = (await request.json()) as unknown;
    body = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return Response.json({ ok: false, problem: site.t("ordering.problem.tryAgain") }, { status: 400 });
  }
  const config = await orderingConfig(tueely);
  const lines = readCartInput(body.lines);
  const isDelivery = body.fulfillment === "delivery" && config.delivery;
  const plan = body.fulfillment === "shipping" ? config.shipping : null;
  const now = Date.now();
  const origin = new URL(request.url).origin;

  const cart = await priceCart(db, lines);
  let delivery: { ok: true; label: string; km: number } | { ok: false; message: string } | null = null;
  let distanceKm: number | null = null;
  const address = typeof body.address === "string" ? body.address.trim() : "";
  if (isDelivery && address) {
    if (await overLimit(db, { bucket: "ordering.address", key: clientIp(request), limit: 60, windowMinutes: 15 })) {
      delivery = { ok: false, message: site.t("ordering.delivery.lookupFailed") };
    } else {
      const quote = await quoteDelivery(tueely, config, address, origin);
      if (quote.ok) {
        distanceKm = quote.distanceKm;
        delivery = { ok: true, label: quote.label, km: quote.distanceKm };
      } else {
        delivery = { ok: false, message: problemText(site, { key: `ordering.delivery.${quote.problem}`, values: { km: quote.distanceKm?.toFixed(1) ?? "", radius: config.deliveryRadiusKm } }) };
      }
    }
  }

  const priced = cart.ok ? cart.lines : [];
  const { currency, locale, timezone } = site.site;
  const to = { country: readText(body.country, 2), region: readText(body.region, 60) };
  const isPlaceKnown = plan !== null && to.country !== "" && (to.region !== "" || !dependsOnRegion(plan, to.country));
  const quote = plan && cart.ok && isPlaceKnown ? quoteShipping(plan, priced, to, readText(body.rateId, 24) || null) : null;
  const goods = { subtotalMinor: priced.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0), count: priced.reduce((sum, line) => sum + line.quantity, 0) };

  const tip = !plan && typeof body.tipMinor === "number" && Number.isFinite(body.tipMinor) ? body.tipMinor : 0;
  const totals = computeTotals({
    lines: priced,
    pricing: config.pricing,
    distanceKm,
    isDelivery: isDelivery && distanceKm !== null,
    shipping: quote?.ok ? quote.charge : null,
    tipMinor: Math.min(Math.max(0, Math.round(tip)), 1_000_000),
  });
  const windows = cart.ok ? cart.windows : [];
  const timing = { isDelivery, distanceKm: distanceKm ?? 0, windows };
  const soon = asap(now, config.schedule, config.timing, timing);
  const days = buildSlots(now, config.schedule, config.timing, timing);
  // One for all of them: a formatter is slow to make, and there can be hundreds of times.
  const clock = dateFormat(locale, { timeZone: timezone, hour: "numeric", minute: "2-digit" });
  const today = localDate(now, timezone);
  const dayLabel = (date: string) =>
    date === today ? site.t("ordering.checkout.today") : date === addDays(today, 1) ? site.t("ordering.checkout.tomorrow") : formatDate(date, locale);

  const pricing: CartPricing = {
    ok: cart.ok,
    problem: cart.ok ? null : problemText(site, cart.problem),
    problemItem: (cart.ok ? (quote?.ok === false ? quote.itemId : null) : cart.itemId) ?? null,
    lines: priced.map((line) => ({ itemId: line.itemId, name: line.name, unitPriceMinor: line.unitPriceMinor, quantity: line.quantity, options: line.options.map((option) => option.name), notes: line.notes })),
    totals,
    delivery,
    shipping: quote?.ok
      ? {
          ok: true,
          chosen: quote.rate.id,
          rates: quote.rates.map((rate) => {
            const fee = shippingFee(rate, goods);
            return { id: rate.id, name: rate.name, takes: rate.takes, price: fee === 0 ? site.t("ordering.checkout.free") : formatPrice(fee, currency, locale) };
          }),
        }
      : quote
        ? { ok: false, message: problemText(site, quote.problem) }
        : null,
    asap: soon.ok
      ? { ok: true as const, text: site.t("ordering.checkout.asapAbout", { time: aroundText(site, soon.readyAt, now) }) }
      : {
          ok: false as const,
          text: problemText(site, soon.problem === "window" && soon.window ? { key: "ordering.problem.window", values: { ...soon.window } } : { key: `ordering.problem.${soon.problem}` }),
        },
    days: days.map((day) => ({
      date: day.date,
      label: dayLabel(day.date),
      times: day.slots.map((slot) => ({ value: new Date(slot).toISOString(), label: keepTogether(clock.format(slot)) })),
    })),
    minimum: cart.ok && totals.subtotalMinor < config.minimumMinor ? problemText(site, { key: "ordering.checkout.minimum", values: { amount: config.minimumMinor } }) : null,
    deliveryMinimum:
      cart.ok && isDelivery && totals.subtotalMinor < config.deliveryMinimumMinor ? problemText(site, { key: "ordering.checkout.deliveryMinimum", values: { amount: config.deliveryMinimumMinor } }) : null,
  };
  return Response.json(pricing, { headers: { "Cache-Control": "no-store" } });
}
