// Retail preset, with vocabulary and paths.
import { definePreset, type PresetDefinition } from "../core/index.js";

export function retail(): PresetDefinition {
  return definePreset({
    name: "retail",
    businessType: "Store",
    vocabulary: {
      "catalog.title": "Products",
      "catalog.action": "See our products",
      "catalog.intro": "What we stock, with today's prices.",
      "catalog.item": "Product",
      "catalog.items": "Products",
      "catalog.category": "Department",
      "catalog.categories": "Departments",
      "catalog.soldOut": "Out of stock",
      "catalog.featured": "Popular",
      "catalog.seeAll": "See all products",
      "catalog.setup": "Add your products, with prices and photos",
      "catalog.admin.title": "Products",
      "catalog.admin.about": "What you stock: prices, photos, choices and departments.",
      "catalog.admin.addItem": "Add a product",
      "catalog.admin.addCategory": "Add a department",
      "catalog.admin.editItem": "Edit product",
      "catalog.admin.editCategory": "Edit department",
      "catalog.admin.filter": "Find a product",
      "catalog.admin.allCategories": "All departments",
      "catalog.admin.noCategory": "No department",
      "catalog.admin.showArchived": "Show archived products",
      "catalog.admin.hideArchived": "Back to the products",
      "catalog.admin.noneFound": "No products by that name.",
      "catalog.admin.itemCount": "{count} products",
      "catalog.admin.itemCountOne": "1 product",
      "catalog.admin.empty": "Add your first product. Departments can come later.",
      "catalog.field.category": "Department",
      "catalog.stock.start": "Open the products",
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
