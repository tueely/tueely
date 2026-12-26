// Formatters for dates, numbers and lists. Making one is slow, slower than
// anything else about a date: a page with a hundred recordings on it spent a
// third of its time on that alone. So each is made once, for its locale and
// options, and kept for the life of the Worker.
const kept = new Map<string, unknown>();

function keep<Format>(kind: string, locale: string, options: object, make: () => Format): Format {
  const key = `${kind} ${locale} ${JSON.stringify(options)}`;
  const known = kept.get(key) as Format | undefined;
  if (known) return known;
  const format = make();
  kept.set(key, format);
  return format;
}

/** `new Intl.DateTimeFormat(locale, options)`, made once. */
export const dateFormat = (locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => keep("date", locale, options, () => new Intl.DateTimeFormat(locale, options));

/** `new Intl.NumberFormat(locale, options)`, made once. */
export const numberFormat = (locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat => keep("number", locale, options, () => new Intl.NumberFormat(locale, options));

/** `new Intl.ListFormat(locale, options)`, made once: "bread, butter and salt". */
export const listFormat = (locale: string, options: Intl.ListFormatOptions = {}): Intl.ListFormat => keep("list", locale, options, () => new Intl.ListFormat(locale, options));

/** `new Intl.DisplayNames([locale], options)`, made once: what a language calls a country. */
export const nameFormat = (locale: string, options: Intl.DisplayNamesOptions): Intl.DisplayNames => keep("name", locale, options, () => new Intl.DisplayNames([locale], options));
