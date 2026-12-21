// The catalog as schema.org sees it, for search engines: a Menu for places
// that serve food, an OfferCatalog for everything else.
import { absoluteUrl, minorToDecimal, type ResolvedSite, type StructuredData } from "../../core/index.js";
import type { CatalogCategory, CatalogItem } from "./server.js";

// schema.org's FoodEstablishment and every type under it.
const FOOD_TYPES = new Set([
  "FoodEstablishment",
  "Bakery",
  "BarOrPub",
  "Brewery",
  "CafeOrCoffeeShop",
  "Distillery",
  "FastFoodRestaurant",
  "IceCreamShop",
  "Restaurant",
  "Winery",
]);

// Tags that match one of schema.org's diets.
const DIETS: Readonly<Record<string, string>> = {
  vegetarian: "https://schema.org/VegetarianDiet",
  vegan: "https://schema.org/VeganDiet",
  "gluten-free": "https://schema.org/GlutenFreeDiet",
  halal: "https://schema.org/HalalDiet",
  kosher: "https://schema.org/KosherDiet",
};

export interface CatalogStructuredDataOptions {
  /** The catalog page's path, e.g. "/menu". */
  readonly path: string;
  /** Leave prices out, as the page does when catalog.showPrices is off. Default true. */
  readonly showPrices?: boolean;
}

/** Structured data for the catalog page. Render it with <JsonLd> from tueely/ui. */
export function catalogStructuredData(
  site: ResolvedSite,
  origin: string,
  categories: readonly CatalogCategory[],
  { path, showPrices = true }: CatalogStructuredDataOptions,
): StructuredData {
  const { currency } = site.site;
  const sectionName = (category: CatalogCategory) => category.name ?? site.t("catalog.other");
  const offer = (item: CatalogItem) => ({
    "@type": "Offer",
    ...(showPrices ? { price: minorToDecimal(item.priceMinor, currency), priceCurrency: currency } : {}),
    availability: item.isSoldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
  });
  const about = (item: CatalogItem) => ({
    name: item.name,
    ...(item.description ? { description: item.description } : {}),
    ...(item.imageUrl ? { image: absoluteUrl(origin, item.imageUrl) } : {}),
  });
  const page = (type: string) => ({
    "@context": "https://schema.org",
    "@type": type,
    name: site.t("catalog.title"),
    ...(origin ? { url: absoluteUrl(origin, path) } : {}),
  });

  if (FOOD_TYPES.has(site.businessType)) {
    return {
      ...page("Menu"),
      hasMenuSection: categories.map((category) => ({
        "@type": "MenuSection",
        name: sectionName(category),
        ...(category.description ? { description: category.description } : {}),
        hasMenuItem: category.items.map((item) => {
          const diets = item.tags.flatMap((tag) => DIETS[tag] ?? []);
          return {
            "@type": "MenuItem",
            ...about(item),
            offers: offer(item),
            ...(diets.length > 0 ? { suitableForDiet: diets } : {}),
          };
        }),
      })),
    };
  }

  return {
    ...page("OfferCatalog"),
    itemListElement: categories.map((category) => ({
      "@type": "OfferCatalog",
      name: sectionName(category),
      itemListElement: category.items.map((item) => ({ ...offer(item), itemOffered: { "@type": "Product", ...about(item) } })),
    })),
  };
}

/** Structured data for one item's own page: a Product with its offer, for search results with a price. */
export function itemStructuredData(
  site: ResolvedSite,
  origin: string,
  item: CatalogItem,
  { path, showPrices = true }: CatalogStructuredDataOptions,
): StructuredData {
  const { currency } = site.site;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.name,
    ...(item.description ? { description: item.description } : {}),
    ...(item.imageUrl ? { image: absoluteUrl(origin, item.imageUrl) } : {}),
    ...(item.brand ? { brand: { "@type": "Brand", name: item.brand } } : {}),
    offers: {
      "@type": "Offer",
      ...(origin ? { url: absoluteUrl(origin, path) } : {}),
      ...(showPrices ? { price: minorToDecimal(item.priceMinor, currency), priceCurrency: currency } : {}),
      availability: item.isSoldOut ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
    },
  };
}
