// What's on at the sample restaurant, and what it does for groups.
import { addDays } from "../core/index.js";
import type { SampleClock } from "./clock.js";
import { person } from "./people.js";
import type { SampleRow, SampleTable } from "./sql.js";

const photo = (name: string) => `/photos/${name}.webp`;

/** The first Saturday of a month, at least `atLeast` days from today. */
function firstSaturday(clock: SampleClock, atLeast: number): string {
  let date = clock.next(5, atLeast);
  while (Number(date.slice(8)) > 7) date = addDays(date, 7);
  return date;
}

const DOUGH_CLASS = `Everything we know about pizza dough, in two and a half hours. You'll mix one batch by hand, stretch a second one that's had its three days, and bake it in the big oven with Odile beside you telling you when.

## What happens

- **Ten o'clock:** coffee, aprons, and why flour matters more than you'd think.
- **Half past:** hands in the bowl. It's meant to be that sticky.
- **Eleven:** stretching. The first one always tears. That's why there are three each.
- **Noon:** ninety seconds in the oven, then we sit down and eat them.

You go home with a ball of dough, the recipe, and a scraper you'll wonder how you managed without.

## Good to know

Come hungry and in shoes that can take a bit of flour. Children over ten are welcome with a grown-up. If you don't eat gluten this one isn't for you, and we're sorry: there's flour in the air by eleven.`;

const SUPPER = `One long table, one menu, and nobody has to choose anything. We set out plates to pass around, and you meet the people sitting next to you.

> Bring someone you'd like to talk to for three hours. Or come by yourself, plenty do.

There are four courses, and they depend on the week. It always starts with bread from that morning and always ends with something from the oven that needs a spoon. Kit makes something cold to go with each one, and there's coffee after.

Tell us about allergies when you sign up. With a few days' notice we can cook around nearly anything.`;

const COFFEES = `Six coffees from farms you could walk across in ten minutes, brewed by Kit, who writes to most of the people who grow them.

You'll get two that taste of fruit, two that taste of chocolate and two that start arguments, with something sweet from the oven halfway through. No scoring, and no slurping unless you'd like to. If you find one you love, we can usually get you a bag.`;

const BREAD = `For anyone whose loaf came out like a doorstop. We start a dough together, shape one that's ready, and talk about the only four things that go wrong.

You take home a loaf you baked, a jar of our starter, which is older than the restaurant, and a page of notes that fits on the fridge.`;

export function restaurantEvents(clock: SampleClock): SampleTable[] {
  const dough = firstSaturday(clock, 2);
  const supper = clock.next(6, 3);
  const stories = clock.next(3, 1);
  const coffees = clock.next(2, 9);
  const kids = clock.next(6, 12);
  const bread = firstSaturday(clock, 34);
  const pastDough = firstSaturday(clock, -33);
  const pastSupper = clock.next(6, -24);
  const pastStories = clock.next(3, -10);
  const storiesAbout = "Neighbours, a stool by the oven, and one true story each. The kitchen stays open until the last one's told.";

  const events: SampleRow[] = [
    event("true-stories", "True stories, five minutes each", storiesAbout, "From eight. Put your name in the flour tin if you'd like to tell one, and keep it to five minutes, because there's a bell. There's no charge and no need to book, but the tables nearest the oven go first.", "evening", clock.at(stories, "20:00"), clock.at(stories, "22:00"), { signup: "none" }),
    event("dough-class", "Dough class", "Two and a half hours, three pizzas each, and flour everywhere. You eat what you make.", DOUGH_CLASS, "class", clock.at(dough, "10:00"), clock.at(dough, "12:30"), { price: 6500, note: "with lunch and an apron", capacity: 12, max: 4 }),
    event("sunday-supper", "Sunday supper", "One long table and one menu. You sit down with strangers and leave with their phone numbers.", SUPPER, "shared-table", clock.at(supper, "17:30"), clock.at(supper, "20:30"), { price: 5800, note: "for four courses", capacity: 30, max: 8 }),
    event("six-small-farms", "Six coffees from small farms", "Kit brews six coffees you won't find in a shop, and tells you who grew them.", COFFEES, "pour-over", clock.at(coffees, "16:00"), clock.at(coffees, "17:30"), { price: 2800, note: "with something sweet", capacity: 16, max: 4 }),
    event("small-hands", "Small hands, big pizza", "For ages five to ten. They make it, they bake it, and you get a coffee in peace.", "An hour and a half of flour, shapes and far too much cheese. One grown-up stays with every two children, and gets a coffee and a pastry. We keep the oven end to ourselves.", "dough", clock.at(kids, "10:00"), clock.at(kids, "11:30"), { price: 2500, note: "for each child", capacity: 14, max: 5 }),
    event("bread-for-beginners", "Bread for absolute beginners", "Bring a loaf that went wrong. Leave with one that didn't.", BREAD, "loaves", clock.at(bread, "10:00"), clock.at(bread, "13:00"), { price: 7000, note: "with a jar of starter", capacity: 12, max: 4 }),
    event("dough-class-last", "Dough class", "Two and a half hours, three pizzas each, and flour everywhere.", DOUGH_CLASS, "class", clock.at(pastDough, "10:00"), clock.at(pastDough, "12:30"), { price: 6500, note: "with lunch and an apron", capacity: 12, max: 4 }),
    event("sunday-supper-last", "Sunday supper", "One long table and one menu.", SUPPER, "shared-table", clock.at(pastSupper, "17:30"), clock.at(pastSupper, "20:30"), { price: 5800, note: "for four courses", capacity: 30, max: 8 }),
    event("true-stories-last", "True stories, five minutes each", storiesAbout, "", "evening", clock.at(pastStories, "20:00"), clock.at(pastStories, "22:00"), { signup: "none" }),
    { ...event("mozzarella", "Mozzarella, by hand", "Hot water, cold hands, and about four minutes when it all happens at once.", "", null, clock.at(clock.next(5, 47), "11:00"), null, { price: 6000, capacity: 10, max: 2 }), status: "draft" },
  ];

  // Who's coming: [event, person, how many, note, status].
  const guests: SampleRow[] = [];
  const coming = (id: string, parties: readonly number[], from: number, status: "going" | "came", notes: Readonly<Record<number, string>> = {}) => {
    for (const [index, party] of parties.entries()) {
      const guest = person(from + index * 3);
      guests.push({ id: `guest-${id}-${index + 1}`, event_id: `event-${id}`, name: guest.name, email: guest.email, phone: index % 3 === 0 ? guest.phone : null, party_size: party, notes: notes[index] ?? null, status, created_at: clock.minutes(-60 * (6 + index * 19)) });
    }
  };
  coming("dough-class", [2, 1, 2, 1, 3], 3, "going", { 0: "He thinks he's coming to help us move a table.", 2: "One of us can't have dairy." });
  coming("sunday-supper", [2, 4, 1, 2, 6, 2, 1, 3, 2], 1, "going", { 1: "Two vegetarians.", 2: "Coming by myself. Seat me next to someone who talks.", 4: "Nut allergy, serious." });
  coming("six-small-farms", [2, 2, 4, 1, 2, 2, 3], 5, "going", { 2: "Could we sit together?" });
  coming("small-hands", [3, 2, 1, 2], 8, "going", { 0: "Three children and one very tired parent." });
  coming("bread-for-beginners", [1, 2], 11, "going");
  coming("dough-class-last", [2, 2, 1, 3, 2, 2], 2, "came");
  coming("sunday-supper-last", [4, 2, 2, 5, 1, 2, 6, 2, 3], 4, "came");
  return [
    { table: "events_events", rows: events },
    { table: "events_guests", rows: guests },
  ];
}

function event(
  id: string,
  title: string,
  summary: string,
  body: string,
  picture: string | null,
  startsAt: string,
  endsAt: string | null,
  { price, note = "", capacity, max = 6, signup = "here" }: { readonly price?: number; readonly note?: string; readonly capacity?: number; readonly max?: number; readonly signup?: "here" | "none" },
): SampleRow {
  const alts: Record<string, string> = {
    evening: "A table for two under a wooden lamp, against a dark green wall",
    class: "Rounds of dough and a rolling pin on a floured wooden table",
    "shared-table": "A long wooden table set outside, with candles and a string of lights above it",
    "pour-over": "Hot water poured from a kettle into a glass coffee jug",
    dough: "An uncooked pizza with tomato, mozzarella and basil on a floured board",
    loaves: "Three dark sourdough loaves dusted with flour",
  };
  return {
    id: `event-${id}`,
    slug: id,
    title,
    summary,
    body,
    image_url: picture ? photo(picture) : null,
    image_alt: picture ? alts[picture] : "",
    starts_at: startsAt,
    ends_at: endsAt,
    price_minor: price ?? null,
    price_note: note,
    signup,
    capacity: capacity ?? null,
    max_party: max,
    status: "published",
  };
}

const BACK_ROOM = `The back room has its own door, its own coat stand and a table for twenty-two that a neighbour made from old barn boards.

## What you get

- The room to yourselves for three hours. More if nobody's after you.
- A menu we settle with you beforehand: four courses to share, or six.
- Someone who looks after your table and nobody else's.
- Whatever you bring for the walls. We have a ladder.

> We had our wedding dinner there and nobody wanted to leave. In the end they brought us toast.`;

const WHOLE_PLACE = `On Mondays we close at three, and after that the place can be yours: the oven, the counter, the patio and all of us.

It fits **sixty people seated or ninety standing**. We've done weddings, farewells, launches, and one very competitive pasta tournament.

Tell us the date, roughly how many of you, and what sort of evening you'd like. We'll come back within a day with a menu and a price that covers everything, so there's nothing to add up afterwards.`;

const VAN = `The small oven lives on a trailer. We tow it to your place, light it two hours before you eat, and cook until people stop asking.

## What we need from you

- A flat spot about the size of two parked cars, outside or under something high.
- A normal power outlet for the lights. The oven runs on wood.
- At least forty people. It takes the same two cooks for ten, and it isn't fair on you.

We bring plates, tables, a tent if it rains, and take the rubbish away with us.`;

export function restaurantServices(): SampleTable[] {
  const item = (id: string, group: string, name: string, summary: string, body: string, picture: string, alt: string, price: readonly [string, number | null], rest: SampleRow = {}): SampleRow => ({
    id: `service-${id}`,
    group_id: group,
    slug: id,
    name,
    summary,
    body,
    image_url: photo(picture),
    image_alt: alt,
    price_kind: price[0],
    price_minor: price[1],
    is_bookable: false,
    ...rest,
  });
  return [
    {
      table: "services_groups",
      rows: [
        { id: "group-here", name: "At our place", description: "For twelve people or for ninety.", position: 1 },
        { id: "group-there", name: "At your place", description: "We bring the oven, or lunch.", position: 2 },
      ],
    },
    {
      table: "services_items",
      rows: [
        item("back-room", "group-here", "The back room", "A table for twenty-two, with its own door and nobody else's noise.", BACK_ROOM, "supper", "A long wooden table set with white plates, jars and candles", ["person", 6500], {
          audience: "12 to 22 people",
          duration_minutes: 180,
          prices: [
            { id: "drinks", label: "A cold drink made for each course", minor: 1800, unit: "person" },
            { id: "cake", label: "A cake from our own oven", minor: 5800, unit: "" },
          ],
          price_note: "There's no fee for the room. On Fridays and Saturdays we ask for a deposit, which comes off the bill.",
          is_bookable: true,
          is_featured: true,
          position: 1,
        }),
        item("whole-place", "group-here", "The whole place", "Mondays after three. Sixty seated, ninety standing, and the oven's yours.", WHOLE_PLACE, "room", "A long wooden counter with bentwood chairs, and the open kitchen behind it", ["ask", null], { audience: "40 to 90 people", is_featured: true, position: 2 }),
        item("class-of-your-own", "group-here", "A class of your own", "A table of flour, two cooks to answer questions, and lunch is what you made.", "The [dough class](to:events.index), but it's only you. Good for teams who are tired of escape rooms, and for families with a school holiday to fill.\n\nWe start at a time that suits you, any morning from Tuesday to Friday. Everyone goes home with dough and a recipe.", "class", "Rounds of dough and a rolling pin on a floured wooden table", ["person", 8500], { audience: "8 to 14 people", duration_minutes: 150, is_bookable: true, is_featured: true, position: 3 }),
        item("travelling-oven", "group-there", "The travelling oven", "A wood oven on a trailer, two cooks, and pizza until people stop asking.", VAN, "peel", "A pizza on a long peel in front of the embers", ["from", 180000], { audience: "40 people or more", is_featured: true, position: 1 }),
        item("office-trays", "group-there", "Trays for the office", "Hot lunch for ten or more, with plates, forks and nothing to wash up.", "Two pastas, a salad, bread and something sweet, labelled so nobody has to ask what's in it. Order by four the day before and we bring it between half past eleven and one.\n\nTell us how many eat meat and we'll do the sums.", "pesto", "Pesto pasta with tomatoes in a white bowl", ["person", 1900], { audience: "10 people or more", position: 2 }),
        item("cake-with-a-name", "group-there", "A cake with a name on it", "Tall tiramisù or baked cheesecake, for ten to thirty. Give us four days.", "Odile makes them and Wren writes the names, because Odile's handwriting looks like a doctor's.\n\nTell us the name, the date and how many people. Collect it any time after noon, or have it brought to your table after the pasta.", "cheesecake", "A slice of blueberry cheesecake on a plate", ["from", 5800], { audience: "10 to 30 people", button_href: "to:forms.form/order-a-cake", button_label: "Order yours", position: 3 }),
      ],
    },
  ];
}
