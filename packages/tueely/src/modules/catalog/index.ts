// Module shape.
import { defineModule, type ListedPage, type ModuleRoute } from "../../core/index.js";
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
    title: "catalog.title",
    about: "catalog.about",
    icon: "catalog",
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
      "catalog.layout": {
        default: "cards",
        description: "How items are listed: cards with big photos, covers that show all of each photo, or a list with small ones.",
        label: "catalog.setting.layout",
        input: {
          kind: "choice",
          choices: [
            { value: "cards", label: "catalog.setting.layout.cards" },
            { value: "covers", label: "catalog.setting.layout.covers" },
            { value: "list", label: "catalog.setting.layout.list" },
          ],
        },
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
      "catalog.action": "See what we sell",
      "catalog.about": "What you sell, with photos, prices, choices and a sold-out switch.",
      "catalog.option.stock": "Stock counts",
      "catalog.option.stockAbout": "Count what's left of each item, and see what's running low.",
      "catalog.option.barcodes": "Barcodes",
      "catalog.option.barcodesAbout": "A barcode on each item, to scan at the till.",
      "catalog.option.pages": "A page for every item",
      "catalog.option.pagesAbout": "For a shop with many products, so each one can be found and shared.",
      "catalog.intro": "Everything we offer.",
      "catalog.item": "Item",
      "catalog.items": "Items",
      "catalog.category": "Category",
      "catalog.categories": "Categories",
      "catalog.other": "Other",
      "catalog.soldOut": "Sold out",
      "catalog.empty": "Nothing here yet. Check back soon.",
      "catalog.featured": "Featured",
      "catalog.seeAll": "See everything",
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
      "catalog.alsoSoldBy": "Also sold by {shops}.",
      "catalog.buyAt": "Buy it at {shop}",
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
      "catalog.setting.layout": "How items are listed",
      "catalog.setting.layout.cards": "Cards with big photos",
      "catalog.setting.layout.covers": "Covers, never cropped",
      "catalog.setting.layout.list": "A list with small photos",
      "catalog.setting.sectionNav": "Show a bar of category links that stays at the top while scrolling",
      "catalog.setting.search": "Show a search box",

      "catalog.permission.edit": "Change items, prices and categories",
      "catalog.permission.availability": "Mark items sold out or back",
      "catalog.permission.stock": "Receive, count and write off stock",
      "catalog.permission.costs": "See what items cost the business",

      "catalog.setup": "Add what you sell, with prices and photos",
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
      "catalog.admin.archivedNone": "Nothing is archived.",
      "catalog.admin.hidden": "Hidden",
      "catalog.admin.available": "Available",
      "catalog.admin.onSite": "On the site",
      "catalog.admin.allCategories": "All categories",
      "catalog.admin.arrange": "Change the order",
      "catalog.admin.arrangeDone": "Done",
      "catalog.admin.empty": "Add the first thing you sell. Categories such as \"Mains\" or \"Shoes\" can come later.",
      "catalog.admin.noneFound": "No items by that name.",
      "catalog.admin.left": "{count} in stock",
      "catalog.admin.noCategory": "No category",
      "catalog.admin.itemCount": "{count} items",
      "catalog.admin.itemCountOne": "1 item",
      "catalog.admin.deleteItemConfirm": "Delete {name}? Past orders keep their copy. To keep it for reports, archive it instead.",
      "catalog.admin.deleteCategoryConfirm": "Delete {name}? Its items stay, with no category.",
      "catalog.admin.skuTaken": "Another item has that code.",
      "catalog.admin.barcodeTaken": "Another item has that barcode.",
      "catalog.admin.slugTaken": "Another item has that address.",
      "catalog.admin.invalid": "Something in the form isn't right. Check it and try again.",
      "catalog.admin.needName": "Give it a name.",
      "catalog.admin.badPrice": "Write a price as a number, such as 12.50.",
      "catalog.admin.badCount": "Write a whole number.",
      "catalog.admin.badTags": "Tags are letters and numbers, with commas between them.",
      "catalog.admin.badChoices": "Check the choices: every extra charge is a number, such as 1.50.",
      "catalog.admin.badHours": "Give both a start and an end, or leave both empty.",
      "catalog.admin.notFound": "That item isn't there any more.",
      "catalog.admin.see": "See it on the site",

      "catalog.field.name": "Name",
      "catalog.field.description": "Description",
      "catalog.field.category": "Category",
      "catalog.field.price": "Price",
      "catalog.field.wasPrice": "Price before the sale",
      "catalog.field.wasPriceHint": "Shown struck through. Leave empty when it isn't on sale.",
      "catalog.field.cost": "What it costs us",
      "catalog.field.costHint": "For profit in the sales report. Only staff who may see costs see this.",
      "catalog.field.photo": "Photo",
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
      "catalog.field.positionHint": "Lower numbers come first, and the same number goes by name. You can also move things in the list.",
      "catalog.field.group.site": "On the website",
      "catalog.field.group.stock": "Stock",
      "catalog.field.group.hours": "When it can be ordered",
      "catalog.field.group.more": "Tags, codes and other details",
      "catalog.field.visible": "Show it",
      "catalog.field.featured": "Featured",
      "catalog.field.featuredHint": "Shows it on the home page too.",
      "catalog.field.soldOut": "Sold out",
      "catalog.field.soldOutHint": "People still see it, but can't order it.",
      "catalog.field.orderable": "Can be ordered online",
      "catalog.field.orderableHint": "Off for what's only sold in person.",
      "catalog.field.archived": "Archived",
      "catalog.field.archivedHint": "No longer sold. Kept for reports.",
      "catalog.field.trackStock": "Count stock",
      "catalog.field.startingStock": "How many there are now",
      "catalog.field.stockNow": "In stock: {count}. Change it on the stock page.",
      "catalog.field.lowStockAt": "Warn when down to",
      "catalog.field.lowStockAtHint": "Staff see it on the stock page, and customers see \"Only 3 left\".",
      "catalog.field.maxPerOrder": "Most per order",
      "catalog.field.bin": "Where it's kept",
      "catalog.field.taxable": "Sales tax applies",
      "catalog.field.availableFrom": "From",
      "catalog.field.availableUntil": "Until",
      "catalog.field.availableHint": "Such as 11:00 to 15:00 for lunch. Leave both empty for whenever you're open.",

      "catalog.sellers.title": "Other shops that sell it",
      "catalog.sellers.about": "Its page links to them. For a book that's also with a bookseller, or anything you don't sell online yourself.",
      "catalog.sellers.name": "The shop's name",
      "catalog.sellers.url": "Its page there, starting with https://",
      "catalog.sellers.add": "Add a shop",
      "catalog.sellers.bad": "Give each shop a name and a whole address, starting with https://.",

      "catalog.options.title": "Choices",
      "catalog.options.hint": "Such as a size, or extras. People pick from each group when they order.",
      "catalog.options.group": "Group, such as \"Size\"",
      "catalog.options.min": "Pick at least",
      "catalog.options.max": "Pick at most",
      "catalog.options.choice": "Choice",
      "catalog.options.price": "Extra charge",
      "catalog.options.default": "Picked to start",
      "catalog.options.available": "Available",
      "catalog.options.addGroup": "Add a group",
      "catalog.options.addChoice": "Add a choice",
      "catalog.options.removeGroup": "Remove group",
      "catalog.options.removeChoice": "Remove",

      "catalog.stock.items": "Items counted",
      "catalog.stock.units": "Units in stock",
      "catalog.stock.worth": "Worth, at cost",
      "catalog.stock.adjustAbout": "A delivery adds to the count. Counting sets it. Anything damaged comes off.",
      "catalog.stock.start": "Open the catalog",
      "catalog.stock.recentNone": "No changes yet.",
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
      "catalog.stock.who": "Who",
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
    action: { route: "catalog.index", label: "catalog.action", standIn: 1, isReady: hasItems },
    adminNav: [
      { route: "catalog.admin", label: "catalog.admin.title", description: "catalog.admin.about", permission: "catalog.availability", group: "sell", icon: "catalog" },
      ...(options.stock
        ? [{ route: "catalog.stock", label: "catalog.admin.stock", description: "catalog.admin.stockAbout", permission: "catalog.stock", group: "sell" as const, icon: "stock" as const, countLabel: "catalog.stock.low", count: countLowStock }]
        : []),
    ],
    setup: [
      {
        label: "catalog.setup",
        route: "catalog.admin",
        permission: "catalog.edit",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM catalog_items LIMIT 1").first()) !== null,
      },
    ],
    migrations: "migrations/catalog",
    ...(options.pages ? { sitemapPaths } : {}),
  });
}

// Visible items whose category is visible too, as the pages show them.
const SHOWN = "FROM catalog_items i LEFT JOIN catalog_categories c ON c.id = i.category_id WHERE i.is_visible = 1 AND i.is_archived = 0 AND (c.id IS NULL OR c.is_visible = 1)";

/** Whether there's anything to see yet, so to order too. */
export const hasItems = async ({ db }: { readonly db: Database }): Promise<boolean> => (await db.prepare(`SELECT 1 AS found ${SHOWN} LIMIT 1`).first()) !== null;

/** With item pages: every visible category's and item's page. */
async function sitemapPaths(db: Database, href: (routeId: string, params?: Readonly<Record<string, string>>) => string): Promise<ListedPage[]> {
  const [categories, items] = await Promise.all([
    db.prepare("SELECT coalesce(slug, id) AS key, name FROM catalog_categories WHERE is_visible = 1 ORDER BY position, name").all<{ key: string; name: string }>(),
    db.prepare(`SELECT coalesce(i.slug, i.id) AS key, i.name ${SHOWN} ORDER BY i.position, i.name LIMIT 45000`).all<{ key: string; name: string }>(),
  ]);
  return [
    ...categories.results.map((row) => ({ path: href("catalog.category", { category: row.key }), title: row.name })),
    ...items.results.map((row) => ({ path: href("catalog.item", { item: row.key }), title: row.name })),
  ];
}
