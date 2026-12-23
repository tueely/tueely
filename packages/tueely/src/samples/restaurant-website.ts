// The sample restaurant's own words: pages, questions and people.
import type { SampleClock } from "./clock.js";
import type { SampleTable } from "./sql.js";

const ABOUT = `We opened with one oven, eleven chairs and a dough recipe that took most of a year to get right. The oven came in through the front window because it wouldn't fit through the door.

There are more chairs now. The rest is much the same.

## One fire, all day

The oven is lit at six. At that hour it's fierce, so bread goes in first: country loaves and dark rye, out by seven. Through lunch and dinner it settles to where pizza likes it, ninety seconds from raw to blistered. After the last order we shut the door on a tray of beef and pork, and the stone does the rest overnight. That's tomorrow's ragù.

## Where it comes from

We buy from people we can phone. Flour from a mill that grinds it the week we use it. Tomatoes from Campania, because we've tried the others. Eggs, greens and most of the vegetables come from three farms within two hours of the kitchen.

> If it isn't good this week, it isn't on this week.

## The room

Half the tables are kept for people who walk in. Dogs are fine on the patio. High chairs are by the door, crayons are at the bar, and nobody minds if you stay for another coffee.`;

const PRIVACY = `This page says what we keep about you when you use this site, and why. It's short because we don't keep much.

## When you order

We keep your name, phone number, email if you give one, and what you ordered, so we can make it, hand it to the right person and answer questions later. For a delivery we keep the address too. Card payments go straight to our payment provider: we never see or store your card number.

## When you book, write to us or sign up

We keep what you type into the form, and use it to answer you. If you join the newsletter, every email has a link to leave it, which works at once.

## When you look around

We count visits by day and by page, with no cookies and nothing that says who you are.

## Asking us to delete it

Write to us and we'll delete what we have about you, except what the law makes us keep, such as receipts.

*This is sample text for a made-up restaurant. Have someone who knows the rules where you are check your own.*`;

const ACCESS = `We want everyone to be able to eat here. If something on this page isn't enough, call us and we'll sort it out before you come.

- The front door is level with the pavement, and opens at a push of the button on the right.
- Every table in the main room can be reached in a wheelchair. The patio has one step, and we keep a ramp behind the door.
- The accessible washroom is on the ground floor, past the bar.
- Large-print and plain-language menus are at the host stand.
- It's quietest before noon and between three and five.
- Assistance dogs are welcome everywhere, and get a bowl of water.`;

export function restaurantWebsite(_clock: SampleClock): SampleTable[] {
  return [
    {
      table: "website_pages",
      rows: [
        {
          id: "page-about",
          slug: "about",
          title: "About us",
          intro: "A small restaurant built around a large oven.",
          body: ABOUT,
          image_url: "/photos/room.webp",
          image_alt: "The dining room by day, with high windows and hanging lamps",
          place: "header",
          shows_people: true,
          is_published: true,
          position: 1,
        },
        { id: "page-accessibility", slug: "accessibility", title: "Getting in and around", intro: "Doors, tables, washrooms and the quiet hours.", body: ACCESS, place: "footer", is_published: true, position: 2 },
        { id: "page-privacy", slug: "privacy", title: "Privacy", intro: "What we keep about you, and why.", body: PRIVACY, place: "footer", is_published: true, position: 3 },
      ],
    },
    {
      table: "website_people",
      rows: [
        { id: "person-odile", name: "Odile Marchetti", role: "Owner and baker", bio: "Learned bread from her grandmother and arithmetic from running a restaurant.", position: 1 },
        { id: "person-tomas", name: "Tomas Reyes-Lund", role: "Head chef", bio: "Can tell the oven's temperature by holding out a hand. Has the eyebrows to prove it.", position: 2 },
        { id: "person-wren", name: "Wren Adeyemi", role: "Front of house", bio: "Remembers your name, your table and what you didn't finish last time.", position: 3 },
        { id: "person-kit", name: "Kit Halvorsen", role: "Bar", bio: "Put smoke in a cocktail once as a joke. It's been on the menu ever since.", position: 4 },
      ],
    },
    {
      table: "website_faqs",
      rows: [
        { id: "faq-book", question: "Do I need to book?", answer: "Not always. Half our tables are kept for people who walk in. For Friday and Saturday evenings, or more than six people, [book ahead](to:bookings.index).", topic: "Coming in", is_featured: true, position: 1 },
        { id: "faq-children", question: "Are children welcome?", answer: "Very. There are high chairs, crayons and half portions of any pasta. Before six is easiest.", topic: "Coming in", is_featured: true, position: 2 },
        { id: "faq-parking", question: "Where can I park?", answer: "There's street parking on Lantern Street, free after six, and a public lot two minutes away on the corner. Bikes can lock up on the patio rail.", topic: "Coming in", is_featured: false, position: 3 },
        { id: "faq-allergies", question: "Can you cook around an allergy?", answer: "Yes, nearly always. Tell us when you book or in the note on your order. Any pizza can have a gluten-free base, but it's cooked in the same oven as the others, so it isn't safe for coeliacs.", topic: "Food", is_featured: true, position: 4 },
        { id: "faq-late", question: "How late can I order?", answer: "The kitchen takes its last order half an hour before we close. Online orders stop then too, but you can order ahead for the next day at any hour.", topic: "Food", is_featured: true, position: 5 },
        { id: "faq-delivery", question: "How far do you deliver?", answer: "Up to eight kilometres. Type your address at checkout and it tells you the fee and about how long it takes.", topic: "Orders", is_featured: false, position: 6 },
        { id: "faq-change", question: "Can I change an order after I've placed it?", answer: "Call us as soon as you can. If the pizza isn't in the oven yet, we can usually still change it.", topic: "Orders", is_featured: false, position: 7 },
        { id: "faq-party", question: "Can I have the place to myself?", answer: "On Mondays, yes. It fits sixty seated or ninety standing. [Tell us the date](to:enquiries.quote) and we'll send you a price.", topic: "Parties", is_featured: true, position: 8 },
      ],
    },
  ];
}
