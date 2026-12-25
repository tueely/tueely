/**
 * Money. Prices are stored as whole numbers in the currency's smallest unit
 * (cents for CAD, nothing smaller for JPY, fils for KWD), so sums never
 * pick up floating-point errors. These turn them back into amounts.
 */
import { numberFormat } from "./formats.js";

const digits = new Map<string, number>();

/** How many decimal places a currency uses: 2 for CAD, 0 for JPY, 3 for KWD. */
export function currencyDigits(currency: string): number {
  let count = digits.get(currency);
  if (count === undefined) digits.set(currency, (count = numberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2));
  return count;
}

/**
 * The amount as a plain decimal string, for machines rather than people:
 * minorToDecimal(1795, "CAD") gives "17.95". Search engines read prices in
 * this form. For people, use formatPrice from tueely/ui.
 */
export function minorToDecimal(minor: number, currency: string): string {
  if (!Number.isInteger(minor)) throw new Error(`A price in minor units must be a whole number, got ${minor}.`);
  const places = currencyDigits(currency);
  const sign = minor < 0 ? "-" : "";
  const text = String(Math.abs(minor)).padStart(places + 1, "0");
  return places === 0 ? `${sign}${text}` : `${sign}${text.slice(0, -places)}.${text.slice(-places)}`;
}
