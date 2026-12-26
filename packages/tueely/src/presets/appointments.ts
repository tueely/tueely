// For businesses people make an appointment with: a salon, a clinic, a
// studio, a garage. What they do comes first, then a time for it.
import { definePreset, type PresetDefinition } from "../core/index.js";
import { SIDE_SHOP } from "./side-shop.js";

export function appointments(): PresetDefinition {
  return definePreset({
    name: "appointments",
    businessType: "LocalBusiness",
    vocabulary: {
      ...SIDE_SHOP.vocabulary,
      "catalog.intro": "What we use ourselves, to take home.",
      "services.intro": "What we do, how long it takes and what it costs.",
      "bookings.title": "Book",
      "bookings.action": "Book a time",
      "bookings.intro": "Choose what you're coming for and a time that suits you. We'll get back to you to confirm.",
      "bookings.admin.title": "Appointments",
      "bookings.admin.today": "Today's appointments",
      "enquiries.quote.title": "Get a quote",
      "enquiries.quote.intro": "Tell us what needs doing and when, and we'll send you a price.",
      "website.home.featured": "To take home",
    },
    paths: {
      ...SIDE_SHOP.paths,
      "enquiries.quote": "quote",
    },
    settings: {
      // One appointment is one person.
      "bookings.askParty": false,
      "catalog.showSoldOut": true,
    },
  });
}
