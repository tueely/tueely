/**
 * The sample restaurant: Sunday Oven, a wood-fired kitchen that's open all
 * day. It's made up, and so is everyone in it. Phone numbers are 555-01xx,
 * which are set aside for fiction, and emails are at example.com.
 *
 * The photos are paths in the site's own public/photos folder. Only the
 * demo has them: see fit.ts for what happens on any other site, and for how
 * links are written.
 */
import type { Sample } from "./index.js";
import { RESTAURANT_SHIPPING, restaurantCatalog } from "./restaurant-catalog.js";
import { restaurantChannels } from "./restaurant-channels.js";
import { restaurantEvents, restaurantServices } from "./restaurant-events.js";
import { restaurantForms } from "./restaurant-forms.js";
import { restaurantJournal } from "./restaurant-journal.js";
import { restaurantFlyers, restaurantGiving } from "./restaurant-support.js";
import { restaurantBookings, restaurantEnquiries, restaurantInsights, restaurantJobs, restaurantLoyalty, restaurantOrders, restaurantReviews, restaurantSubscribers, restaurantTeam } from "./restaurant-trade.js";
import { restaurantWebsite } from "./restaurant-website.js";

export const photo = (name: string) => `/photos/${name}.webp`;

export const restaurantSample: Sample = {
  settings: (clock) => ({
    "website.home": {
      hero: {
        layout: "photo",
        text: "Pizza, pasta and bread from one wood oven, all day and all week.",
        photo: photo("oven"),
        photoAlt: "A pizza on the stone in front of a wood fire",
      },
      story: {
        title: "We light the oven at six every morning and keep it going until the last table leaves.",
        text:
          "Bread goes in first, while it's hottest. Then the pizzas, the roasts, and whatever the market had that week. By evening the stone has cooled just enough for a tray of ragù, and that's Sunday dinner, whichever day it happens to be.\n\n" +
          "The dough takes three days. The rest is wood, salt and patience.",
        photos: [
          { src: photo("pans"), alt: "Copper pans hanging above an old iron stove" },
          { src: photo("loaves"), alt: "Three dark sourdough loaves dusted with flour" },
        ],
        link: { label: "Read our story", href: "/about" },
      },
      sections: [],
    },
    "website.help": { on: true, note: "We answer between lunch and dinner, so usually by five." },
    "loyalty.reward": "a pizza on us",
    "loyalty.rule": "One stamp each time you eat with us or pick up an order.",
    "loyalty.terms": "One card each. A reward is any pizza on the menu, eaten here or taken away, and it doesn't run out.",
    "ordering.shipping": RESTAURANT_SHIPPING,
    "core.specialHours": [
      { date: clock.next(0, 12), hours: "", note: "Closed for a wedding" },
      { date: clock.next(3, 20), hours: "08:00-23:30", note: "Open late for the night market" },
    ],
  }),
  modules: {
    core: restaurantTeam,
    catalog: restaurantCatalog,
    ordering: restaurantOrders,
    bookings: restaurantBookings,
    services: restaurantServices,
    events: restaurantEvents,
    blog: restaurantJournal,
    reviews: restaurantReviews,
    forms: restaurantForms,
    channels: restaurantChannels,
    giving: restaurantGiving,
    sharing: restaurantFlyers,
    enquiries: restaurantEnquiries,
    loyalty: restaurantLoyalty,
    jobs: restaurantJobs,
    newsletter: restaurantSubscribers,
    insights: (clock, site) => restaurantInsights(clock, (route, params) => (site.hasRoute(route) ? site.href(route, params) : null)),
    website: restaurantWebsite,
    gallery: () => [
      {
        table: "gallery_photos",
        rows: (
          [
            ["room", "A long wooden counter with bentwood chairs, and the open kitchen behind it", "Quiet, before noon", "to:website.visit", true],
            ["fire", "A wood fire burning inside the brick oven", "Lit at six, every morning", null, true],
            ["brunch-table", "A table covered with plates of waffles, fruit and pancakes", "Weekend brunch", "to:catalog.index#section-4", true],
            ["plants", "A green banquette under hanging plants", "The garden corner", "to:bookings.index", true],
            ["mushrooms", "Golden mushrooms and a knife on a wooden board", "What the market had on Thursday", null, true],
            ["coffees", "Cups of coffee between green plants", "Table twelve", null, true],
            ["class", "Rounds of dough and a rolling pin on a floured wooden table", "Dough class, first Saturday of the month", "to:events.index", false],
            ["supper", "A long wooden table set with white plates, jars and candles", "The back room, set for twenty-two", "to:services.item/back-room", false],
            ["dough", "An uncooked pizza with tomato, mozzarella and basil on a floured board", "Ready for the oven", null, false],
            ["peel", "A pizza on a long peel in front of the embers", "The travelling oven", "to:services.item/travelling-oven", false],
            ["shared-table", "A long wooden table set outside, with candles and a string of lights above it", "Sunday supper, out on the patio", "to:events.index", false],
            ["evening", "A table for two under a wooden lamp, against a dark green wall", "The room after dark", null, false],
            ["pour-over", "Hot water poured from a kettle into a glass coffee jug", "The counter by the window", null, false],
            ["fruit-bowl", "A bowl of fruit with toast, avocado and orange juice, seen from above", "A quiet Tuesday", null, false],
            ["loaves", "Three dark sourdough loaves dusted with flour", "Out at seven", null, false],
            ["pomegranate", "Two glasses of pomegranate and orange, with sprigs of thyme", "Pomegranate and thyme", null, false],
          ] as const
        ).map(([name, alt, caption, link, featured], index) => ({ id: `photo-${name}`, image_url: photo(name), alt, caption, link_url: link, is_featured: featured, position: index + 1 })),
      },
    ],
  },
};
