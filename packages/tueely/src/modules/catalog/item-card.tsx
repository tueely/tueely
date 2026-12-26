// One item on the catalog's pages: photo, name, price (and the price before
// a sale), brand and unit, tags, and, when the site takes orders, Add.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatPrice, Photo, Price } from "../../ui/index.js";
import type { ItemLayout } from "./layout.js";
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
  /**
   * card     the photo above the words, for a grid of things people shop by eye;
   * cover    the same with all of the photo on a taller field, for books and bottles;
   * row      the words beside a small photo, for a long list such as a menu;
   * lead     the same across both columns of such a list, with a big photo. On a phone it's a row;
   * feature  a card with a big photo, for the first of a few favourites.
   */
  readonly layout?: ItemLayout;
}

export function ItemCard({ item, layout = "card", ...rest }: ItemCardProps) {
  return layout === "row" || layout === "lead" ? <ItemRow item={item} isLead={layout === "lead"} {...rest} /> : <ItemTile item={item} layout={layout} {...rest} />;
}

type PartProps = Omit<ItemCardProps, "layout">;

function ItemTile({ item, words, tagWords, currency, locale, showPrices, href, action, layout }: PartProps & { readonly layout: "card" | "cover" | "feature" }) {
  const big = layout === "feature";
  const isCover = layout === "cover";
  const button = item.isSoldOut ? null : (action ?? null);
  return (
    <li className={`group relative flex flex-col ${big ? "h-full" : ""}`}>
      <div className={`relative ${big ? "flex-1" : ""}`}>
        <Photo
          src={item.imageUrl}
          alt=""
          name={item.name}
          cover
          whole={isCover}
          className={`rounded-photo ${big ? "aspect-square lg:aspect-auto lg:h-full lg:min-h-[28rem]" : isCover ? "aspect-[4/5]" : "aspect-square"} ${item.isSoldOut ? "opacity-60 grayscale" : ""}`}
          imageClassName={href ? "transition-transform duration-500 ease-out group-hover:scale-[1.03]" : ""}
        />
        {isCover ? null : <Flag item={item} words={words} isOver />}
        {button ? <div className="absolute bottom-3 right-3 z-10">{button}</div> : null}
      </div>
      {/* Two to a row on a phone, where a price beside a long name would leave it a word to a line. */}
      <div className={`flex items-start justify-between gap-4 pt-3.5 ${big ? "" : "max-sm:flex-col max-sm:gap-1"}`}>
        <div className="min-w-0">
          {item.brand ? <p className="text-sm text-muted-foreground">{item.brand}</p> : null}
          <h3 className={`font-bold leading-snug ${big ? "text-xl sm:text-2xl" : "text-[1.0625rem]"}`}>
            <ItemName item={item} href={href} stretch />
          </h3>
        </div>
        {showPrices ? <ItemPrice item={item} words={words} currency={currency} locale={locale} className={big ? "text-right text-xl sm:text-2xl" : "text-[1.0625rem] sm:text-right"} /> : null}
      </div>
      {item.description ? <p className={`mt-1 text-pretty leading-relaxed text-muted-foreground ${big ? "max-w-lg" : "line-clamp-2 text-[0.9375rem]"}`}>{item.description}</p> : null}
      {/* Not over a cover, where it could hide the title. */}
      {isCover ? <Flag item={item} words={words} className="mt-2" /> : null}
      <Tags item={item} words={words} tagWords={tagWords} className="mt-2" />
    </li>
  );
}

function ItemRow({ item, words, tagWords, currency, locale, showPrices, href, action, isLead }: PartProps & { readonly isLead: boolean }) {
  const button = item.isSoldOut ? null : (action ?? null);
  // The big photo is as wide as the column under it, and its words start where the other column does.
  const photo = isLead ? "size-28 sm:size-32 lg:h-88 lg:w-[calc((100%-3.5rem)/2)]" : "size-28 sm:size-32 lg:size-36";
  return (
    <li className={`group relative flex items-stretch gap-5 border-b border-border py-5 sm:py-6 ${isLead ? "lg:col-span-2 lg:flex-row-reverse lg:gap-14 lg:py-8" : ""}`}>
      <div className={`flex min-w-0 flex-1 flex-col ${isLead ? "lg:justify-center" : ""}`}>
        {item.brand ? <p className="text-sm text-muted-foreground">{item.brand}</p> : null}
        <h3 className={`text-lg font-bold leading-snug ${isLead ? "lg:text-4xl lg:leading-tight lg:tracking-[-0.02em]" : "lg:text-xl"}`}>
          <ItemName item={item} href={href} stretch />
        </h3>
        {item.description ? (
          <p className={`mt-1 line-clamp-3 text-pretty text-[0.9375rem] leading-relaxed text-muted-foreground lg:text-base ${isLead ? "lg:mt-3 lg:max-w-md lg:text-xl lg:leading-relaxed" : ""}`}>{item.description}</p>
        ) : null}
        <Tags item={item} words={words} tagWords={tagWords} className={`mt-2 ${isLead ? "lg:mt-4" : ""}`} />
        <div className={`mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2.5 ${isLead ? "lg:mt-0 lg:pt-6" : ""}`}>
          {showPrices ? <ItemPrice item={item} words={words} currency={currency} locale={locale} className={`text-lg ${isLead ? "lg:text-3xl" : ""}`} inline /> : null}
          <Flag item={item} words={words} />
        </div>
      </div>
      {item.imageUrl || button ? (
        <div className={`relative shrink-0 ${item.imageUrl ? photo : "flex w-11 items-end"}`}>
          {item.imageUrl ? <Photo src={item.imageUrl} alt="" name={item.name} className={`size-full rounded-photo ${item.isSoldOut ? "opacity-60 grayscale" : ""}`} /> : null}
          {button ? (
            <div className={`z-10 ${item.imageUrl ? `absolute -bottom-2 -right-2 rounded-control ring-4 ring-background ${isLead ? "lg:bottom-4 lg:right-4 lg:ring-0" : ""}` : "relative"}`}>{button}</div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** The name, linked to the item's page when it has one. `stretch` makes the whole card the link, under its button. */
function ItemName({ item, href, stretch = false }: { readonly item: CatalogItem; readonly href?: string | null | undefined; readonly stretch?: boolean }) {
  const text = <span className={item.isSoldOut ? "text-muted-foreground" : ""}>{item.name}</span>;
  if (!href) return text;
  return (
    <Link to={href} prefetch="intent" className={`underline-offset-4 hover:underline ${stretch ? "after:absolute after:inset-0" : ""}`}>
      {text}
    </Link>
  );
}

function ItemPrice({ item, words, currency, locale, className, inline = false }: { readonly item: CatalogItem; readonly words: ItemCardWords; readonly currency: string; readonly locale: string; readonly className?: string; readonly inline?: boolean }) {
  return (
    <p className={`type-figures shrink-0 font-bold leading-snug ${inline ? "flex flex-wrap items-baseline gap-x-2" : ""} ${className ?? ""}`}>
      <Price minor={item.priceMinor} currency={currency} locale={locale} className={item.wasPriceMinor ? "text-danger" : ""} />
      {item.wasPriceMinor ? (
        <s className={`text-[0.8em] font-medium text-muted-foreground ${inline ? "" : "ml-2"}`} aria-label={words.wasPrice.replace("{price}", formatPrice(item.wasPriceMinor, currency, locale))}>
          {formatPrice(item.wasPriceMinor, currency, locale)}
        </s>
      ) : null}
      {item.unitLabel ? <span className={`text-sm font-medium text-muted-foreground ${inline ? "" : "block"}`}>{item.unitLabel}</span> : null}
    </p>
  );
}

/** Sold out, or only a few left: in a corner of the photo with `isOver`, or among the words. */
function Flag({ item, words, isOver = false, className }: { readonly item: CatalogItem; readonly words: ItemCardWords; readonly isOver?: boolean; readonly className?: string }) {
  const text = item.isSoldOut ? words.soldOut : item.fewLeft !== null ? words.onlyLeft.replace("{count}", String(item.fewLeft)) : null;
  if (!text) return null;
  const colours = item.isSoldOut ? "bg-ink text-ink-foreground" : isOver ? "bg-background text-foreground" : "bg-accent text-accent-foreground";
  return <p className={`w-fit rounded-[min(var(--radius-control),0.375rem)] px-2.5 py-1 text-xs font-bold ${colours} ${isOver ? "absolute left-3 top-3" : ""} ${className ?? ""}`}>{text}</p>;
}

function Tags({ item, words, tagWords, className }: { readonly item: CatalogItem; readonly words: ItemCardWords; readonly tagWords: ReadonlyMap<string, string>; readonly className?: string }) {
  if (item.tags.length === 0) return null;
  return (
    <ul aria-label={words.tags} className={`flex flex-wrap gap-1.5 ${className ?? ""}`}>
      {item.tags.map((value) => (
        <li key={value} className="rounded-[min(var(--radius-control),0.375rem)] bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {tagWords.get(value) ?? value}
        </li>
      ))}
    </ul>
  );
}
