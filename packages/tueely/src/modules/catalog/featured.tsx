// The featured items, for a home page: the first one big, the rest beside it.
import type { OrderingExtras } from "./ordering-extras.js";
import { AddToCart } from "../ordering/ui.js";
import { ItemCard, type ItemCardWords } from "./item-card.js";
import type { CatalogItem } from "./server.js";

export interface FeaturedItemsProps {
  readonly items: readonly CatalogItem[];
  /** Each item's own page, by id, when items have pages. */
  readonly hrefs: Readonly<Record<string, string>>;
  readonly words: ItemCardWords;
  readonly tags: readonly { readonly value: string; readonly label: string }[];
  readonly currency: string;
  readonly locale: string;
  readonly showPrices: boolean;
  readonly ordering: OrderingExtras | null;
}

export function FeaturedItems({ items, hrefs, words, tags, currency, locale, showPrices, ordering }: FeaturedItemsProps) {
  const tagWords = new Map(tags.map((tag) => [tag.value, tag.label]));
  const card = (item: CatalogItem, layout: "card" | "feature") => (
    <ItemCard
      key={item.id}
      item={item}
      layout={layout}
      words={words}
      tagWords={tagWords}
      currency={currency}
      locale={locale}
      showPrices={showPrices}
      href={hrefs[item.id] ?? null}
      action={
        ordering && item.isOrderable ? (
          <AddToCart
            item={{ id: item.id, name: item.name, priceMinor: item.priceMinor, isSoldOut: item.isSoldOut, groups: ordering.groups[item.id] ?? [] }}
            words={ordering.words}
            currency={currency}
            locale={locale}
            paused={ordering.paused}
            look={layout === "feature" ? "button" : "plus"}
            size="lg"
          />
        ) : null
      }
    />
  );
  // A big one and four beside it; with fewer than five, a plain row.
  if (items.length < 5) return <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 lg:grid-cols-4">{items.slice(0, 4).map((item) => card(item, "card"))}</ul>;
  return (
    <div className="grid gap-x-6 gap-y-9 lg:grid-cols-2 lg:gap-x-8">
      <ul>{card(items[0]!, "feature")}</ul>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-x-6 lg:gap-x-8">{items.slice(1, 5).map((item) => card(item, "card"))}</ul>
    </div>
  );
}
