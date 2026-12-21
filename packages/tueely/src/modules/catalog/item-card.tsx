// One item on the catalog's pages: photo, name, price (and the price before
// a sale), brand and unit, tags, and, when the site takes orders, Add.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatPrice, Price } from "../../ui/index.js";
import type { CatalogItem } from "./server.js";

export interface ItemCardWords {
  readonly soldOut: string;
  readonly tags: string;
  readonly wasPrice: string;
  readonly onlyLeft: string;
}

export interface ItemCardProps {
  readonly item: CatalogItem;
  readonly words: ItemCardWords;
  readonly tagWords: ReadonlyMap<string, string>;
  readonly currency: string;
  readonly locale: string;
  readonly showPrices: boolean;
  /** The item's own page, when items have pages. */
  readonly href?: string | null;
  /** The add button, when the site takes orders. */
  readonly action?: ReactNode;
}

export function ItemCard({ item, words, tagWords, currency, locale, showPrices, href, action }: ItemCardProps) {
  const name = (
    <h3 className={`font-medium ${item.isSoldOut ? "text-muted-foreground line-through" : "text-foreground"}`}>
      {href ? (
        <Link to={href} className="hover:text-primary">
          {item.name}
        </Link>
      ) : (
        item.name
      )}
    </h3>
  );
  const note = item.isSoldOut ? (
    <p className="w-fit rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">{words.soldOut}</p>
  ) : item.fewLeft !== null ? (
    <p className="text-xs font-medium text-danger">{words.onlyLeft.replace("{count}", String(item.fewLeft))}</p>
  ) : null;
  const button = item.isSoldOut ? null : (action ?? null);
  return (
    <li className="flex flex-col overflow-hidden rounded-card border border-border bg-card">
      {item.imageUrl ? (
        href ? (
          <Link to={href} tabIndex={-1} aria-hidden="true">
            <img src={item.imageUrl} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
          </Link>
        ) : (
          <img src={item.imageUrl} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
        )
      ) : null}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex items-baseline justify-between gap-4">
          <span className="flex flex-col">
            {item.brand ? <span className="text-xs uppercase tracking-wide text-muted-foreground">{item.brand}</span> : null}
            {name}
          </span>
          {showPrices ? (
            <span className="flex shrink-0 flex-col items-end">
              <Price minor={item.priceMinor} currency={currency} locale={locale} className={item.wasPriceMinor ? "font-semibold text-danger" : "text-foreground"} />
              {item.wasPriceMinor ? (
                <s className="text-xs text-muted-foreground" aria-label={words.wasPrice.replace("{price}", formatPrice(item.wasPriceMinor, currency, locale))}>
                  {formatPrice(item.wasPriceMinor, currency, locale)}
                </s>
              ) : null}
              {item.unitLabel ? <span className="text-xs text-muted-foreground">{item.unitLabel}</span> : null}
            </span>
          ) : null}
        </div>
        {item.description ? <p className="text-sm text-muted-foreground">{item.description}</p> : null}
        {item.tags.length > 0 ? (
          <ul aria-label={words.tags} className="flex flex-wrap gap-1.5">
            {item.tags.map((value) => (
              <li key={value} className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
                {tagWords.get(value) ?? value}
              </li>
            ))}
          </ul>
        ) : null}
        {note || button ? (
          <div className="mt-auto flex items-center justify-between gap-3">
            {note ?? <span />}
            {button}
          </div>
        ) : null}
      </div>
    </li>
  );
}
