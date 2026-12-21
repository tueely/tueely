// Restaurant preset, with vocabulary and paths.
import { definePreset, type PresetDefinition } from "../core/index.js";

export function restaurant(): PresetDefinition {
  return definePreset({
    name: "restaurant",
    businessType: "Restaurant",
    vocabulary: {
      "catalog.title": "Menu",
      "catalog.intro": "Made fresh, every day.",
      "catalog.item": "Dish",
      "catalog.items": "Dishes",
      "catalog.category": "Section",
      "catalog.categories": "Sections",
      "catalog.soldOut": "Sold out today",
      "catalog.featured": "Favourites",
      "ordering.admin.board": "Kitchen",
      "bookings.title": "Reservations",
      "bookings.intro": "Book a table: tell us when and how many, and we'll call to confirm.",
      "bookings.party": "Guests",
      "bookings.partyOne": "1 guest",
      "bookings.partyMany": "{count} guests",
      "bookings.admin.title": "Reservations",
      "bookings.admin.today": "Today's reservations",
      "enquiries.quote.title": "Catering",
      "enquiries.quote.intro": "Feeding a crowd? Tell us the date, how many guests and what you have in mind, and we'll send you a price.",
      "enquiries.guests": "How many guests (optional)",
      "enquiries.details": "What would you like?",
      "enquiries.admin.kind.quote": "Catering",
    },
    paths: {
      "catalog.index": "menu",
      "catalog.category": "menu/:category",
      "catalog.item": "dish/:item",
      "bookings.index": "reservations",
      "enquiries.quote": "catering",
    },
  });
}
