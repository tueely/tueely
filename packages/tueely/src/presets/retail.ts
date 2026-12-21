// Retail preset, with vocabulary and paths.
import { definePreset, type PresetDefinition } from "../core/index.js";

export function retail(): PresetDefinition {
  return definePreset({
    name: "retail",
    businessType: "Store",
    vocabulary: {
      "catalog.title": "Products",
      "catalog.intro": "What we stock, with today's prices.",
      "catalog.item": "Product",
      "catalog.items": "Products",
      "catalog.category": "Department",
      "catalog.categories": "Departments",
      "catalog.soldOut": "Out of stock",
      "catalog.featured": "Popular",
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
