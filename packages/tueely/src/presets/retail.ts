// Retail preset, with vocabulary and paths.
import { definePreset, type PresetDefinition } from "../core/index.js";

export function retail(): PresetDefinition {
  return definePreset({
    name: "retail",
    businessType: "Store",
    names: { "catalog.item": ["product", "products"], "catalog.category": ["department", "departments"] },
    vocabulary: {
      "catalog.title": "[catalog.items]",
      "catalog.action": "See our [catalog.items]",
      "catalog.intro": "What we stock, with today's prices.",
      "catalog.soldOut": "Out of stock",
      "catalog.featured": "Popular",
      "catalog.seeAll": "See all [catalog.items]",
      "catalog.setup": "Add your [catalog.items], with prices and photos",
      "catalog.admin.about": "What you stock: prices, photos, choices and [catalog.categories].",
      "ordering.admin.board": "Online orders",
      "ordering.status.accepted": "Being packed",
      "ordering.customerStatus.accepted": "Being packed",
      "ordering.board.making": "Being packed",
      "enquiries.quote.title": "Request a quote",
      "enquiries.quote.intro": "Buying in bulk, or for a job? Tell us what you need and we'll send you a price.",
    },
    paths: {
      "catalog.index": "products",
      "catalog.category": "products/:category",
      "catalog.item": "product/:item",
    },
    settings: {
      // Shoppers want to see what's coming back in stock.
      "catalog.showSoldOut": true,
    },
  });
}
