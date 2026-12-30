// Totals, tax, delivery fees and tips: plain functions, so the checkout page
// shows the same total the server charges. Money is in minor units (cents).

export interface PricingSettings {
  /** Hundredths of a percent: 1300 is 13%. 0 for no tax. */
  readonly taxRate: number;
  /** Whether prices already include the tax (VAT), or it's added on top (sales tax). */
  readonly taxIncluded: boolean;
  /** Whether the delivery fee is taxed too. */
  readonly taxDelivery: boolean;
  readonly delivery: DeliveryPricing | null;
  /** Whether customers may add a tip. */
  readonly tips: boolean;
}

export interface DeliveryPricing {
  readonly feeMinor: number;
  readonly perKmMinor: number;
  /** Kilometres covered by the base fee. */
  readonly includedKm: number;
  /** Free delivery from this subtotal. 0 for never. */
  readonly freeOverMinor: number;
}

/** What it costs to send an order, for the way that was chosen. */
export interface ShippingCharge {
  readonly feeMinor: number;
  /** Whether sales tax is charged on it. */
  readonly isTaxed: boolean;
  /** The sales tax where it's going, when that isn't the usual. */
  readonly taxRate: number | null;
}

export interface PricedLine {
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly isTaxable: boolean;
}

export interface Totals {
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  /** For delivery, or for sending it. */
  readonly deliveryMinor: number;
  /** The tax: added to the total, or the part of it that's tax when prices include it. */
  readonly taxMinor: number;
  readonly taxIncluded: boolean;
  readonly tipMinor: number;
  readonly totalMinor: number;
}

/** The delivery fee for a distance: the base fee, then each started kilometre past those included. Free over the threshold. */
export function deliveryFee(distanceKm: number, subtotalMinor: number, pricing: DeliveryPricing): number {
  if (pricing.freeOverMinor > 0 && subtotalMinor >= pricing.freeOverMinor) return 0;
  const extraKm = Math.max(0, distanceKm - pricing.includedKm);
  return pricing.feeMinor + Math.ceil(extraKm - 1e-9) * pricing.perKmMinor;
}

/** The straight-line distance between two points on Earth, in kilometres, to two decimals. */
export function distanceKm(a: { readonly lat: number; readonly lng: number }, b: { readonly lat: number; readonly lng: number }): number {
  const radius = 6371;
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * radius * Math.asin(Math.sqrt(h)) * 100) / 100;
}

/** The tax inside an amount that already includes it: taxInside(11600, 1600) gives 1600. */
export function taxInside(amountMinor: number, rate: number): number {
  return rate > 0 ? Math.round((amountMinor * rate) / (10_000 + rate)) : 0;
}

/** The tax on top of an amount: taxOnTop(10000, 1300) gives 1300. */
export function taxOnTop(amountMinor: number, rate: number): number {
  return Math.round((amountMinor * rate) / 10_000);
}

/**
 * An order's totals. A discount comes off the goods before tax, shared
 * across taxable and untaxed lines in proportion. The tip is on top of
 * everything and never taxed.
 */
export function computeTotals({
  lines,
  pricing,
  distanceKm: distance,
  isDelivery,
  shipping = null,
  discountMinor = 0,
  tipMinor = 0,
}: {
  readonly lines: readonly PricedLine[];
  readonly pricing: PricingSettings;
  readonly distanceKm: number | null;
  readonly isDelivery: boolean;
  /** For an order that's sent. */
  readonly shipping?: ShippingCharge | null;
  readonly discountMinor?: number;
  readonly tipMinor?: number;
}): Totals {
  const subtotal = lines.reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const taxable = lines.filter((line) => line.isTaxable).reduce((sum, line) => sum + line.unitPriceMinor * line.quantity, 0);
  const discount = Math.min(Math.max(0, Math.round(discountMinor)), subtotal);
  const taxableAfterDiscount = subtotal > 0 ? taxable - Math.round((discount * taxable) / subtotal) : 0;
  const delivery = shipping ? shipping.feeMinor : isDelivery && pricing.delivery && distance !== null ? deliveryFee(distance, subtotal, pricing.delivery) : 0;
  const taxBase = taxableAfterDiscount + ((shipping ? shipping.isTaxed : pricing.taxDelivery) ? delivery : 0);
  const taxRate = shipping?.taxRate ?? pricing.taxRate;
  const tip = pricing.tips ? Math.max(0, Math.round(tipMinor)) : 0;
  if (pricing.taxIncluded) {
    const tax = taxInside(taxBase, taxRate);
    return { subtotalMinor: subtotal, discountMinor: discount, deliveryMinor: delivery, taxMinor: tax, taxIncluded: true, tipMinor: tip, totalMinor: subtotal - discount + delivery + tip };
  }
  const tax = taxOnTop(taxBase, taxRate);
  return { subtotalMinor: subtotal, discountMinor: discount, deliveryMinor: delivery, taxMinor: tax, taxIncluded: false, tipMinor: tip, totalMinor: subtotal - discount + delivery + tax + tip };
}

/** A tip as a percentage of the subtotal. */
export function tipForPercent(subtotalMinor: number, percent: number): number {
  return Math.round((subtotalMinor * percent) / 100);
}

/**
 * Notes a cashier might be handed for an amount, for quick buttons at the
 * till: the exact amount, then the next round amounts up.
 */
export function cashSuggestions(totalMinor: number, digits: number): number[] {
  const unit = 10 ** digits;
  const steps = [1, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map((step) => step * unit);
  const suggestions = new Set<number>([totalMinor]);
  for (const step of steps) {
    const rounded = Math.ceil(totalMinor / step) * step;
    if (rounded > totalMinor) suggestions.add(rounded);
    if (suggestions.size >= 5) break;
  }
  return [...suggestions].sort((a, b) => a - b);
}
