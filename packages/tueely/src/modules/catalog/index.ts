// Module shape.
import { defineModule, type ModuleRoute } from "../../core/index.js";
import type { Database } from "../../server/index.js";
import { countLowStock } from "./stock.js";

/** Options a site can pass in its config: `catalog({ ... })`. */
export interface CatalogOptions {
  /** Count stock per item, with a stock page in the admin (shops). Off for most restaurants. */
  readonly stock?: boolean;
  /** Store a barcode per item, for scanning at the till. */
  readonly barcodes?: boolean;
  /** Give each category and item its own page, for shops with many products. */
  readonly pages?: boolean;
}

const page = (file: string) => `dist/modules/catalog/routes/${file}.js`;

/**
 * Things a business sells: dishes, products or services, sorted into
 * categories, each with a price, a photo, choices such as a size, and a
 * sold-out switch. A preset decides what to call them (Menu, Products,
 * Services). With the admin on, staff edit it all at /admin/catalog.
 */
export function catalog(options: CatalogOptions = {}) {
  const routes: ModuleRoute[] = [
    { id: "catalog.index", path: "catalog", file: page("catalog-page") },
    ...(options.pages
      ? [
          { id: "catalog.category", path: "catalog/:category", file: page("category-page") },
          { id: "catalog.item", path: "item/:item", file: page("item-page") },
        ]
      : []),
    { id: "catalog.admin", path: "admin/catalog", file: page("admin-catalog"), area: "admin" },
    { id: "catalog.adminItem", path: "admin/catalog/item/:id", file: page("admin-item"), area: "admin" },
    { id: "catalog.adminCategory", path: "admin/catalog/category/:id", file: page("admin-category"), area: "admin" },
    ...(options.stock ? [{ id: "catalog.stock", path: "admin/stock", file: page("admin-stock"), area: "admin" } as const] : []),
  ];

  return defineModule({
    name: "catalog",
    package: "tueely",
    enhances: ["ordering"],
    options,
    settings: {
      "catalog.showSoldOut": {
        default: true,
        description: "Show sold-out items, marked as sold out, instead of hiding them.",
        label: "catalog.setting.showSoldOut",
      },
      "catalog.showPrices": {
        default: true,
        description: "Show prices on the public site.",
        label: "catalog.setting.showPrices",
      },
      "catalog.sectionNav": {
        default: false,
        description: "Show a bar of category links that stays at the top of the page while scrolling.",
        label: "catalog.setting.sectionNav",
      },
      "catalog.search": {
        default: false,
        description: "Show a search box at the top of the catalog page.",
        label: "catalog.setting.search",
      },
    },
    vocabulary: {
      "catalog.title": "Catalog",
      "catalog.intro": "Everything we offer.",
      "catalog.item": "Item",
      "catalog.items": "Items",
      "catalog.category": "Category",
      "catalog.categories": "Categories",
      "catalog.other": "Other",
      "catalog.soldOut": "Sold out",
      "catalog.empty": "Nothing here yet. Check back soon.",
      "catalog.featured": "Featured",
      "catalog.all": "All",
      "catalog.filter": "Filter",
      "catalog.tags": "Tags",
      "catalog.search": "Search",
      "catalog.searchPlaceholder": "Search by name",
      "catalog.searchNone": "Nothing matches \"{query}\".",
      "catalog.searchResults": "Results for \"{query}\"",
      "catalog.clearSearch": "Show everything",
      "catalog.wasPrice": "Was {price}",
      "catalog.onlyLeft": "Only {count} left",
      "catalog.back": "Back to {title}",
      "catalog.notFound": "We couldn't find that. It may have been taken off.",
      // Words for tags on items. A tag without words here shows as itself: "chef-special" as "Chef special".
      "catalog.tag.vegetarian": "Vegetarian",
      "catalog.tag.vegan": "Vegan",
      "catalog.tag.gluten-free": "Gluten-free",
      "catalog.tag.spicy": "Spicy",
      "catalog.tag.new": "New",

      "catalog.setting.showSoldOut": "Show sold-out items, marked as sold out",
      "catalog.setting.showPrices": "Show prices on the site",
      "catalog.setting.sectionNav": "Show a bar of category links that stays at the top while scrolling",
      "catalog.setting.search": "Show a search box",

      "catalog.permission.edit": "Change items, prices and categories",
      "catalog.permission.availability": "Mark items sold out or back",
      "catalog.permission.stock": "Receive, count and write off stock",
      "catalog.permission.costs": "See what items cost the business",

      "catalog.admin.title": "Catalog",
      "catalog.admin.about": "Items, prices, photos, choices and categories.",
      "catalog.admin.stock": "Stock",
      "catalog.admin.stockAbout": "Deliveries in, counts, write-offs, and what's running low.",
      "catalog.admin.addItem": "Add an item",
      "catalog.admin.addCategory": "Add a category",
      "catalog.admin.editItem": "Edit item",
      "catalog.admin.editCategory": "Edit category",
      "catalog.admin.filter": "Find an item",
      "catalog.admin.showArchived": "Show archived items",
      "catalog.admin.hideArchived": "Back to the catalog",
      "catalog.admin.archived": "Archived",
      "catalog.admin.hidden": "Hidden",
      "catalog.admin.available": "Available",
      "catalog.admin.markSoldOut": "Mark sold out",
      "catalog.admin.markAvailable": "Mark available",
      "catalog.admin.show": "Show on site",
      "catalog.admin.hide": "Hide",
      "catalog.admin.feature": "Feature",
      "catalog.admin.unfeature": "Unfeature",
      "catalog.admin.noCategory": "No category",
      "catalog.admin.itemCount": "{count} items",
      "catalog.admin.itemCountOne": "1 item",
      "catalog.admin.deleteItemConfirm": "Delete {name}? Past orders keep their copy. To keep it for reports, archive it instead.",
      "catalog.admin.deleteCategoryConfirm": "Delete {name}? Its items stay, with no category.",
      "catalog.admin.skuTaken": "Another item has that code.",
      "catalog.admin.barcodeTaken": "Another item has that barcode.",
      "catalog.admin.slugTaken": "Another item has that address.",
      "catalog.admin.invalid": "Check the highlighted fields and try again.",
      "catalog.admin.notFound": "That item isn't there any more.",
      "catalog.admin.photoType": "Use a JPEG, PNG, WebP or AVIF photo.",
      "catalog.admin.photoSize": "That photo is too large. Make it smaller and try again.",
      "catalog.admin.photoUrl": "Give a full address starting https://, or a path starting /.",

      "catalog.field.name": "Name",
      "catalog.field.description": "Description",
      "catalog.field.category": "Category",
      "catalog.field.price": "Price",
      "catalog.field.wasPrice": "Price before the sale",
      "catalog.field.wasPriceHint": "Shown struck through. Leave empty when it isn't on sale.",
      "catalog.field.cost": "What it costs us",
      "catalog.field.costHint": "For profit in the sales report. Only staff who may see costs see this.",
      "catalog.field.photo": "Photo",
      "catalog.field.photoUpload": "Upload a photo",
      "catalog.field.photoUrl": "Or use a photo's address",
      "catalog.field.photoRemove": "Remove the photo",
      "catalog.field.photoHint": "JPEG, PNG, WebP or AVIF, up to 1.5 MB.",
      "catalog.field.brand": "Brand",
      "catalog.field.unit": "Sold as",
      "catalog.field.unitHint": "\"each\", \"per kg\", \"500 g\"",
      "catalog.field.sku": "Code",
      "catalog.field.barcode": "Barcode",
      "catalog.field.slug": "Address",
      "catalog.field.slugHint": "The end of its page's address. Made from the name when left empty.",
      "catalog.field.tags": "Tags",
      "catalog.field.tagsHint": "Separated by commas: vegetarian, spicy, new",
      "catalog.field.position": "Order",
      "catalog.field.positionHint": "Lower numbers come first.",
      "catalog.field.visible": "Show on the site",
      "catalog.field.featured": "Featured",
      "catalog.field.soldOut": "Sold out",
      "catalog.field.orderable": "Can be ordered online",
      "catalog.field.archived": "Archived: no longer sold, kept for reports",
      "catalog.field.trackStock": "Count stock",
      "catalog.field.startingStock": "How many there are now",
      "catalog.field.stockNow": "In stock: {count}. Change it on the stock page.",
      "catalog.field.lowStockAt": "Warn when down to",
      "catalog.field.lowStockAtHint": "Staff see it on the stock page, and customers see \"Only 3 left\".",
      "catalog.field.maxPerOrder": "Most per order",
      "catalog.field.bin": "Where it's kept",
      "catalog.field.taxable": "Sales tax applies",
      "catalog.field.availableFrom": "Orderable from",
      "catalog.field.availableUntil": "Orderable until",
      "catalog.field.availableHint": "Both empty: whenever the business is open. Such as 11:00 to 15:00 for lunch.",

      "catalog.options.title": "Choices",
      "catalog.options.hint": "Such as a size, or extras. A customer picks between the least and the most for each group.",
      "catalog.options.group": "Group name",
      "catalog.options.min": "Least",
      "catalog.options.max": "Most",
      "catalog.options.choice": "Choice",
      "catalog.options.price": "Extra charge",
      "catalog.options.default": "Picked to start",
      "catalog.options.available": "Available",
      "catalog.options.addGroup": "Add a group",
      "catalog.options.addChoice": "Add a choice",
      "catalog.options.removeGroup": "Remove group",
      "catalog.options.removeChoice": "Remove",

      "catalog.stock.summary": "{items} items counted, {units} units, worth {value} at cost",
      "catalog.stock.withoutCost": "{count} counted items have no cost, so aren't in that value.",
      "catalog.stock.withoutCostOne": "1 counted item has no cost, so isn't in that value.",
      "catalog.stock.low": "Running low",
      "catalog.stock.lowNone": "Nothing is running low.",
      "catalog.stock.adjust": "Change a count",
      "catalog.stock.item": "Item",
      "catalog.stock.kind": "What happened",
      "catalog.stock.received": "Delivery in",
      "catalog.stock.count": "Counted",
      "catalog.stock.damaged": "Damaged, lost or out of date",
      "catalog.stock.quantity": "How many",
      "catalog.stock.note": "Note",
      "catalog.stock.save": "Save",
      "catalog.stock.recent": "Recent changes",
      "catalog.stock.inStock": "In stock",
      "catalog.stock.warnAt": "Warn at",
      "catalog.stock.change": "Change",
      "catalog.stock.after": "After",
      "catalog.stock.reason": "Why",
      "catalog.stock.reason.sale": "Sold at the till",
      "catalog.stock.reason.order": "Ordered online",
      "catalog.stock.reason.cancelled": "Order cancelled",
      "catalog.stock.reason.refund": "Refunded",
      "catalog.stock.reason.received": "Delivery in",
      "catalog.stock.reason.count": "Counted",
      "catalog.stock.reason.damaged": "Written off",
      "catalog.stock.notCounted": "That item's stock isn't counted. Turn on Count stock on the item first.",
      "catalog.stock.changed": "Someone changed that count at the same time. Look at it again and retry.",
      "catalog.stock.none": "No items are counted yet. Turn on Count stock on an item to start.",
      "catalog.activity.saved": "Saved {name}",
      "catalog.activity.added": "Added {name}",
      "catalog.activity.deleted": "Deleted {name}",
      "catalog.activity.soldOut": "Marked {name} sold out",
      "catalog.activity.available": "Marked {name} available",
      "catalog.activity.category": "Saved the category {name}",
      "catalog.activity.categoryDeleted": "Deleted the category {name}",
      "catalog.activity.stock": "{kind} for {name}: {quantity} (now {after})",
    },
    permissions: {
      "catalog.edit": { label: "catalog.permission.edit", roles: ["manager"] },
      "catalog.availability": { label: "catalog.permission.availability", roles: ["manager", "staff"] },
      ...(options.stock
        ? {
            "catalog.stock": { label: "catalog.permission.stock", roles: ["manager"] },
            "catalog.costs": { label: "catalog.permission.costs" },
          }
        : {}),
    },
    routes,
    nav: [{ route: "catalog.index", label: "catalog.title" }],
    adminNav: [
      { route: "catalog.admin", label: "catalog.admin.title", description: "catalog.admin.about", permission: "catalog.availability" },
      ...(options.stock
        ? [{ route: "catalog.stock", label: "catalog.admin.stock", description: "catalog.admin.stockAbout", permission: "catalog.stock", count: countLowStock }]
        : []),
    ],
    migrations: "migrations/catalog",
    ...(options.pages ? { sitemapPaths } : {}),
  });
}

/** With item pages: every visible category's and item's page. */
async function sitemapPaths(db: Database, href: (routeId: string, params?: Readonly<Record<string, string>>) => string): Promise<string[]> {
  const [categories, items] = await Promise.all([
    db.prepare("SELECT coalesce(slug, id) AS key FROM catalog_categories WHERE is_visible = 1 ORDER BY position, name").all<{ key: string }>(),
    db
      .prepare(
        "SELECT coalesce(i.slug, i.id) AS key FROM catalog_items i LEFT JOIN catalog_categories c ON c.id = i.category_id " +
          "WHERE i.is_visible = 1 AND i.is_archived = 0 AND (c.id IS NULL OR c.is_visible = 1) ORDER BY i.position, i.name LIMIT 45000",
      )
      .all<{ key: string }>(),
  ]);
  return [
    ...categories.results.map((row) => href("catalog.category", { category: row.key })),
    ...items.results.map((row) => href("catalog.item", { item: row.key })),
  ];
}
