// Price component, uses Intl.NumberFormat.
import { currencyDigits, numberFormat } from "../core/index.js";

export interface PriceProps {
  /** In the currency's smallest unit: cents for CAD, shillings for KES. */
  readonly minor: number;
  readonly currency: string;
  readonly locale: string;
  readonly className?: string;
}

/**
 * "$18.50". With `round`, whole amounts lose their zeros: "$65", for prices
 * in a sentence. With `whole`, none have cents: "$1,172", for comparing
 * totals at a glance.
 */
export function formatPrice(minor: number, currency: string, locale: string, { round = false, whole = false }: { readonly round?: boolean; readonly whole?: boolean } = {}): string {
  const shown = whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : round ? { trailingZeroDisplay: "stripIfInteger" as const } : {};
  return numberFormat(locale, { style: "currency", currency, ...shown }).format(minor / 10 ** currencyDigits(currency));
}

export function Price({ minor, currency, locale, className }: PriceProps) {
  return <span className={className}>{formatPrice(minor, currency, locale)}</span>;
}
