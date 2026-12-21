import { describe, expect, it } from "vitest";
import { resolveSite } from "../../core/index.js";
import { restaurant, retail } from "../../presets/index.js";
import { catalog } from "./index.js";
import type { CatalogCategory } from "./server.js";
import { catalogStructuredData } from "./structured-data.js";

const categories: CatalogCategory[] = [
  {
    id: "starters",
    name: "Starters",
    description: "Small plates",
    slug: "starters",
    imageUrl: null,
    items: [
      {
        id: "samosa",
        categoryId: "starters",
        name: "Samosa",
        description: "Two pastries.",
        priceMinor: 650,
        imageUrl: "/images/samosa.jpg",
        isFeatured: true,
        isSoldOut: false,
        tags: ["vegetarian", "spicy"],
        slug: null,
        brand: null,
        unitLabel: null,
        wasPriceMinor: null,
        isOrderable: true,
        maxPerOrder: null,
        stockCount: null,
        fewLeft: null,
        hasOptions: false,
      },
    ],
  },
  {
    id: null,
    name: null,
    description: null,
    slug: null,
    imageUrl: null,
    items: [
      {
        id: "chai",
        categoryId: null,
        name: "Chai",
        description: null,
        priceMinor: 400,
        imageUrl: null,
        isFeatured: false,
        isSoldOut: true,
        tags: [],
        slug: null,
        brand: null,
        unitLabel: null,
        wasPriceMinor: null,
        isOrderable: true,
        maxPerOrder: null,
        stockCount: null,
        fewLeft: null,
        hasOptions: false,
      },
    ],
  },
];

const site = (preset = restaurant()) => resolveSite({ site: { name: "Demo" }, preset, modules: [catalog()] });

describe("catalogStructuredData", () => {
  it("describes a restaurant's catalog as a Menu, with diets from tags", () => {
    expect(catalogStructuredData(site(), "https://demo.example", categories, { path: "/menu" })).toEqual({
      "@context": "https://schema.org",
      "@type": "Menu",
      name: "Menu",
      url: "https://demo.example/menu",
      hasMenuSection: [
        {
          "@type": "MenuSection",
          name: "Starters",
          description: "Small plates",
          hasMenuItem: [
            {
              "@type": "MenuItem",
              name: "Samosa",
              description: "Two pastries.",
              image: "https://demo.example/images/samosa.jpg",
              offers: { "@type": "Offer", price: "6.50", priceCurrency: "CAD", availability: "https://schema.org/InStock" },
              suitableForDiet: ["https://schema.org/VegetarianDiet"],
            },
          ],
        },
        {
          "@type": "MenuSection",
          name: "Other",
          hasMenuItem: [
            {
              "@type": "MenuItem",
              name: "Chai",
              offers: { "@type": "Offer", price: "4.00", priceCurrency: "CAD", availability: "https://schema.org/SoldOut" },
            },
          ],
        },
      ],
    });
  });

  it("describes a shop's catalog as an OfferCatalog of products", () => {
    const data = catalogStructuredData(site(retail()), "https://shop.example", categories, { path: "/products" });
    expect(data).toMatchObject({ "@type": "OfferCatalog", name: "Products", url: "https://shop.example/products" });
    expect(data.itemListElement).toEqual([
      {
        "@type": "OfferCatalog",
        name: "Starters",
        itemListElement: [
          {
            "@type": "Offer",
            price: "6.50",
            priceCurrency: "CAD",
            availability: "https://schema.org/InStock",
            itemOffered: { "@type": "Product", name: "Samosa", description: "Two pastries.", image: "https://shop.example/images/samosa.jpg" },
          },
        ],
      },
      {
        "@type": "OfferCatalog",
        name: "Other",
        itemListElement: [
          { "@type": "Offer", price: "4.00", priceCurrency: "CAD", availability: "https://schema.org/SoldOut", itemOffered: { "@type": "Product", name: "Chai" } },
        ],
      },
    ]);
  });

  it("leaves prices out when the page hides them", () => {
    const data = catalogStructuredData(site(), "https://demo.example", categories, { path: "/menu", showPrices: false });
    const sections = data.hasMenuSection as Array<{ hasMenuItem: Array<{ offers: unknown }> }>;
    expect(sections[0]?.hasMenuItem[0]?.offers).toEqual({ "@type": "Offer", availability: "https://schema.org/InStock" });
  });
});
