// Orders: pricing a cart, placing it, moving it along, payments, refunds
// and sales figures. The browser's cart is never trusted: every price,
// choice, time and fee is worked out again here from the database.
//
// A change made in several statements runs as one batch (one transaction).
// Its first statement claims the order, only while it's still as the person
// saw it, and writes a random op_ref. Every later statement checks that
// op_ref, so when two people act at once only one change happens.
import { addDays, dateFormat, isEmailAddress, localDate, localeRegion, normalizePhone, postalLines, zonedTime, type PostalAddress } from "../../core/index.js";
import type { Database, Statement, TueelyServerContext } from "../../server/index.js";
import { newId, randomToken, sha256, sqlContains } from "../../server/index.js";
import { getOrderableItems, giveStock, priceChoices, takeStock, type ChosenOption } from "../catalog/server.js";
import type { OrderingConfig } from "./config.js";
import { quoteDelivery } from "./geocode.js";
import { computeTotals, type ShippingCharge, type Totals } from "./pricing.js";
import { mustCollect, ratesFor, readShipTo, shippingFee, storedAddress, trackingText, type AddressPart, type ShippingPlan, type ShippingRate, type Tracking } from "./shipping.js";
import { ACTIVE_STATUSES, isCancellable, nextStatuses, SALE_STATUSES, type Channel, type Fulfillment, type OrderStatus } from "./status.js";
import { asap, isValidScheduledTime, leadMinutes, type OrderWindow } from "./timing.js";

/** How the customer chose to pay: online by card, in person when they collect or to the driver, or at the till. */
export type PaymentChoice = "card" | "in_store" | "counter";
/** How money moved: online by card, or cash, card or mobile money at the till. */
export type PaymentMethod = "online" | "cash" | "card" | "mobile" | "in_store";

/** Something wrong, as a wording key and the values it needs. */
export interface Problem {
  readonly key: string;
  readonly values?: Readonly<Record<string, string | number>>;
}

export interface OrderLine {
  readonly id: string;
  readonly itemId: string | null;
  readonly name: string;
  readonly options: readonly ChosenOption[];
  readonly notes: string | null;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly lineTotalMinor: number;
  readonly isTaxable: boolean;
  readonly costMinor: number | null;
  readonly binLocation: string | null;
  readonly refundedQuantity: number;
  readonly isPicked: boolean;
}

export interface Order {
  readonly id: string;
  readonly code: string;
  readonly token: string;
  readonly channel: Channel;
  readonly status: OrderStatus;
  readonly fulfillment: Fulfillment;
  readonly customerName: string;
  readonly customerPhone: string | null;
  readonly customerEmail: string | null;
  readonly notes: string | null;
  readonly scheduledFor: string | null;
  readonly promisedAt: string | null;
  readonly address: string | null;
  readonly addressDetails: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly distanceKm: number | null;
  /** For an order that's sent: the way chosen, how long that was said to take, and where to. */
  readonly shipping: { readonly method: string; readonly takes: string; readonly to: PostalAddress | null } | null;
  /** How to follow a parcel, or a delivery somebody else brings. null until it's known. */
  readonly tracking: Tracking | null;
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  readonly discountReason: string | null;
  readonly deliveryMinor: number;
  readonly taxMinor: number;
  readonly taxIncluded: boolean;
  readonly tipMinor: number;
  readonly totalMinor: number;
  readonly paidMinor: number;
  readonly refundedMinor: number;
  readonly paymentMethod: PaymentChoice;
  readonly stripeSession: string | null;
  readonly stripePayment: string | null;
  readonly receiptNo: number | null;
  readonly staffLabel: string | null;
  readonly cancelReason: string | null;
  readonly isTest: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly paidAt: string | null;
  readonly completedAt: string | null;
  readonly cancelledAt: string | null;
}

export interface OrderWithLines extends Order {
  readonly lines: readonly OrderLine[];
}

export interface OrderEvent {
  readonly id: number;
  readonly status: string;
  readonly note: string | null;
  readonly actor: string | null;
  readonly createdAt: string;
}

export interface Payment {
  readonly id: string;
  readonly orderId: string;
  readonly kind: "payment" | "refund";
  readonly method: PaymentMethod;
  readonly amountMinor: number;
  readonly tenderedMinor: number | null;
  readonly changeMinor: number | null;
  readonly reference: string | null;
  readonly staffLabel: string | null;
  readonly createdAt: string;
}

export interface OrderRow {
  id: string;
  code: string;
  token: string;
  channel: Channel;
  status: OrderStatus;
  fulfillment: Fulfillment;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  notes: string | null;
  scheduled_for: string | null;
  promised_at: string | null;
  address: string | null;
  address_details: string | null;
  latitude: number | null;
  longitude: number | null;
  distance_km: number | null;
  ship_method: string | null;
  ship_takes: string | null;
  ship_to: string | null;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  subtotal_minor: number;
  discount_minor: number;
  discount_reason: string | null;
  delivery_minor: number;
  tax_minor: number;
  tax_included: number;
  tip_minor: number;
  total_minor: number;
  paid_minor: number;
  refunded_minor: number;
  payment_method: PaymentChoice;
  stripe_session: string | null;
  stripe_payment: string | null;
  receipt_no: number | null;
  staff_label: string | null;
  cancel_reason: string | null;
  is_test: number;
  created_at: string;
  updated_at: string;
  paid_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
}

interface LineRow {
  id: string;
  order_id: string;
  item_id: string | null;
  name: string;
  options: string | null;
  notes: string | null;
  unit_price_minor: number;
  quantity: number;
  line_total_minor: number;
  is_taxable: number;
  cost_minor: number | null;
  bin_location: string | null;
  refunded_quantity: number;
  is_picked: number;
}

export function toOrder(row: OrderRow): Order {
  return {
    id: row.id,
    code: row.code,
    token: row.token,
    channel: row.channel,
    status: row.status,
    fulfillment: row.ship_method ? "shipping" : row.fulfillment,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    notes: row.notes,
    scheduledFor: row.scheduled_for,
    promisedAt: row.promised_at,
    address: row.address,
    addressDetails: row.address_details,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceKm: row.distance_km,
    shipping: row.ship_method ? { method: row.ship_method, takes: row.ship_takes ?? "", to: storedAddress(row.ship_to) } : null,
    tracking: row.carrier || row.tracking_number || row.tracking_url ? { carrier: row.carrier ?? "", number: row.tracking_number ?? "", url: row.tracking_url ?? "" } : null,
    subtotalMinor: row.subtotal_minor,
    discountMinor: row.discount_minor,
    discountReason: row.discount_reason,
    deliveryMinor: row.delivery_minor,
    taxMinor: row.tax_minor,
    taxIncluded: row.tax_included === 1,
    tipMinor: row.tip_minor,
    totalMinor: row.total_minor,
    paidMinor: row.paid_minor,
    refundedMinor: row.refunded_minor,
    paymentMethod: row.payment_method,
    stripeSession: row.stripe_session,
    stripePayment: row.stripe_payment,
    receiptNo: row.receipt_no,
    staffLabel: row.staff_label,
    cancelReason: row.cancel_reason,
    isTest: row.is_test === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    paidAt: row.paid_at,
    completedAt: row.completed_at,
    cancelledAt: row.cancelled_at,
  };
}

function toLine(row: LineRow): OrderLine {
  let options: ChosenOption[] = [];
  try {
    const parsed = JSON.parse(row.options ?? "[]") as unknown;
    if (Array.isArray(parsed)) options = parsed as ChosenOption[];
  } catch {
    // Kept empty.
  }
  return {
    id: row.id,
    itemId: row.item_id,
    name: row.name,
    options,
    notes: row.notes,
    unitPriceMinor: row.unit_price_minor,
    quantity: row.quantity,
    lineTotalMinor: row.line_total_minor,
    isTaxable: row.is_taxable === 1,
    costMinor: row.cost_minor,
    binLocation: row.bin_location,
    refundedQuantity: row.refunded_quantity,
    isPicked: row.is_picked === 1,
  };
}

const now = () => new Date().toISOString();

// ---------------------------------------------------------------------------
// Pricing a cart

/** A line as the browser sends it. */
export interface CartLineInput {
  readonly itemId: string;
  readonly quantity: number;
  readonly optionIds?: readonly string[];
  readonly notes?: string;
}

export interface CartLine {
  readonly itemId: string;
  readonly categoryId: string | null;
  readonly name: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly options: readonly ChosenOption[];
  readonly notes: string | null;
  readonly isTaxable: boolean;
  readonly costMinor: number | null;
  readonly binLocation: string | null;
}

export type PricedCart =
  | { readonly ok: true; readonly lines: readonly CartLine[]; readonly windows: readonly OrderWindow[] }
  | { readonly ok: false; readonly problem: Problem; readonly itemId?: string };

/** Most lines one order can have. */
export const MAX_LINES = 50;

/** Reads the browser's cart: an array of lines, anything else left out. */
export function readCartInput(value: unknown): CartLineInput[] {
  if (!Array.isArray(value)) return [];
  const lines: CartLineInput[] = [];
  for (const entry of value.slice(0, MAX_LINES + 1) as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const line = entry as Record<string, unknown>;
    if (typeof line.itemId !== "string" || line.itemId.length > 40) continue;
    lines.push({
      itemId: line.itemId,
      quantity: Number(line.quantity),
      optionIds: Array.isArray(line.optionIds) ? line.optionIds.filter((id): id is string => typeof id === "string").slice(0, 40) : [],
      notes: typeof line.notes === "string" ? line.notes : "",
    });
  }
  return lines;
}

/**
 * The cart's lines, checked and priced from the catalog: each item still
 * on the site and orderable, not sold out, within its limit and its stock,
 * with choices it offers.
 */
export async function priceCart(db: Database, input: readonly CartLineInput[]): Promise<PricedCart> {
  if (input.length === 0) return { ok: false, problem: { key: "ordering.problem.empty" } };
  if (input.length > MAX_LINES) return { ok: false, problem: { key: "ordering.problem.tooManyLines", values: { max: MAX_LINES } } };
  const items = await getOrderableItems(db, input.map((line) => line.itemId));
  const lines: CartLine[] = [];
  const perItem = new Map<string, number>();
  const windows = new Map<string, OrderWindow>();
  for (const raw of input) {
    const item = items.get(raw.itemId);
    if (!item || !item.isVisible || !item.isOrderable || item.isArchived) return { ok: false, problem: { key: "ordering.problem.gone" }, itemId: raw.itemId };
    const name = item.name;
    if (item.isSoldOut) return { ok: false, problem: { key: "ordering.problem.soldOut", values: { name } }, itemId: item.id };
    const quantity = Math.floor(raw.quantity);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 999) return { ok: false, problem: { key: "ordering.problem.quantity", values: { name } }, itemId: item.id };
    const total = (perItem.get(item.id) ?? 0) + quantity;
    perItem.set(item.id, total);
    if (item.maxPerOrder !== null && total > item.maxPerOrder) {
      return { ok: false, problem: { key: "ordering.problem.maxPerOrder", values: { name, max: item.maxPerOrder } }, itemId: item.id };
    }
    if (item.stockCount !== null && total > item.stockCount) {
      return { ok: false, problem: { key: "ordering.problem.fewLeft", values: { name, count: Math.max(0, item.stockCount) } }, itemId: item.id };
    }
    const priced = priceChoices(item.priceMinor, item.groups, raw.optionIds ?? []);
    if (!priced.ok) return { ok: false, problem: { key: `ordering.problem.${priced.problem}`, values: { name, group: priced.group ?? "" } }, itemId: item.id };
    lines.push({
      itemId: item.id,
      categoryId: item.categoryId,
      name,
      unitPriceMinor: priced.unitPriceMinor,
      quantity,
      options: priced.chosen,
      notes: (raw.notes ?? "").trim().slice(0, 200) || null,
      isTaxable: item.isTaxable,
      costMinor: item.costMinor,
      binLocation: item.binLocation,
    });
    if (item.availableFrom && item.availableUntil && item.categoryName) {
      windows.set(item.categoryName, { from: item.availableFrom, until: item.availableUntil, name: item.categoryName });
    }
  }
  return { ok: true, lines, windows: [...windows.values()] };
}

// ---------------------------------------------------------------------------
// Sending an order

export type ShippingQuote =
  | { readonly ok: true; readonly rate: ShippingRate; readonly rates: readonly ShippingRate[]; readonly charge: ShippingCharge }
  | { readonly ok: false; readonly problem: Problem; readonly field: string; readonly itemId?: string };

/**
 * What it costs to send these lines to a place, the way that was chosen, or
 * else the first way on offer there. The same for the checkout page, while
 * the address is still being typed, and for the order itself.
 */
export function quoteShipping(plan: ShippingPlan, lines: readonly CartLine[], to: { readonly country: string; readonly region: string }, rateId: string | null): ShippingQuote {
  const stays = mustCollect(plan, lines);
  if (stays) return { ok: false, problem: { key: "ordering.problem.mustCollect", values: { name: stays.name } }, field: "cart", itemId: stays.itemId };
  const rates = ratesFor(plan, to.country, to.region);
  const rate = rates.find((entry) => entry.id === rateId) ?? rates[0];
  if (!rate) return { ok: false, problem: { key: "ordering.problem.nowhere" }, field: "country" };
  const subtotalMinor = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return { ok: true, rate, rates, charge: { feeMinor: shippingFee(rate, { subtotalMinor, count }), isTaxed: plan.isTaxed, taxRate: rate.taxRate } };
}

// ---------------------------------------------------------------------------
// Placing an order

export interface PlaceOrderInput {
  readonly fulfillment: "pickup" | "delivery" | "shipping";
  /** "asap", or the ISO time picked. An order that's sent has no time. */
  readonly when: string;
  readonly address: string;
  readonly addressDetails: string;
  /** For an order that's sent: where to, as typed, and the way chosen from those offered there. */
  readonly shipTo?: Partial<Readonly<Record<keyof PostalAddress, string>>>;
  readonly rateId?: string;
  readonly name: string;
  readonly phone: string;
  readonly email: string;
  readonly notes: string;
  readonly tipMinor: number;
  readonly payment: "card" | "in_store";
  readonly lines: readonly CartLineInput[];
  /** The total the customer saw. When the price has changed since, the order isn't placed. */
  readonly expectedTotalMinor: number | null;
}

export type PlaceOrderResult =
  | { readonly ok: true; readonly order: OrderWithLines; readonly totals: Totals }
  | { readonly ok: false; readonly problem: Problem; readonly field?: string };

const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A short code staff and customers can say: "A-7KQ2". */
export function orderCode(prefix: string, length = 4): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return `${prefix}-${Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("")}`;
}

/** Practice orders: placed under a name starting with "Test". Marked, left out of reports and removable together. */
export function isPracticeName(name: string): boolean {
  return /^test\b/i.test(name.trim());
}

/** When an order would be ready, or why it can't be placed for that time. */
export function promiseTime(
  config: OrderingConfig,
  when: string,
  { isDelivery, distanceKm, windows, at = Date.now() }: { isDelivery: boolean; distanceKm: number; windows: readonly OrderWindow[]; at?: number },
): { ok: true; promisedAt: number; scheduledFor: number | null } | { ok: false; problem: Problem } {
  const options = { isDelivery, distanceKm, windows };
  if (when === "asap") {
    const check = asap(at, config.schedule, config.timing, options);
    if (check.ok) return { ok: true, promisedAt: check.readyAt, scheduledFor: null };
    if (check.problem === "window" && check.window) {
      return { ok: false, problem: { key: "ordering.problem.window", values: { name: check.window.name, from: check.window.from, until: check.window.until } } };
    }
    return { ok: false, problem: { key: `ordering.problem.${check.problem}` } };
  }
  const instant = Date.parse(when);
  if (!Number.isFinite(instant) || !isValidScheduledTime(instant, at, config.schedule, config.timing, options)) {
    return { ok: false, problem: { key: "ordering.problem.time" } };
  }
  // Never earlier than it can be made, even within the grace minutes.
  const earliest = at + leadMinutes(isDelivery, config.timing, distanceKm) * 60_000;
  return { ok: true, promisedAt: Math.max(instant, earliest), scheduledFor: instant };
}

/**
 * Places an order from the website. Card orders wait for payment; the
 * caller sends the customer to Stripe. Counted stock is taken at once, so
 * two people can't both buy the last one, and given back if the order
 * isn't placed or isn't paid.
 */
export async function placeOrder(
  tueely: TueelyServerContext,
  config: OrderingConfig,
  input: PlaceOrderInput,
  { origin, guestHash, isStripeTest }: { origin: string; guestHash: string | null; isStripeTest: boolean },
): Promise<PlaceOrderResult> {
  const { db, site } = tueely;
  if (!config.accepting) return { ok: false, problem: config.pauseMessage ? { key: "ordering.problem.pausedWith", values: { message: config.pauseMessage } } : { key: "ordering.problem.paused" } };
  const isDelivery = input.fulfillment === "delivery";
  const plan = input.fulfillment === "shipping" ? config.shipping : null;
  const isOffered = { pickup: config.pickup, delivery: config.delivery, shipping: plan !== null }[input.fulfillment];
  if (!isOffered) return { ok: false, problem: { key: `ordering.problem.no.${input.fulfillment}` }, field: "fulfillment" };
  // Nobody's there to take money for a parcel.
  if (plan && input.payment !== "card") return { ok: false, problem: { key: "ordering.problem.no.in_store" }, field: "payment" };
  if (input.payment === "card" ? !config.payOnline : !config.payInStore) return { ok: false, problem: { key: `ordering.problem.no.${input.payment}` }, field: "payment" };

  const name = input.name.trim().slice(0, 80);
  const phone = normalizePhone(input.phone, localeRegion(site.site.locale));
  const email = input.email.trim().toLowerCase().slice(0, 120);
  if (name.length < 2) return { ok: false, problem: { key: "ordering.problem.name" }, field: "name" };
  if (!phone) return { ok: false, problem: { key: "ordering.problem.phone" }, field: "phone" };
  if (email && !isEmailAddress(email)) return { ok: false, problem: { key: "ordering.problem.email" }, field: "email" };
  if (input.payment === "card" && !email) return { ok: false, problem: { key: "ordering.problem.emailForCard" }, field: "email" };

  const cart = await priceCart(db, input.lines);
  if (!cart.ok) return { ok: false, problem: cart.problem, field: "cart" };

  let place: { address: string; lat: number; lng: number; distanceKm: number } | null = null;
  if (isDelivery) {
    const quote = await quoteDelivery(tueely, config, input.address, origin);
    if (!quote.ok) return { ok: false, problem: { key: `ordering.delivery.${quote.problem}`, values: { km: quote.distanceKm?.toFixed(1) ?? "", radius: config.deliveryRadiusKm } }, field: "address" };
    place = { address: quote.address, lat: quote.lat, lng: quote.lng, distanceKm: quote.distanceKm };
  }

  let parcel: { to: PostalAddress; rate: ShippingRate; charge: ShippingCharge } | null = null;
  if (plan) {
    const to = readShipTo(input.shipTo ?? {});
    if (!to.ok) return { ok: false, problem: { key: `ordering.problem.address.${to.part}` satisfies `ordering.problem.address.${AddressPart}` }, field: to.part };
    const quote = quoteShipping(plan, cart.lines, to.address, input.rateId ?? null);
    if (!quote.ok) return { ok: false, problem: quote.problem, field: quote.field };
    // The way they chose was changed a moment ago: another isn't put in its place unasked.
    if (input.rateId && quote.rate.id !== input.rateId) return { ok: false, problem: { key: "ordering.problem.rate" }, field: "rate" };
    parcel = { to: to.address, rate: quote.rate, charge: quote.charge };
  }

  const time = parcel ? { ok: true as const, promisedAt: null, scheduledFor: null } : promiseTime(config, input.when, { isDelivery, distanceKm: place?.distanceKm ?? 0, windows: cart.windows });
  if (!time.ok) return { ok: false, problem: time.problem, field: "when" };

  const totals = computeTotals({
    lines: cart.lines,
    pricing: config.pricing,
    distanceKm: place?.distanceKm ?? null,
    isDelivery,
    shipping: parcel?.charge ?? null,
    tipMinor: parcel ? 0 : Math.min(Math.max(0, Math.round(input.tipMinor) || 0), 1_000_000),
  });
  if (totals.subtotalMinor < config.minimumMinor) return { ok: false, problem: { key: "ordering.problem.minimum", values: { amount: config.minimumMinor } }, field: "cart" };
  if (isDelivery && totals.subtotalMinor < config.deliveryMinimumMinor) {
    return { ok: false, problem: { key: "ordering.problem.deliveryMinimum", values: { amount: config.deliveryMinimumMinor } }, field: "cart" };
  }
  if (input.expectedTotalMinor !== null && input.expectedTotalMinor !== totals.totalMinor) {
    return { ok: false, problem: { key: "ordering.problem.priceChanged", values: { amount: totals.totalMinor } }, field: "cart" };
  }

  const id = newId();
  const token = randomToken(18);
  const isTest = (input.payment === "card" && isStripeTest) || isPracticeName(name);
  const status: OrderStatus = input.payment === "card" ? "pending_payment" : "new";
  const stamp = now();
  const lineStatements = (orderId: string) =>
    cart.lines.map((line, position) =>
      db
        .prepare(
          "INSERT INTO ordering_order_lines (id, order_id, item_id, name, options, notes, unit_price_minor, quantity, line_total_minor, is_taxable, cost_minor, bin_location, position) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          newId(),
          orderId,
          line.itemId,
          line.name,
          JSON.stringify(line.options),
          line.notes,
          line.unitPriceMinor,
          line.quantity,
          line.unitPriceMinor * line.quantity,
          line.isTaxable ? 1 : 0,
          line.costMinor,
          line.binLocation,
          position,
        ),
    );

  // The short code is random: on the rare clash, the stock goes back and it tries another.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = orderCode(config.codePrefix);
    const stock = cart.lines.map((line) => ({ itemId: line.itemId, quantity: line.quantity }));
    const taken = await takeStock(db, stock, { reason: "order", ref: code, actor: null });
    if (!taken.ok) {
      const item = cart.lines.find((line) => line.itemId === taken.itemId)?.name ?? "";
      return { ok: false, problem: { key: "ordering.problem.justSoldOut", values: { name: item } }, field: "cart" };
    }
    const statements: Statement[] = [
      db
        .prepare(
          "INSERT INTO ordering_orders (id, code, token, channel, status, fulfillment, customer_name, customer_phone, customer_email, notes, scheduled_for, promised_at, " +
            "address, address_details, latitude, longitude, distance_km, subtotal_minor, discount_minor, delivery_minor, tax_minor, tax_included, tip_minor, total_minor, " +
            "payment_method, is_test, created_at, updated_at) VALUES (?, ?, ?, 'online', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(
          id,
          code,
          token,
          status,
          // See migrations/ordering/0002_shipping.sql for why a parcel is a delivery here.
          parcel ? "delivery" : input.fulfillment,
          name,
          phone,
          email || null,
          input.notes.trim().slice(0, 500) || null,
          time.scheduledFor === null ? null : new Date(time.scheduledFor).toISOString(),
          time.promisedAt === null ? null : new Date(time.promisedAt).toISOString(),
          place?.address ?? (parcel ? postalLines(parcel.to, { locale: site.site.locale, home: site.site.contact?.address?.country }).join(", ") : null),
          isDelivery ? input.addressDetails.trim().slice(0, 200) || null : null,
          place?.lat ?? null,
          place?.lng ?? null,
          place?.distanceKm ?? null,
          totals.subtotalMinor,
          totals.discountMinor,
          totals.deliveryMinor,
          totals.taxMinor,
          totals.taxIncluded ? 1 : 0,
          totals.tipMinor,
          totals.totalMinor,
          input.payment,
          isTest ? 1 : 0,
          stamp,
          stamp,
        ),
      ...(parcel
        ? [db.prepare("UPDATE ordering_orders SET ship_method = ?, ship_takes = ?, ship_to = ? WHERE id = ?").bind(parcel.rate.name, parcel.rate.takes || null, JSON.stringify(parcel.to), id)]
        : []),
      ...lineStatements(id),
      db.prepare("INSERT INTO ordering_events (order_id, status, note, actor, created_at) VALUES (?, ?, ?, 'customer', ?)").bind(id, status, input.payment, stamp),
    ];
    if (guestHash) statements.push(db.prepare("INSERT INTO ordering_guest_orders (guest_hash, order_id, created_at) VALUES (?, ?, ?)").bind(guestHash, id, stamp));
    try {
      await db.batch(statements);
    } catch (error) {
      await giveStock(db, stock, { reason: "cancelled", ref: code, actor: null });
      if (String(error).includes("UNIQUE") && String(error).includes("code")) continue;
      throw error;
    }
    const order = await getOrder(db, id);
    if (!order) throw new Error("The order was saved but can't be read back.");
    return { ok: true, order, totals };
  }
  return { ok: false, problem: { key: "ordering.problem.tryAgain" } };
}

// ---------------------------------------------------------------------------
// Reading orders

export async function getOrder(db: Database, id: string): Promise<OrderWithLines | null> {
  const [orders, lines] = await db.batch<OrderRow | LineRow>([
    db.prepare("SELECT * FROM ordering_orders WHERE id = ?").bind(id),
    db.prepare("SELECT * FROM ordering_order_lines WHERE order_id = ? ORDER BY position, id").bind(id),
  ]);
  const row = orders?.results[0] as OrderRow | undefined;
  return row ? { ...toOrder(row), lines: ((lines?.results ?? []) as LineRow[]).map(toLine) } : null;
}

/** The order a customer's link points to. */
export async function getOrderByToken(db: Database, token: string): Promise<OrderWithLines | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const row = await db.prepare("SELECT id FROM ordering_orders WHERE token = ?").bind(token).first<{ id: string }>();
  return row ? getOrder(db, row.id) : null;
}

export async function listEvents(db: Database, orderId: string): Promise<OrderEvent[]> {
  const { results } = await db
    .prepare("SELECT id, status, note, actor, created_at FROM ordering_events WHERE order_id = ? ORDER BY id")
    .bind(orderId)
    .all<{ id: number; status: string; note: string | null; actor: string | null; created_at: string }>();
  return results.map((row) => ({ id: row.id, status: row.status, note: row.note, actor: row.actor, createdAt: row.created_at }));
}

interface PaymentRow {
  id: string;
  order_id: string;
  kind: "payment" | "refund";
  method: PaymentMethod;
  amount_minor: number;
  tendered_minor: number | null;
  change_minor: number | null;
  reference: string | null;
  staff_label: string | null;
  created_at: string;
}

const toPayment = (row: PaymentRow): Payment => ({
  id: row.id,
  orderId: row.order_id,
  kind: row.kind,
  method: row.method,
  amountMinor: row.amount_minor,
  tenderedMinor: row.tendered_minor,
  changeMinor: row.change_minor,
  reference: row.reference,
  staffLabel: row.staff_label,
  createdAt: row.created_at,
});

export async function listPayments(db: Database, orderId: string): Promise<Payment[]> {
  const { results } = await db.prepare("SELECT * FROM ordering_payments WHERE order_id = ? ORDER BY created_at, id").bind(orderId).all<PaymentRow>();
  return results.map(toPayment);
}

/** Each order's lines, by order id. */
export async function linesFor(db: Database, orderIds: readonly string[]): Promise<Map<string, OrderLine[]>> {
  const byOrder = new Map<string, OrderLine[]>();
  // D1 takes at most 100 values per query.
  for (let i = 0; i < orderIds.length; i += 90) {
    const chunk = orderIds.slice(i, i + 90);
    const { results } = await db
      .prepare(`SELECT * FROM ordering_order_lines WHERE order_id IN (${chunk.map(() => "?").join(", ")}) ORDER BY position, id`)
      .bind(...chunk)
      .all<LineRow>();
    for (const row of results) {
      const list = byOrder.get(row.order_id) ?? [];
      list.push(toLine(row));
      byOrder.set(row.order_id, list);
    }
  }
  return byOrder;
}

/** Orders read from rows, each with its lines. */
export async function withLines(db: Database, rows: readonly OrderRow[]): Promise<OrderWithLines[]> {
  const orders = rows.map(toOrder);
  const lines = await linesFor(db, orders.map((order) => order.id));
  return orders.map((order) => ({ ...order, lines: lines.get(order.id) ?? [] }));
}

const quoted = (statuses: readonly string[]) => statuses.map((status) => `'${status}'`).join(", ");

/** The board: orders being worked on, soonest due first, and those finished in the last 12 hours. Parcels have no time, so they go by when they were ordered. */
export async function listBoard(db: Database, at = Date.now()): Promise<OrderWithLines[]> {
  const since = new Date(at - 12 * 3_600_000).toISOString();
  const { results } = await db
    .prepare(
      `SELECT * FROM (SELECT * FROM ordering_orders WHERE channel = 'online' AND status IN (${quoted(ACTIVE_STATUSES)}) ` +
        `UNION ALL SELECT * FROM ordering_orders WHERE channel = 'online' AND status IN ('completed', 'cancelled') AND updated_at > ?) ` +
        "ORDER BY COALESCE(promised_at, created_at) LIMIT 200",
    )
    .bind(since)
    .all<OrderRow>();
  return withLines(db, results);
}

/** The driver's list: deliveries not yet delivered, and those delivered in the last 12 hours. Nothing that goes by post. */
export async function listDeliveries(db: Database, at = Date.now()): Promise<OrderWithLines[]> {
  const since = new Date(at - 12 * 3_600_000).toISOString();
  const { results } = await db
    .prepare(
      "SELECT * FROM ordering_orders WHERE fulfillment = 'delivery' AND ship_method IS NULL AND status IN ('new', 'accepted', 'out_for_delivery') " +
        "UNION ALL SELECT * FROM ordering_orders WHERE fulfillment = 'delivery' AND ship_method IS NULL AND status = 'completed' AND completed_at > ? " +
        "ORDER BY promised_at LIMIT 100",
    )
    .bind(since)
    .all<OrderRow>();
  return withLines(db, results);
}

export interface OrderFilter {
  /** "sales" for orders that count as sales, "paid" for those with a receipt or payment, a status, or "all". */
  readonly status?: string;
  readonly channel?: Channel;
  /** ISO times: created from, inclusive, and to, exclusive. */
  readonly from?: string;
  readonly to?: string;
  /** A code, receipt number, name, phone or email. */
  readonly search?: string;
  readonly includeTests?: boolean;
  readonly limit?: number;
  /** How many to pass over first, for a list shown a page at a time. */
  readonly offset?: number;
}

/** Order history, newest first. */
export async function listOrders(db: Database, filter: OrderFilter): Promise<OrderWithLines[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  if (filter.status === "sales") where.push(`status IN (${quoted(SALE_STATUSES)})`);
  else if (filter.status === "paid") where.push("paid_minor > 0");
  else if (filter.status === "refunded") where.push("refunded_minor > 0");
  else if (filter.status && filter.status !== "all") {
    where.push("status = ?");
    values.push(filter.status);
  }
  if (filter.channel) {
    where.push("channel = ?");
    values.push(filter.channel);
  }
  if (filter.from) {
    where.push("created_at >= ?");
    values.push(filter.from);
  }
  if (filter.to) {
    where.push("created_at < ?");
    values.push(filter.to);
  }
  if (!filter.includeTests) where.push("is_test = 0");
  const search = (filter.search ?? "").trim().slice(0, 254);
  if (search) {
    const digits = search.replace(/\D/g, "");
    where.push(`(${["code", "customer_name", "customer_email"].map((column) => sqlContains(column)).join(" OR ")} OR receipt_no = ? OR (? != '' AND REPLACE(REPLACE(customer_phone, ' ', ''), '-', '') LIKE ?))`);
    values.push(search, search, search, /^\d{1,9}$/.test(search) ? Number(search) : -1, digits.length >= 4 ? digits : "", `%${digits.slice(-9)}%`);
  }
  values.push(Math.min(Math.max(1, filter.limit ?? 100), 1000), Math.max(0, filter.offset ?? 0));
  const { results } = await db
    .prepare(`SELECT * FROM ordering_orders ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id LIMIT ? OFFSET ?`)
    .bind(...values)
    .all<OrderRow>();
  return withLines(db, results);
}

/** New orders waiting to be accepted: the number on the admin's link. */
export async function countNewOrders(db: Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM ordering_orders WHERE status = 'new' AND channel = 'online'").first<{ count: number }>();
  return row?.count ?? 0;
}

/** The orders placed from one browser, newest first. */
export async function listGuestOrders(db: Database, guestHash: string, limit = 20): Promise<Order[]> {
  const { results } = await db
    .prepare(
      "SELECT o.* FROM ordering_guest_orders g JOIN ordering_orders o ON o.id = g.order_id WHERE g.guest_hash = ? AND o.status != 'expired' ORDER BY o.created_at DESC LIMIT ?",
    )
    .bind(guestHash, limit)
    .all<OrderRow>();
  return results.map(toOrder);
}

// ---------------------------------------------------------------------------
// The browser's own orders, without an account

const GUEST_COOKIE = "tueely_orders";

/** The browser's guest token from its cookie, hashed, or null when it has none yet. */
export async function guestHashOf(request: Request): Promise<string | null> {
  const cookie = request.headers.get("Cookie") ?? "";
  const match = new RegExp(`(?:^|;\\s*)${GUEST_COOKIE}=([A-Za-z0-9_-]{20,64})`).exec(cookie);
  return match?.[1] ? sha256(match[1]) : null;
}

/** A guest token for a browser that has none: the hash to store, and the cookie to set. */
export async function newGuest(request: Request): Promise<{ hash: string; cookie: string }> {
  const token = randomToken();
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return { hash: await sha256(token), cookie: `${GUEST_COOKIE}=${token}; Path=/; Max-Age=${400 * 86_400}; HttpOnly; SameSite=Lax${secure}` };
}

// ---------------------------------------------------------------------------
// Changing orders

const guard = "EXISTS (SELECT 1 FROM ordering_orders WHERE id = ?1 AND op_ref = ?2)";

function guardedEvent(db: Database, orderId: string, op: string, status: string, note: string | null, actor: string): Statement {
  return db
    .prepare(`INSERT INTO ordering_events (order_id, status, note, actor, created_at) SELECT ?1, ?3, ?4, ?5, ?6 WHERE ${guard}`)
    .bind(orderId, op, status, note, actor, now());
}

/** Runs a change's statements; the first claims the order and returns its id when it did. */
async function claim(db: Database, statements: Statement[]): Promise<boolean> {
  const [first] = await db.batch(statements);
  return (first?.results.length ?? 0) > 0;
}

export type ChangeResult = { readonly ok: true } | { readonly ok: false; readonly problem: Problem };

/**
 * Moves an order to its next status: accepted, ready, out for delivery,
 * completed. `delayMinutes` pushes the promised time back, when the kitchen
 * says it'll be late. An order paid in person is paid when it's completed.
 */
export async function advanceOrder(db: Database, id: string, to: OrderStatus, actor: string, { delayMinutes = 0 }: { delayMinutes?: number } = {}): Promise<ChangeResult> {
  const order = await getOrder(db, id);
  if (!order) return { ok: false, problem: { key: "ordering.problem.notFound" } };
  if (!nextStatuses(order.status, order.fulfillment).includes(to)) return { ok: false, problem: { key: "ordering.problem.cantMove" } };
  const op = randomToken(12);
  const stamp = now();
  const delay = Math.max(0, Math.min(240, Math.round(delayMinutes)));
  const promised = order.promisedAt && delay > 0 ? new Date(Date.parse(order.promisedAt) + delay * 60_000).toISOString() : order.promisedAt;
  const paysNow = to === "completed" && order.paymentMethod === "in_store" && order.paidMinor === 0 && order.totalMinor > 0;
  const statements: Statement[] = [
    db
      .prepare(
        "UPDATE ordering_orders SET status = ?3, promised_at = ?4, updated_at = ?5, op_ref = ?2, staff_label = ?6, " +
          "completed_at = CASE WHEN ?3 = 'completed' THEN ?5 ELSE completed_at END, " +
          "paid_minor = CASE WHEN ?7 = 1 THEN total_minor ELSE paid_minor END, paid_at = CASE WHEN ?7 = 1 THEN ?5 ELSE paid_at END " +
          "WHERE id = ?1 AND status = ?8 RETURNING id",
      )
      .bind(id, op, to, promised, stamp, actor, paysNow ? 1 : 0, order.status),
    guardedEvent(db, id, op, to, delay > 0 ? `+${delay}` : null, actor),
  ];
  if (paysNow) {
    statements.push(
      db
        .prepare(`INSERT INTO ordering_payments (id, order_id, kind, method, amount_minor, staff_label, created_at) SELECT ?3, ?1, 'payment', 'in_store', ?4, ?5, ?6 WHERE ${guard}`)
        .bind(id, op, newId(), order.totalMinor, actor, stamp),
    );
  }
  if (!(await claim(db, statements))) return { ok: false, problem: { key: "ordering.problem.changed" } };
  return { ok: true };
}

/**
 * Marks a parcel as sent, with who carries it and its number when there is
 * one. From "new" too: a small shop packs and posts in one go.
 */
export async function sendOrder(db: Database, id: string, tracking: Tracking | null, actor: string): Promise<ChangeResult> {
  const order = await getOrder(db, id);
  if (!order) return { ok: false, problem: { key: "ordering.problem.notFound" } };
  if (order.fulfillment !== "shipping" || (order.status !== "new" && order.status !== "accepted")) return { ok: false, problem: { key: "ordering.problem.cantMove" } };
  const op = randomToken(12);
  const won = await claim(db, [
    db
      .prepare(
        "UPDATE ordering_orders SET status = 'completed', completed_at = ?3, updated_at = ?3, op_ref = ?2, staff_label = ?4, carrier = ?5, tracking_number = ?6, tracking_url = ?7 WHERE id = ?1 AND status = ?8 RETURNING id",
      )
      .bind(id, op, now(), actor, tracking?.carrier || null, tracking?.number || null, tracking?.url || null, order.status),
    guardedEvent(db, id, op, "completed", trackingText(tracking) || null, actor),
  ]);
  return won ? { ok: true } : { ok: false, problem: { key: "ordering.problem.changed" } };
}

/** Whether an order is one a customer can follow, or soon will be: a parcel that's gone, or a delivery that's under way. */
export function canFollow(order: Pick<Order, "fulfillment" | "status">): boolean {
  return order.fulfillment === "shipping" ? order.status === "completed" : order.fulfillment === "delivery" && (order.status === "accepted" || order.status === "out_for_delivery");
}

/** Sets or changes how to follow a parcel that's gone, or a delivery that somebody else brings. */
export async function setTracking(db: Database, id: string, tracking: Tracking | null, actor: string): Promise<ChangeResult> {
  const order = await getOrder(db, id);
  if (!order) return { ok: false, problem: { key: "ordering.problem.notFound" } };
  if (!canFollow(order)) return { ok: false, problem: { key: "ordering.problem.cantMove" } };
  const op = randomToken(12);
  const won = await claim(db, [
    db
      .prepare("UPDATE ordering_orders SET updated_at = ?3, op_ref = ?2, carrier = ?4, tracking_number = ?5, tracking_url = ?6 WHERE id = ?1 AND status = ?7 RETURNING id")
      .bind(id, op, now(), tracking?.carrier || null, tracking?.number || null, tracking?.url || null, order.status),
    guardedEvent(db, id, op, "tracking", trackingText(tracking) || null, actor),
  ]);
  return won ? { ok: true } : { ok: false, problem: { key: "ordering.problem.changed" } };
}

/**
 * Cancels an order that's waiting for payment or being worked on, and puts
 * its counted stock back, once. Money paid isn't given back here: refund it.
 */
export async function cancelOrder(db: Database, id: string, reason: string, actor: string): Promise<ChangeResult> {
  const order = await getOrder(db, id);
  if (!order) return { ok: false, problem: { key: "ordering.problem.notFound" } };
  if (!isCancellable(order.status)) return { ok: false, problem: { key: "ordering.problem.notCancellable" } };
  const op = randomToken(12);
  const stamp = now();
  const why = reason.trim().slice(0, 300) || null;
  const won = await claim(db, [
    db
      .prepare(
        "UPDATE ordering_orders SET status = 'cancelled', cancel_reason = ?3, cancelled_at = ?4, updated_at = ?4, op_ref = ?2, staff_label = ?5 WHERE id = ?1 AND status = ?6 RETURNING id",
      )
      .bind(id, op, why, stamp, actor, order.status),
    guardedEvent(db, id, op, "cancelled", why, actor),
  ]);
  if (!won) return { ok: false, problem: { key: "ordering.problem.changed" } };
  await giveStock(db, stockLines(order), { reason: "cancelled", ref: order.code, actor });
  return { ok: true };
}

function stockLines(order: OrderWithLines) {
  return order.lines.flatMap((line) => (line.itemId ? [{ itemId: line.itemId, quantity: line.quantity - line.refundedQuantity }] : []));
}

/** Stripe confirmed a card payment: the order goes to the board. Safe to call twice. */
export async function markPaid(db: Database, id: string, { paymentIntent, sessionId, amountMinor }: { paymentIntent: string | null; sessionId: string; amountMinor: number }): Promise<boolean> {
  const op = randomToken(12);
  const stamp = now();
  const statements: Statement[] = [
    db
      .prepare(
        "UPDATE ordering_orders SET status = 'new', paid_minor = ?3, paid_at = ?4, stripe_payment = ?5, stripe_session = ?6, updated_at = ?4, op_ref = ?2 " +
          "WHERE id = ?1 AND status = 'pending_payment' RETURNING id",
      )
      .bind(id, op, amountMinor, stamp, paymentIntent, sessionId),
    guardedEvent(db, id, op, "new", "paid", "stripe"),
  ];
  if (amountMinor > 0) {
    statements.push(
      db
        .prepare(`INSERT INTO ordering_payments (id, order_id, kind, method, amount_minor, reference, created_at) SELECT ?3, ?1, 'payment', 'online', ?4, ?5, ?6 WHERE ${guard}`)
        .bind(id, op, newId(), amountMinor, paymentIntent, stamp),
    );
  }
  return claim(db, statements);
}

/** A checkout that was never paid: the order closes and its stock goes back, once. */
export async function expireOrder(db: Database, id: string, actor = "stripe"): Promise<boolean> {
  const order = await getOrder(db, id);
  if (!order || order.status !== "pending_payment") return false;
  const op = randomToken(12);
  const stamp = now();
  const won = await claim(db, [
    db.prepare("UPDATE ordering_orders SET status = 'expired', updated_at = ?3, op_ref = ?2 WHERE id = ?1 AND status = 'pending_payment' RETURNING id").bind(id, op, stamp),
    guardedEvent(db, id, op, "expired", null, actor),
  ]);
  if (!won) return false;
  await giveStock(db, stockLines(order), { reason: "cancelled", ref: order.code, actor });
  return true;
}

export async function setStripeSession(db: Database, id: string, sessionId: string): Promise<void> {
  await db.prepare("UPDATE ordering_orders SET stripe_session = ? WHERE id = ?").bind(sessionId, id).run();
}

/** Card checkouts started more than `minutes` ago and never paid, oldest first. Stripe's webhook expires them; this catches any it missed. */
export async function listStalePayments(db: Database, minutes = 45, at = Date.now()): Promise<Array<{ id: string; stripeSession: string | null; totalMinor: number }>> {
  const { results } = await db
    .prepare("SELECT id, stripe_session, total_minor FROM ordering_orders WHERE status = 'pending_payment' AND created_at < ? ORDER BY created_at LIMIT 20")
    .bind(new Date(at - minutes * 60_000).toISOString())
    .all<{ id: string; stripe_session: string | null; total_minor: number }>();
  return results.map((row) => ({ id: row.id, stripeSession: row.stripe_session, totalMinor: row.total_minor }));
}

export interface RefundInput {
  readonly orderId: string;
  readonly amountMinor: number;
  /** Lines given back, for the refunded counts and stock. */
  readonly lines: ReadonlyArray<{ readonly lineId: string; readonly quantity: number }>;
  readonly method: PaymentMethod;
  readonly reference: string;
  /** Put the lines' items back in stock. */
  readonly restock: boolean;
  readonly reason: string;
  readonly actor: string;
}

/**
 * Records money given back: the amount, how, and which lines came back.
 * Card refunds through Stripe are sent before this is called. Guarded on
 * the amount refunded so far, so a double click records one refund.
 */
export async function recordRefund(db: Database, input: RefundInput, expectedRefunded: number): Promise<ChangeResult> {
  const order = await getOrder(db, input.orderId);
  if (!order) return { ok: false, problem: { key: "ordering.problem.notFound" } };
  const left = order.paidMinor - order.refundedMinor;
  const amount = Math.round(input.amountMinor);
  if (!Number.isInteger(amount) || amount <= 0 || amount > left) return { ok: false, problem: { key: "ordering.problem.refundAmount", values: { amount: left } } };
  const lines = new Map(order.lines.map((line) => [line.id, line]));
  for (const pick of input.lines) {
    const line = lines.get(pick.lineId);
    if (!line || !Number.isInteger(pick.quantity) || pick.quantity < 0 || pick.quantity > line.quantity - line.refundedQuantity) {
      return { ok: false, problem: { key: "ordering.problem.refundLines" } };
    }
  }
  const op = randomToken(12);
  const stamp = now();
  const reason = input.reason.trim().slice(0, 200) || null;
  const statements: Statement[] = [
    db
      .prepare("UPDATE ordering_orders SET refunded_minor = refunded_minor + ?3, updated_at = ?4, op_ref = ?2 WHERE id = ?1 AND refunded_minor = ?5 RETURNING id")
      .bind(order.id, op, amount, stamp, expectedRefunded),
    db
      .prepare(`INSERT INTO ordering_payments (id, order_id, kind, method, amount_minor, reference, staff_label, created_at) SELECT ?3, ?1, 'refund', ?4, ?5, ?6, ?7, ?8 WHERE ${guard}`)
      .bind(order.id, op, newId(), input.method, amount, input.reference.trim().slice(0, 60) || null, input.actor, stamp),
    guardedEvent(db, order.id, op, "refund", reason, input.actor),
  ];
  for (const pick of input.lines) {
    if (pick.quantity === 0) continue;
    statements.push(
      db
        .prepare(`UPDATE ordering_order_lines SET refunded_quantity = refunded_quantity + ?4 WHERE id = ?3 AND order_id = ?1 AND ${guard}`)
        .bind(order.id, op, pick.lineId, pick.quantity),
    );
  }
  if (!(await claim(db, statements))) return { ok: false, problem: { key: "ordering.problem.changed" } };
  if (input.restock) {
    const back = input.lines.flatMap((pick) => {
      const itemId = lines.get(pick.lineId)?.itemId;
      return itemId && pick.quantity > 0 ? [{ itemId, quantity: pick.quantity }] : [];
    });
    await giveStock(db, back, { reason: "refund", ref: order.receiptNo !== null ? receiptLabel(order.receiptNo) : order.code, actor: input.actor, note: reason });
  }
  return { ok: true };
}

/** "000042": a till receipt's number as printed. */
export function receiptLabel(receiptNo: number): string {
  return String(receiptNo).padStart(6, "0");
}

/** Removes every test and practice order, with their lines, events and payments. */
export async function deleteTestOrders(db: Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM ordering_orders WHERE is_test = 1").first<{ count: number }>();
  const tests = "SELECT id FROM ordering_orders WHERE is_test = 1";
  await db.batch([
    db.prepare(`DELETE FROM ordering_events WHERE order_id IN (${tests})`),
    db.prepare(`DELETE FROM ordering_order_lines WHERE order_id IN (${tests})`),
    db.prepare(`DELETE FROM ordering_payments WHERE order_id IN (${tests})`),
    db.prepare(`DELETE FROM ordering_guest_orders WHERE order_id IN (${tests})`),
    db.prepare("DELETE FROM ordering_orders WHERE is_test = 1"),
  ]);
  return row?.count ?? 0;
}

// ---------------------------------------------------------------------------
// Sales figures

export interface DayFigures {
  readonly date: string;
  readonly orders: number;
  readonly salesMinor: number;
}

export interface SalesFigures {
  readonly days: readonly DayFigures[];
  readonly today: DayFigures;
  readonly last7: { readonly orders: number; readonly salesMinor: number };
  readonly previous7: { readonly orders: number; readonly salesMinor: number };
  readonly orders: number;
  readonly salesMinor: number;
  readonly averageMinor: number;
  readonly tipsMinor: number;
  readonly taxMinor: number;
  readonly refundedMinor: number;
  readonly byFulfillment: Readonly<Record<Fulfillment, number>>;
  readonly byPayment: Readonly<Record<PaymentChoice, number>>;
  readonly topItems: ReadonlyArray<{ readonly name: string; readonly quantity: number; readonly salesMinor: number }>;
  /** Orders by the hour they were placed, 0 to 23, on the business's clock. */
  readonly byHour: readonly number[];
  readonly testOrders: number;
}

/**
 * Sales over the last `days` days, by the business's calendar. Net of
 * refunds; test and practice orders are left out (and counted).
 */
export async function salesFigures(db: Database, timeZone: string, days = 30, at = Date.now()): Promise<SalesFigures> {
  const today = localDate(at, timeZone);
  const start = addDays(today, -(days - 1));
  const since = new Date(zonedTime(start, 0, timeZone)).toISOString();
  const { results } = await db
    .prepare(
      `SELECT id, created_at, total_minor, refunded_minor, tip_minor, tax_minor, tax_included, fulfillment, ship_method, payment_method, is_test FROM ordering_orders WHERE status IN (${quoted(SALE_STATUSES)}) AND created_at >= ?`,
    )
    .bind(since)
    .all<{ id: string; created_at: string; total_minor: number; refunded_minor: number; tip_minor: number; tax_minor: number; tax_included: number; fulfillment: Fulfillment; ship_method: string | null; payment_method: PaymentChoice; is_test: number }>();
  const byDay = new Map<string, { date: string; orders: number; salesMinor: number }>();
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    byDay.set(date, { date, orders: 0, salesMinor: 0 });
  }
  const byFulfillment: Record<Fulfillment, number> = { pickup: 0, delivery: 0, shipping: 0, counter: 0 };
  const byPayment: Record<PaymentChoice, number> = { card: 0, in_store: 0, counter: 0 };
  const byHour = Array.from({ length: 24 }, () => 0);
  const hourOf = dateFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" });
  let tips = 0;
  let tax = 0;
  let refunded = 0;
  let tests = 0;
  const ids: string[] = [];
  for (const row of results) {
    if (row.is_test === 1) {
      tests++;
      continue;
    }
    const bucket = byDay.get(localDate(Date.parse(row.created_at), timeZone));
    if (!bucket) continue;
    bucket.orders++;
    bucket.salesMinor += row.total_minor - row.refunded_minor;
    byFulfillment[row.ship_method ? "shipping" : row.fulfillment]++;
    byPayment[row.payment_method]++;
    const hour = Number(hourOf.format(new Date(row.created_at))) % 24;
    byHour[hour] = (byHour[hour] ?? 0) + 1;
    tips += row.tip_minor;
    tax += row.tax_minor;
    refunded += row.refunded_minor;
    ids.push(row.id);
  }
  const top = new Map<string, { name: string; quantity: number; salesMinor: number }>();
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    const { results: lines } = await db
      .prepare(
        `SELECT name, SUM(quantity - refunded_quantity) AS quantity, SUM(unit_price_minor * (quantity - refunded_quantity)) AS sales FROM ordering_order_lines WHERE order_id IN (${chunk.map(() => "?").join(", ")}) GROUP BY name`,
      )
      .bind(...chunk)
      .all<{ name: string; quantity: number; sales: number }>();
    for (const line of lines) {
      const entry = top.get(line.name) ?? { name: line.name, quantity: 0, salesMinor: 0 };
      entry.quantity += line.quantity;
      entry.salesMinor += line.sales;
      top.set(line.name, entry);
    }
  }
  const series = [...byDay.values()];
  const sum = (list: readonly DayFigures[]) => ({ orders: list.reduce((total, day) => total + day.orders, 0), salesMinor: list.reduce((total, day) => total + day.salesMinor, 0) });
  const all = sum(series);
  return {
    days: series,
    today: byDay.get(today) ?? { date: today, orders: 0, salesMinor: 0 },
    last7: sum(series.slice(-7)),
    previous7: sum(series.slice(-14, -7)),
    orders: all.orders,
    salesMinor: all.salesMinor,
    averageMinor: all.orders > 0 ? Math.round(all.salesMinor / all.orders) : 0,
    tipsMinor: tips,
    taxMinor: tax,
    refundedMinor: refunded,
    byFulfillment,
    byPayment,
    topItems: [...top.values()].filter((item) => item.quantity > 0).sort((a, b) => b.quantity - a.quantity || b.salesMinor - a.salesMinor).slice(0, 10),
    byHour,
    testOrders: tests,
  };
}

export interface CashUp {
  readonly date: string;
  /** Money in and out by method, net of refunds. */
  readonly methods: ReadonlyArray<{ readonly method: PaymentMethod; readonly inMinor: number; readonly outMinor: number; readonly count: number }>;
  /** Cash that should be in the drawer from the day's sales: cash in, less change is already netted, less cash refunds. */
  readonly cashMinor: number;
  readonly byStaff: ReadonlyArray<{ readonly name: string; readonly sales: number; readonly totalMinor: number }>;
  readonly sales: number;
}

/** A day's takings at the till and online, by how it was paid: for counting the drawer at closing. */
export async function cashUp(db: Database, timeZone: string, date: string): Promise<CashUp> {
  const from = new Date(zonedTime(date, 0, timeZone)).toISOString();
  const to = new Date(zonedTime(addDays(date, 1), 0, timeZone)).toISOString();
  const { results } = await db
    .prepare(
      "SELECT p.kind, p.method, p.amount_minor, p.staff_label, o.is_test FROM ordering_payments p JOIN ordering_orders o ON o.id = p.order_id WHERE p.created_at >= ? AND p.created_at < ?",
    )
    .bind(from, to)
    .all<{ kind: "payment" | "refund"; method: PaymentMethod; amount_minor: number; staff_label: string | null; is_test: number }>();
  const methods = new Map<PaymentMethod, { method: PaymentMethod; inMinor: number; outMinor: number; count: number }>();
  const staff = new Map<string, { name: string; sales: number; totalMinor: number }>();
  let sales = 0;
  for (const row of results) {
    if (row.is_test === 1) continue;
    const entry = methods.get(row.method) ?? { method: row.method, inMinor: 0, outMinor: 0, count: 0 };
    if (row.kind === "payment") {
      entry.inMinor += row.amount_minor;
      entry.count++;
      sales++;
      const name = row.staff_label ?? "";
      const person = staff.get(name) ?? { name, sales: 0, totalMinor: 0 };
      person.sales++;
      person.totalMinor += row.amount_minor;
      staff.set(name, person);
    } else {
      entry.outMinor += row.amount_minor;
    }
    methods.set(row.method, entry);
  }
  const cash = methods.get("cash");
  return {
    date,
    methods: [...methods.values()].sort((a, b) => a.method.localeCompare(b.method)),
    cashMinor: cash ? cash.inMinor - cash.outMinor : 0,
    byStaff: [...staff.values()].sort((a, b) => b.totalMinor - a.totalMinor),
    sales,
  };
}
