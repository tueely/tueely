// The sample restaurant's menu: sections, dishes and their choices.
import type { SampleClock } from "./clock.js";
import { KIT, TOMAS, WREN } from "./people.js";
import { numbered, type SampleRow, type SampleTable } from "./sql.js";

interface Dish {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly price: number;
  readonly photo?: string;
  readonly tags?: readonly string[];
  readonly choices?: readonly (keyof typeof CHOICES)[];
  readonly featured?: boolean;
  readonly soldOut?: boolean;
  /** Counted things from the counter: how many there are, and when to warn. */
  readonly stock?: readonly [count: number, warnAt: number];
  readonly unit?: string;
  readonly was?: number;
  readonly cost: number;
  /** How often it's ordered, for the sample orders. */
  readonly popular: number;
}

interface Section {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly from?: string;
  readonly until?: string;
  readonly dishes: readonly Dish[];
}

/** Groups of choices: what they're called, how many to pick, and what each adds. */
const CHOICES = {
  base: { name: "Base", min: 1, max: 1, options: [["Classic", 0], ["Gluten-free", 400]] },
  toppings: { name: "Add something", min: 0, max: 4, options: [["Extra mozzarella", 300], ["Hot honey", 200], ["Anchovies", 300], ["Fennel sausage", 450], ["Fried egg", 250]] },
  pasta: { name: "Size", min: 1, max: 1, options: [["Regular", 0], ["Sharing, for two", 1500]] },
  milk: { name: "Milk", min: 1, max: 1, options: [["Whole", 0], ["Oat", 75], ["Almond", 75], ["None", 0]] },
  greens: { name: "Add to it", min: 0, max: 3, options: [["Half an avocado", 350], ["Soft egg", 250], ["Smoked bacon", 450]] },
  sides: { name: "With", min: 1, max: 1, options: [["Fries", 0], ["Green salad", 0], ["Sweet potato fries", 200]] },
} as const;

export const SECTIONS: readonly Section[] = [
  {
    id: "pizza",
    name: "Pizza",
    about: "Three-day dough, ninety seconds in the wood oven.",
    dishes: [
      { id: "margherita", name: "Margherita", about: "San Marzano tomato, fior di latte, basil from the window box, olive oil.", price: 1800, photo: "margherita", tags: ["vegetarian"], choices: ["base", "toppings"], featured: true, cost: 420, popular: 14 },
      { id: "spinach-ricotta", name: "Spinach & whipped ricotta", about: "Wilted spinach, garlic, lemon zest and spoonfuls of cold ricotta after the bake.", price: 2100, photo: "spinach-ricotta", tags: ["vegetarian"], choices: ["base", "toppings"], featured: true, cost: 510, popular: 9 },
      { id: "forest-mushroom", name: "Forest mushroom", about: "Roasted mushrooms, fontina, thyme and a little cream. No tomato.", price: 2200, photo: "mushroom", tags: ["vegetarian"], choices: ["base", "toppings"], cost: 560, popular: 8 },
      { id: "four-cheese", name: "Four cheese", about: "Mozzarella, gorgonzola, fontina and pecorino, with chestnut honey on the side.", price: 2300, photo: "four-cheese", tags: ["vegetarian"], choices: ["base", "toppings"], cost: 640, popular: 7 },
      { id: "sunday-morning", name: "Sunday morning", about: "Two eggs baked on top, olives, bacon and smoked mozzarella. Good at any hour.", price: 2200, photo: "breakfast-pizza", choices: ["base", "toppings"], cost: 590, popular: 6 },
    ],
  },
  {
    id: "pasta",
    name: "Pasta",
    about: "Rolled every morning, except the penne.",
    dishes: [
      { id: "prawn-spaghetti", name: "Prawn spaghetti", about: "Tiger prawns, cherry tomatoes, garlic, white wine and plenty of parsley.", price: 2600, photo: "prawn-spaghetti", choices: ["pasta"], featured: true, cost: 820, popular: 10 },
      { id: "sunday-ragu", name: "Sunday ragù", about: "Beef and pork, cooked overnight in the oven as it cools, over wide ribbons.", price: 2400, photo: "ragu", choices: ["pasta"], featured: true, cost: 690, popular: 12 },
      { id: "penne-arrabbiata", name: "Penne all'arrabbiata", about: "Tomato, garlic and as much chilli as we think you can take.", price: 1900, photo: "penne", tags: ["vegan", "spicy"], choices: ["pasta"], cost: 380, popular: 6 },
      { id: "pesto-farfalle", name: "Pesto farfalle", about: "Basil, pine nuts and pecorino, with sweet tomatoes. Nice cold the next day, too.", price: 2100, photo: "pesto", tags: ["vegetarian"], choices: ["pasta"], cost: 470, popular: 6 },
    ],
  },
  {
    id: "from-the-fire",
    name: "From the fire",
    about: "Slower things, for the middle of the table.",
    dishes: [
      { id: "roast-chicken", name: "Whole roast chicken", about: "Brined for a day, roasted over potatoes that catch everything. Feeds two or three.", price: 4200, photo: "roast-chicken", tags: ["gluten-free"], cost: 1350, popular: 6 },
      { id: "cedar-salmon", name: "Cedar salmon", about: "Cooked on the plank, with courgette, a warm tomato dressing and black vinegar.", price: 3100, photo: "salmon", tags: ["gluten-free"], cost: 1080, popular: 5 },
      { id: "oven-burger", name: "Oven burger", about: "Two smashed patties, cheddar, pickles and burger sauce on our own bun.", price: 1900, photo: "burger", choices: ["sides"], cost: 560, popular: 11 },
      { id: "chicken-salad", name: "Chicken & sourdough salad", about: "Roast chicken, crisp leaves, golden tomatoes and croutons from yesterday's loaf.", price: 1800, photo: "chicken-salad", choices: ["greens"], cost: 480, popular: 7 },
    ],
  },
  {
    id: "brunch",
    name: "Brunch",
    about: "Until three o'clock, every day.",
    from: "08:00",
    until: "15:00",
    dishes: [
      { id: "tall-stack", name: "The tall stack", about: "Buttermilk pancakes, brown butter and maple syrup from up the road.", price: 1700, photo: "pancakes", tags: ["vegetarian"], choices: ["greens"], cost: 310, popular: 9 },
      { id: "egg-on-toast", name: "Fried egg on toast", about: "One very good egg, smashed avocado and chilli flakes on seeded bread.", price: 1300, photo: "egg-toast", tags: ["vegetarian"], choices: ["greens"], cost: 260, popular: 8 },
      { id: "greens-and-eggs", name: "Greens & soft eggs", about: "Avocado, spinach and two soft eggs on dark rye.", price: 1600, photo: "avocado-toast", tags: ["vegetarian"], choices: ["greens"], cost: 340, popular: 7 },
    ],
  },
  {
    id: "sweet",
    name: "Something sweet",
    about: "Made here. Ask what else came out of the oven.",
    dishes: [
      { id: "tiramisu", name: "Tiramisù", about: "Made the night before, so the coffee has time to do its work.", price: 1100, photo: "tiramisu", tags: ["vegetarian"], featured: true, cost: 240, popular: 11 },
      { id: "blueberry-cheesecake", name: "Blueberry cheesecake", about: "Baked, on a ginger biscuit base, with blueberries on top.", price: 1200, photo: "cheesecake", tags: ["vegetarian"], cost: 270, popular: 7 },
      { id: "brownie-sundae", name: "Brownie sundae", about: "Warm brownie, vanilla ice cream and hot caramel poured at the table.", price: 1200, photo: "sundae", tags: ["vegetarian"], cost: 260, popular: 6 },
      { id: "panna-cotta", name: "Strawberry panna cotta", about: "Set cream with strawberries, in a jar.", price: 1000, photo: "panna-cotta", tags: ["gluten-free"], soldOut: true, cost: 190, popular: 4 },
    ],
  },
  {
    id: "drinks",
    name: "Coffee & bar",
    about: "Coffee from seven, cocktails from five.",
    dishes: [
      { id: "flat-white", name: "Flat white", about: "Two shots, silky milk.", price: 475, photo: "flat-white", tags: ["vegetarian"], choices: ["milk"], cost: 95, popular: 16 },
      { id: "iced-coffee", name: "Iced coffee", about: "Slow-brewed overnight, with a pour of cream.", price: 550, photo: "iced-coffee", choices: ["milk"], cost: 110, popular: 8 },
      { id: "lemon-thyme", name: "Lemon & thyme spritz", about: "Gin, lemon, thyme and soda. Or without the gin.", price: 1500, photo: "cocktails", cost: 330, popular: 6 },
      { id: "oven-old-fashioned", name: "Smoked old fashioned", about: "Bourbon, maple and orange, with a little smoke from the oven.", price: 1700, photo: "old-fashioned", cost: 420, popular: 5 },
      { id: "house-red", name: "House red, by the glass", about: "Whatever we're drinking this month. Ask.", price: 1300, photo: "wine", cost: 350, popular: 7 },
    ],
  },
  {
    id: "to-take-home",
    name: "To take home",
    about: "From the counter by the door, until it's gone.",
    dishes: [
      { id: "country-loaf", name: "Country loaf", about: "Our everyday sourdough, sliced or whole. Out of the oven at seven.", price: 900, photo: "loaf", tags: ["vegan"], stock: [14, 6], unit: "800 g", cost: 170, popular: 10 },
      { id: "dark-rye", name: "Dark rye", about: "Dense, malty, and better on the second day.", price: 1000, photo: "loaves", tags: ["vegan"], stock: [4, 5], unit: "900 g", cost: 190, popular: 5 },
      { id: "pizza-kit", name: "Pizza kit for two", about: "Two balls of dough, sauce, mozzarella and basil, with instructions that work in any oven.", price: 2400, was: 2800, photo: "box", tags: ["vegetarian", "new"], stock: [9, 3], unit: "makes two", cost: 780, popular: 5 },
    ],
  },
];

/** What someone can order, for sample orders: how often each is picked, and what its choices add. */
export const DISHES = SECTIONS.flatMap((section) =>
  section.dishes
    .filter((dish) => !dish.soldOut)
    .map((dish) => ({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      cost: dish.cost,
      popular: dish.popular,
      choices: (dish.choices ?? []).map((key) => CHOICES[key]),
    })),
);

/** What's counted, and how it got to today's number: days ago (or minutes, when it's today), the change, why, and who. */
const COUNTED: Readonly<Record<string, readonly (readonly [when: readonly [days: number, time: string] | number, change: number, reason: "received" | "sale" | "count" | "damaged", actor: string, note?: string])[]>> = {
  "country-loaf": [
    [[-2, "06:50"], 28, "received", KIT, "First bake"],
    [[-2, "10:12"], -2, "sale", WREN],
    [[-2, "12:40"], -9, "sale", WREN],
    [[-2, "21:50"], -4, "damaged", TOMAS, "Yesterday's, sent to the food bank"],
    [[-1, "06:45"], 24, "received", KIT, "First bake"],
    [[-1, "11:25"], -11, "sale", KIT],
    [[-1, "18:05"], -3, "sale", WREN],
    [[-1, "19:20"], -1, "sale", WREN],
  ],
  "dark-rye": [
    [[-2, "06:50"], 10, "received", KIT],
    [[-1, "13:15"], -5, "sale", WREN],
    [-24, -1, "count", TOMAS, "One went to table twelve"],
  ],
  "pizza-kit": [
    [[-2, "15:30"], 12, "received", TOMAS, "Boxed for the week"],
    [[-1, "17:40"], -2, "sale", WREN],
    [[-1, "20:10"], -1, "sale", KIT],
  ],
};

/** A barcode for a label the shop prints itself: numbers that start with 2 are kept for that. The last digit checks the others. */
function shopBarcode(number: number): string {
  const digits = `2${String(number).padStart(11, "0")}`;
  const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return `${digits}${(10 - (sum % 10)) % 10}`;
}

export function restaurantCatalog(clock: SampleClock): SampleTable[] {
  const items: SampleRow[] = [];
  const groups: SampleRow[] = [];
  const options: SampleRow[] = [];
  const counted = SECTIONS.flatMap((section) => section.dishes).filter((dish) => dish.stock);
  for (const section of SECTIONS) {
    for (const [index, dish] of section.dishes.entries()) {
      items.push({
        id: dish.id,
        category_id: section.id,
        name: dish.name,
        description: dish.about,
        price_minor: dish.price,
        image_url: dish.photo ? `/photos/${dish.photo}.webp` : null,
        position: index + 1,
        is_featured: dish.featured ?? false,
        is_sold_out: dish.soldOut ?? false,
        tags: dish.tags ? JSON.stringify(dish.tags) : null,
        slug: dish.id,
        unit_label: dish.unit ?? null,
        was_price_minor: dish.was ?? null,
        cost_minor: dish.cost,
        barcode: dish.stock ? shopBarcode(counted.indexOf(dish) + 1) : null,
        stock_count: dish.stock?.[0] ?? null,
        low_stock_at: dish.stock?.[1] ?? null,
        max_per_order: dish.stock ? 6 : null,
      });
      for (const [at, key] of (dish.choices ?? []).entries()) {
        const choice = CHOICES[key];
        const group = `${dish.id}-${key}`;
        groups.push({ id: group, item_id: dish.id, name: choice.name, min_select: choice.min, max_select: choice.max, position: at + 1 });
        choice.options.forEach(([name, price], place) => {
          options.push({ id: `${group}-${place + 1}`, group_id: group, name, price_minor: price, is_default: choice.min === 1 && place === 0, position: place + 1 });
        });
      }
    }
  }
  const movements = SECTIONS.flatMap((section) => section.dishes).flatMap((dish) => {
    const changes = COUNTED[dish.id] ?? [];
    return changes.map(([when, change, reason, actor, note], index) => ({
      item_id: dish.id,
      change,
      // What was left after it: today's number, less everything that came later.
      stock_after: (dish.stock?.[0] ?? 0) - changes.slice(index + 1).reduce((sum, [, later]) => sum + later, 0),
      reason,
      note: note ?? null,
      actor,
      created_at: typeof when === "number" ? clock.minutes(when) : clock.at(clock.day(when[0]), when[1]),
    }));
  });
  // Newest last, the way they'd have been written down.
  movements.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return [
    {
      table: "catalog_categories",
      rows: SECTIONS.map((section, index) => ({
        id: section.id,
        name: section.name,
        description: section.about,
        position: index + 1,
        slug: section.id,
        available_from: section.from ?? null,
        available_until: section.until ?? null,
      })),
    },
    { table: "catalog_items", rows: items },
    { table: "catalog_option_groups", rows: groups },
    { table: "catalog_options", rows: options },
    { table: "catalog_stock_movements", rows: numbered(movements) },
  ];
}
