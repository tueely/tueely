// Price component, uses Intl.NumberFormat.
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
  const format = new Intl.NumberFormat(locale, { style: "currency", currency, ...(round ? { trailingZeroDisplay: "stripIfInteger" } : {}) });
  const amount = minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2);
  return whole ? new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount) : format.format(amount);
}

export function Price({ minor, currency, locale, className }: PriceProps) {
  return <span className={className}>{formatPrice(minor, currency, locale)}</span>;
}
