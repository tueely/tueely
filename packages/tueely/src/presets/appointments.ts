// For businesses people make an appointment with: a salon, a clinic, a
// studio, a garage. What they do comes first, then a time for it.
import { definePreset, type PresetDefinition } from "../core/index.js";

export function appointments(): PresetDefinition {
  return definePreset({
    name: "appointments",
    businessType: "LocalBusiness",
    vocabulary: {
      "services.intro": "What we do, how long it takes and what it costs.",
      "bookings.title": "Book",
      "bookings.action": "Book a time",
      "bookings.intro": "Choose what you're coming for and a time that suits you. We'll get back to you to confirm.",
      "bookings.admin.title": "Appointments",
      "bookings.admin.today": "Today's appointments",
      "catalog.title": "Shop",
      "catalog.action": "Visit the shop",
      "catalog.intro": "What we use ourselves, to take home.",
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
      "enquiries.quote.title": "Get a quote",
      "enquiries.quote.intro": "Tell us what needs doing and when, and we'll send you a price.",
      "website.home.featured": "To take home",
    },
    paths: {
      "catalog.index": "shop",
      "catalog.category": "shop/:category",
      "catalog.item": "shop/item/:item",
      "enquiries.quote": "quote",
    },
    settings: {
      // One appointment is one person.
      "bookings.askParty": false,
      "catalog.showSoldOut": true,
    },
  });
}
