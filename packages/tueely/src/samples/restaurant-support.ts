// What the sample restaurant asks of its regulars: pass this on.
import type { SampleClock } from "./clock.js";
import type { SampleTable } from "./sql.js";

export function restaurantFlyers(clock: SampleClock): SampleTable[] {
  return [
    {
      table: "sharing_items",
      rows: [
        {
          id: "flyer-table",
          slug: "the-free-table",
          title: "The free table",
          message: "Dinner for anyone who needs one, every Monday from five at Sunday Oven. Nobody asks why.",
          image_url: "/photos/flyer-table.jpg",
          image_alt: "The free table. Dinner for anyone who needs one, nobody asks why. Mondays, five until it's gone.",
          link_url: "to:giving.index",
          link_label: "Help keep it going",
          position: 1,
          sends: 212,
        },
        {
          id: "flyer-class",
          slug: "learn-the-dough",
          title: "Learn the dough",
          message: "I'm thinking of doing this. Want to come?",
          image_url: "/photos/flyer-class.jpg",
          image_alt: "Learn the dough. Three pizzas each, lunch, and an apron to get dirty. First Saturday of the month at ten, $65 a person, ages 10 and up.",
          link_url: "to:events.event/dough-class",
          link_label: "Save a place",
          position: 2,
          sends: 64,
        },
        {
          id: "flyer-lunch",
          slug: "lunch-for-two",
          title: "Lunch for two",
          message: "Lunch at Sunday Oven this week? Two pizzas and a salad for $28.",
          image_url: "/photos/flyer-lunch.jpg",
          image_alt: "Lunch for two, $28. Any two pizzas and a salad to share. Tuesday to Friday, noon to three.",
          link_url: "to:catalog.index",
          link_label: "See the menu",
          ends_on: clock.day(38),
          position: 3,
          sends: 38,
        },
        {
          id: "flyer-gift",
          slug: "dinner-on-me",
          title: "Dinner's on me",
          message: "I'd love one of these for my birthday, if you're wondering.",
          image_url: "/photos/flyer-gift.jpg",
          image_alt: "Dinner's on me. Gift cards from $25, at the till or by phone.",
          position: 4,
          sends: 17,
        },
      ],
    },
  ];
}

/** Mondays, when the restaurant is shut and cooks for whoever comes. */
export function restaurantGiving(clock: SampleClock): SampleTable[] {
  return [
    {
      table: "giving_page",
      rows: [
        {
          id: "page",
          intro: "On Mondays we close at three and cook for anyone who needs dinner. Nobody pays and nobody asks why. Here's how you can keep it going.",
          body:
            "Last month we served 412 dinners. The food costs us about four dollars a plate, because farms and neighbours give us a lot of it. The cooks work for nothing.\n\n" +
            "What you give buys the rest: flour, oil, meat twice a month, and the gas for the small oven. We pay the rent and the lights ourselves, so none of it goes there.\n\n" +
            "At the end of each season we put up what came in and what we spent, by the door and in the [journal](to:blog.index).",
          image_url: "/photos/shared-table.webp",
          image_alt: "Hands and plates around a white table, with Welcome written on the cloth in five languages",
          amounts: [
            { id: "four", minor: 1600, text: "Dinner for four people who'd go without." },
            { id: "ten", minor: 4000, text: "Dinner for ten, with dessert." },
            { id: "table", minor: 12_000, text: "The whole table: thirty dinners in one evening." },
          ],
          ways: [
            { id: "card", kind: "link", title: "Card", url: "https://example.com/pay?amount={amount}", button: "Give {amount} by card" },
            { id: "paypal", kind: "link", title: "PayPal", url: "https://example.com/paypal" },
            {
              id: "transfer",
              kind: "transfer",
              title: "E-transfer",
              text: "From your bank's app. It's accepted by itself, so there's no password to send.",
              details: [
                { label: "Send it to", value: "table@example.com" },
                { label: "Write in the message", value: "The free table, and your name" },
              ],
            },
            { id: "till", kind: "cash", title: "At the till", text: "Round up your bill, or put something in the jar shaped like a loaf. It's counted every Sunday." },
            { id: "food", kind: "other", title: "Food", text: "We can always use tinned tomatoes, rice, coffee and eggs. Bring them to the side door on a Monday, before four." },
          ],
          goals: [
            {
              id: "oven",
              title: "A second small oven",
              text: "The one we have bakes six trays an hour, and on a cold Monday there's a line out of the door. With two, nobody waits.",
              photo: "/photos/fire.webp",
              photoAlt: "A wood fire burning inside the brick oven",
              targetMinor: 480_000,
              raisedMinor: 312_500,
              endsOn: clock.day(66),
            },
          ],
          helps: [
            { id: "monday", title: "Give us a Monday", text: "Two hours of chopping, serving or washing up. We'll feed you too.", href: "to:enquiries.contact" },
            { id: "flyer", title: "Put up a flyer", text: "In a lobby, a laundry room, a library. Most people hear about it that way.", href: "to:sharing.item/the-free-table" },
            { id: "drive", title: "Drive a pot across town", text: "The shelter on the east side takes thirty dinners. It needs a car and forty minutes.", href: "to:enquiries.contact" },
          ],
          note: "The free table is run by the restaurant and isn't a registered charity, so we can't give tax receipts.",
        },
      ],
    },
  ];
}
