// For a business that sells a few things beside what it's there for: a
// salon's shampoos, a school's books. The catalogue is a shop, at /shop.
import type { PresetDefinition } from "../core/index.js";

export const SIDE_SHOP = {
  names: { "catalog.item": ["product", "products"], "catalog.category": ["range", "ranges"] },
  vocabulary: {
    "catalog.title": "Shop",
    "catalog.action": "Visit the shop",
    "catalog.soldOut": "Out of stock",
    "catalog.featured": "Popular",
    "catalog.seeAll": "See the whole shop",
    "catalog.admin.about": "What people can take home: photos, choices and [catalog.categories].",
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
} as const satisfies Pick<PresetDefinition, "names" | "vocabulary" | "paths">;
