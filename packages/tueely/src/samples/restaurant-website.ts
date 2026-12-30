// The sample restaurant's own words: pages, questions and people.
import type { SampleClock } from "./clock.js";
import type { SampleTable } from "./sql.js";

const photo = (name: string, alt: string) => ({ photo: `/photos/${name}.webp`, photoAlt: alt });

const ABOUT = `We opened with one oven, eleven chairs and a dough recipe that took most of a year to get right. The oven came in through the front window because it wouldn't fit through the door.

There are more chairs now. The rest is much the same.

## One fire, all day

The oven is lit at six. At that hour it's fierce, so bread goes in first: country loaves and dark rye, out by seven. Through lunch and dinner it settles to where pizza likes it, ninety seconds from raw to blistered. After the last order we shut the door on a tray of beef, and the stone does the rest overnight. That's tomorrow's ragù.

## Where it comes from

We buy from people we can phone. Flour from a mill that grinds it the week we use it. Tomatoes from Campania, because we've tried the others. Eggs, greens and most of the vegetables come from three farms within two hours of the kitchen.

> If it isn't good this week, it isn't on this week.

## The room

Half the tables are kept for people who walk in. There's room for a pushchair on the patio. High chairs are by the door, crayons are at the counter, and nobody minds if you stay for another coffee.`;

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
- The accessible washroom is on the ground floor, past the counter.
- Large-print and plain-language menus are at the host stand.
- It's quietest before noon and between three and five.
- Assistance animals are welcome everywhere.`;

/** Under the text about the restaurant. */
const ABOUT_SECTIONS = [
  {
    id: "dough",
    kind: "steps",
    title: "Three days for one pizza",
    tone: "soft",
    items: [
      { title: "Friday", text: "Flour, water, salt and a spoonful of last week's dough. It's mixed for eleven minutes and then left alone." },
      { title: "Saturday", text: "It sits in the cold and does nothing at all, which is most of the work. This is where the flavour comes from." },
      { title: "Sunday", text: "Shaped by hand, never rolled. Ninety seconds on the stone, turned once, and out to your table." },
    ],
  },
];

/** A page made of sections only. */
const PARTY_SECTIONS = [
  {
    id: "room",
    kind: "text",
    title: "One long table, or the whole place",
    text: "Big families, last days at work, a wedding that wanted to be a dinner. We've had all of them, and most of them came back.\n\nThe food is what we always cook, from the oven we always use, brought out as it's ready and passed around. You don't choose between chicken and fish.",
    ...photo("supper", "A long wooden table set with white plates, jars and candles"),
    side: "right",
    links: [
      { label: "Tell us the date", href: "to:enquiries.quote" },
      { label: "See the menu", href: "to:catalog.index" },
    ],
  },
  {
    id: "ways",
    kind: "cards",
    title: "Three ways to do it",
    tone: "muted",
    items: [
      { ...photo("brunch-table", "A table covered with plates of waffles, fruit and pancakes"), title: "The long table", text: "Up to eighteen of you beside the oven, any day but Saturday. Shared plates, and the kitchen decides the order.", link: { label: "Book the table", href: "to:bookings.index" } },
      { ...photo("room", "A long wooden counter with bentwood chairs, and the open kitchen behind it"), title: "The whole room", text: "Sixty seated or ninety standing. Mondays all day, other days until four. The patio is yours, and so is the oven.", link: { label: "Ask for a price", href: "to:enquiries.quote" } },
      { ...photo("peel", "A pizza on a long peel in front of the embers"), title: "We come to you", text: "The small oven travels on a trailer. We bring it, the dough and two cooks, and leave the garden as we found it.", link: { label: "Ask for a price", href: "to:enquiries.quote" } },
    ],
  },
  {
    id: "how",
    kind: "steps",
    title: "How it goes",
    items: [
      { title: "Tell us the date", text: "And how many of you there are, and what it's for." },
      { title: "We send a menu and a price", text: "Within two days. Food, drinks and people are all in it, so nothing's added later." },
      { title: "Come and taste", text: "Two of you, on a quiet afternoon, to try what you picked and change your minds." },
      { title: "Turn up", text: "We do the rest, and the washing-up." },
    ],
  },
  { id: "asked", kind: "faq", title: "What people ask first", from: "Parties" },
  {
    id: "ask",
    kind: "call",
    title: "Have a date in mind?",
    text: "Mondays go first, and June is gone by March.",
    links: [
      { label: "Tell us about it", href: "to:enquiries.quote" },
      { label: "Where we are", href: "to:website.visit" },
    ],
  },
];

/** What the restaurant does that isn't food: parts of three other features, on one page. */
const STREET_SECTIONS = [
  {
    id: "here",
    kind: "text",
    title: "Not everything here is on the menu",
    text: "Some of what this place does isn't for sale. There's a table on Mondays, stories on Thursdays, and a board by the door for whatever the street is up to.\n\nWe've been on this corner long enough to owe it a few things.",
    ...photo("shared-table", "A long wooden table set outside, with candles and a string of lights above it"),
    side: "right",
  },
  { id: "table", kind: "giving", title: "The free table" },
  { id: "notes", kind: "channels", from: "oven-notes", count: 3 },
  { id: "live", kind: "live", count: 2 },
  { id: "line", kind: "quotes" },
  { id: "board", kind: "sharing", title: "From the board by the door", tone: "muted", count: 3 },
  {
    id: "ask",
    kind: "call",
    title: "Something on near you?",
    text: "If it's a short walk away and it would be better with bread, ask us.",
    links: [{ label: "Write to us", href: "to:enquiries.contact" }],
  },
];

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
          sections: ABOUT_SECTIONS,
          is_published: true,
          position: 1,
        },
        { id: "page-parties", slug: "parties", title: "Parties", intro: "For twelve or for ninety, here or at your place.", place: "header", sections: PARTY_SECTIONS, is_published: true, position: 4 },
        { id: "page-street", slug: "on-our-street", title: "On our street", intro: "What we get up to when nobody's ordering.", place: "footer", sections: STREET_SECTIONS, is_published: true, position: 5 },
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
        { id: "person-kit", name: "Kit Halvorsen", role: "Coffee and cold drinks", bio: "Put smoke in an iced tea once, as a joke. It's been on the menu ever since.", position: 4 },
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
        { id: "faq-cake", question: "Can we bring our own cake?", answer: "Of course, and we'll find you a knife and enough plates. We also [bake them](to:forms.form/order-a-cake) if you tell us five days ahead.", topic: "Parties", is_featured: false, position: 9 },
        { id: "faq-minimum", question: "Is there a minimum?", answer: "For the long table, twelve people. For the whole room there's a minimum spend, which depends on the day, and we tell you before you decide anything.", topic: "Parties", is_featured: false, position: 10 },
        { id: "faq-cancel", question: "What if we have to cancel?", answer: "Up to two weeks before, you get everything back. After that we keep what we've already spent on food, and send you the receipts.", topic: "Parties", is_featured: false, position: 11 },
      ],
    },
  ];
}
