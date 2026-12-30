// Ordering's settings, read once per request into one object.
import type { TueelyServerContext } from "../../server/index.js";
import { getSiteHours } from "../../server/index.js";
import type { OrderingOptions } from "./index.js";
import type { PricingSettings } from "./pricing.js";
import { countriesFor, readShipping, type ShippingPlan } from "./shipping.js";
import { stripeKeys } from "./stripe.js";
import type { Schedule, TimingSettings } from "./timing.js";

export interface StoreLocation {
  readonly lat: number;
  readonly lng: number;
  /** The address it was found from. */
  readonly label: string;
}

/** A stored location, checked: null unless it's a real point on Earth. */
export function readLocation(value: unknown): StoreLocation | null {
  if (typeof value !== "object" || value === null) return null;
  const { lat, lng, label } = value as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, label: typeof label === "string" ? label : "" };
}

export interface OrderingConfig {
  readonly options: OrderingOptions;
  readonly pickup: boolean;
  readonly delivery: boolean;
  /** Sending orders by post or courier. null while there's nowhere to send them, or no card payment: a parcel is paid for before it goes. */
  readonly shipping: ShippingPlan | null;
  readonly paused: boolean;
  readonly pauseMessage: string;
  /** Card payment online: the setting is on and Stripe's keys are set. */
  readonly payOnline: boolean;
  readonly payInStore: boolean;
  /** Whether a customer can place an order at all right now. */
  readonly accepting: boolean;
  readonly timing: TimingSettings;
  readonly pricing: PricingSettings;
  readonly minimumMinor: number;
  readonly deliveryMinimumMinor: number;
  readonly deliveryRadiusKm: number;
  /** Where deliveries start from. Delivery is off until it's set. */
  readonly store: StoreLocation | null;
  readonly tipPercents: readonly number[];
  readonly codePrefix: string;
  readonly taxLabel: string;
  readonly checkoutNote: string;
  /** The opening hours orders are timed by. */
  readonly schedule: Schedule;
  readonly receiptHeader: string;
  readonly receiptFooter: string;
  readonly mobileMoneyName: string;
}

export async function orderingConfig(tueely: TueelyServerContext): Promise<OrderingConfig> {
  const { settings, site } = tueely;
  const options = (site.modules.find((mod) => mod.name === "ordering")?.options ?? {}) as OrderingOptions;
  const get = async <T,>(key: string, fallback: T): Promise<T> => ((await settings.get<T>(key)) ?? fallback) as T;
  const [hours, values] = await Promise.all([
    getSiteHours(tueely),
    Promise.all([
      get("ordering.pickup", true),
      get("ordering.delivery", false),
      get("ordering.paused", false),
      get("ordering.pauseMessage", ""),
      get("ordering.payOnline", true),
      get("ordering.payInStore", true),
      get("ordering.prepMinutes", 20),
      get("ordering.busyMinutes", 0),
      get("ordering.slotMinutes", 15),
      get("ordering.scheduleDays", 3),
      get("ordering.lastOrderMinutes", 15),
      get("ordering.deliveryHandoffMinutes", 10),
      get("ordering.deliveryMinutesPerKm", 4),
      get("ordering.taxRate", 0),
      get("ordering.taxIncluded", false),
      get("ordering.taxDelivery", false),
      get("ordering.tips", false),
      get<number[]>("ordering.tipPercents", [10, 15, 20]),
      get("ordering.minimumMinor", 0),
      get("ordering.deliveryFeeMinor", 0),
      get("ordering.deliveryPerKmMinor", 0),
      get("ordering.deliveryIncludedKm", 0),
      get("ordering.deliveryFreeOverMinor", 0),
      get("ordering.deliveryMinimumMinor", 0),
      get("ordering.deliveryRadiusKm", 5),
      get<unknown>("ordering.storeLocation", null),
      get<unknown>("ordering.shipping", null),
      get("ordering.codePrefix", "A"),
      get("ordering.taxLabel", "Tax"),
      get("ordering.checkoutNote", ""),
      get("ordering.receiptHeader", ""),
      get("ordering.receiptFooter", ""),
      get("ordering.mobileMoneyName", "Mobile money"),
    ]),
  ]);
  const [
    pickupOn,
    deliveryOn,
    paused,
    pauseMessage,
    payOnlineOn,
    payInStore,
    prepMinutes,
    busyMinutes,
    slotMinutes,
    scheduleDays,
    lastOrderMinutes,
    deliveryHandoffMinutes,
    deliveryMinutesPerKm,
    taxRate,
    taxIncluded,
    taxDelivery,
    tips,
    tipPercents,
    minimumMinor,
    deliveryFeeMinor,
    deliveryPerKmMinor,
    deliveryIncludedKm,
    deliveryFreeOverMinor,
    deliveryMinimumMinor,
    deliveryRadiusKm,
    location,
    shippingPlan,
    codePrefix,
    taxLabel,
    checkoutNote,
    receiptHeader,
    receiptFooter,
    mobileMoneyName,
  ] = values;

  const store = readLocation(location);
  const pickup = pickupOn;
  const delivery = options.delivery === true && deliveryOn && store !== null;
  const payOnline = payOnlineOn && stripeKeys(tueely.env).secretKey !== null;
  const plan = readShipping(options.shipping === true ? shippingPlan : null);
  const shipping = plan.on && payOnline && countriesFor(plan).length > 0 ? plan : null;
  return {
    options,
    pickup,
    delivery,
    shipping,
    paused,
    pauseMessage,
    payOnline,
    payInStore,
    accepting: !paused && (((pickup || delivery) && (payOnline || payInStore)) || shipping !== null),
    timing: { prepMinutes, busyMinutes, slotMinutes, scheduleDays, lastOrderMinutes, deliveryHandoffMinutes, deliveryMinutesPerKm },
    pricing: {
      taxRate,
      taxIncluded,
      taxDelivery,
      tips,
      delivery: options.delivery
        ? { feeMinor: deliveryFeeMinor, perKmMinor: deliveryPerKmMinor, includedKm: deliveryIncludedKm, freeOverMinor: deliveryFreeOverMinor }
        : null,
    },
    minimumMinor,
    deliveryMinimumMinor,
    deliveryRadiusKm,
    store,
    tipPercents: tips ? tipPercents : [],
    codePrefix: codePrefix.trim() || "A",
    taxLabel,
    checkoutNote,
    schedule: { week: hours.week, special: hours.special, timeZone: site.site.timezone },
    receiptHeader,
    receiptFooter,
    mobileMoneyName,
  };
}
