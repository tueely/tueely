// For a business that sells a few things beside what it's there for: a
// salon's shampoos, a school's books. The catalogue is a shop, at /shop.
import type { PresetDefinition } from "../core/index.js";

export const SIDE_SHOP = {
  vocabulary: {
    "catalog.title": "Shop",
    "catalog.action": "Visit the shop",
    "catalog.item": "Product",
    "catalog.items": "Products",
    "catalog.category": "Range",
    "catalog.categories": "Ranges",
    "catalog.soldOut": "Out of stock",
    "catalog.featured": "Popular",
    "catalog.seeAll": "See the whole shop",
    "catalog.admin.title": "Shop",
    "catalog.admin.about": "What people can take home: prices, photos, choices and ranges.",
    "catalog.admin.addItem": "Add a product",
    "catalog.admin.addCategory": "Add a range",
    "catalog.admin.editItem": "Edit product",
    "catalog.admin.editCategory": "Edit range",
    "catalog.admin.filter": "Find a product",
    "catalog.admin.allCategories": "All ranges",
    "catalog.admin.noCategory": "No range",
    "catalog.admin.showArchived": "Show archived products",
    "catalog.admin.hideArchived": "Back to the shop",
    "catalog.admin.noneFound": "No products by that name.",
    "catalog.admin.itemCount": "{count} products",
    "catalog.admin.itemCountOne": "1 product",
    "catalog.admin.empty": "Add your first product. Ranges can come later.",
    "catalog.field.category": "Range",
    "catalog.stock.start": "Open the shop",
    "ordering.admin.board": "Online orders",
    "ordering.status.accepted": "Being packed",
    "ordering.customerStatus.accepted": "Being packed",
    "ordering.board.making": "Being packed",
  },
  paths: {
    "catalog.index": "shop",
    "catalog.category": "shop/:category",
    "catalog.item": "shop/item/:item",
  },
} as const satisfies Pick<PresetDefinition, "vocabulary" | "paths">;
