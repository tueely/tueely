// The sample restaurant's menu: sections, dishes and their choices.
import { catalogTables, type SampleChoice, type SampleCount, type SampleSection } from "./catalog.js";
import type { SampleClock } from "./clock.js";
import { KIT, TOMAS, WREN } from "./people.js";
import type { SampleTable } from "./sql.js";

const CHOICES = {
  base: { name: "Base", min: 1, max: 1, options: [["Classic", 0], ["Gluten-free", 400]] },
  toppings: { name: "Add something", min: 0, max: 4, options: [["Extra mozzarella", 300], ["Hot honey", 200], ["Anchovies", 300], ["Spiced lamb", 450], ["Fried egg", 250]] },
  pasta: { name: "Size", min: 1, max: 1, options: [["Regular", 0], ["Sharing, for two", 1500]] },
  milk: { name: "Milk", min: 1, max: 1, options: [["Whole", 0], ["Oat", 75], ["Almond", 75], ["None", 0]] },
  greens: { name: "Add to it", min: 0, max: 3, options: [["Half an avocado", 350], ["Soft egg", 250], ["Roast chicken", 500]] },
  onTop: { name: "On top", min: 0, max: 3, options: [["Blueberries", 300], ["Whipped cream", 200], ["More maple syrup", 150]] },
  sides: { name: "With", min: 1, max: 1, options: [["Fries", 0], ["Green salad", 0], ["Sweet potato fries", 200]] },
} as const satisfies Readonly<Record<string, SampleChoice>>;

/** How what's counted got to today's number. */
const COUNTED = {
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
} as const satisfies Readonly<Record<string, readonly SampleCount[]>>;

export const SECTIONS: readonly SampleSection[] = [
  {
    id: "pizza",
    name: "Pizza",
    about: "Three-day dough, ninety seconds in the wood oven.",
    items: [
      { id: "margherita", name: "Margherita", about: "San Marzano tomato, fior di latte, basil from the window box, olive oil.", price: 1800, photo: "margherita", tags: ["vegetarian"], choices: [CHOICES.base, CHOICES.toppings], featured: true, cost: 420, popular: 14 },
      { id: "spinach-ricotta", name: "Spinach & whipped ricotta", about: "Wilted spinach, garlic, lemon zest and spoonfuls of cold ricotta after the bake.", price: 2100, photo: "spinach-ricotta", tags: ["vegetarian"], choices: [CHOICES.base, CHOICES.toppings], featured: true, cost: 510, popular: 9 },
      { id: "forest-mushroom", name: "Forest mushroom", about: "Roasted mushrooms, garlic greens, and small balls of cold mozzarella after the bake.", price: 2200, photo: "mushroom", tags: ["vegetarian"], choices: [CHOICES.base, CHOICES.toppings], cost: 560, popular: 8 },
      { id: "four-cheese", name: "Four cheese", about: "Mozzarella, gorgonzola, fontina and pecorino, with chestnut honey on the side.", price: 2300, photo: "four-cheese", tags: ["vegetarian"], choices: [CHOICES.base, CHOICES.toppings], cost: 640, popular: 7 },
      { id: "paneer-herbs", name: "Spiced paneer & herbs", about: "Paneer, crumbled feta, green chilli, and a fistful of parsley and mint.", price: 2200, photo: "paneer", tags: ["vegetarian", "spicy"], choices: [CHOICES.base, CHOICES.toppings], cost: 590, popular: 6 },
    ],
  },
  {
    id: "pasta",
    name: "Pasta",
    about: "Rolled every morning, except the penne.",
    items: [
      { id: "prawn-spaghetti", name: "Prawn spaghetti", about: "Tiger prawns, cherry tomatoes, garlic, chilli and plenty of spring onion.", price: 2600, photo: "prawn-spaghetti", tags: ["spicy"], choices: [CHOICES.pasta], featured: true, cost: 820, popular: 10 },
      { id: "sunday-ragu", name: "Sunday ragù", about: "Beef shin, cooked overnight in the oven as it cools, and tossed through penne.", price: 2400, photo: "ragu", choices: [CHOICES.pasta], featured: true, cost: 690, popular: 12 },
      { id: "beef-ribbons", name: "Beef & mushroom ribbons", about: "Seared beef, mushrooms, blistered tomatoes and spinach, on wide pasta rolled this morning.", price: 2500, photo: "ribbons", choices: [CHOICES.pasta], cost: 760, popular: 6 },
      { id: "pesto-farfalle", name: "Pesto farfalle", about: "Basil, pine nuts and pecorino, with sweet tomatoes. Nice cold the next day, too.", price: 2100, photo: "pesto", tags: ["vegetarian"], choices: [CHOICES.pasta], cost: 470, popular: 6 },
    ],
  },
  {
    id: "from-the-fire",
    name: "From the fire",
    about: "Slower things for the middle of the table, and something green beside them.",
    items: [
      { id: "roast-chicken", name: "Whole roast chicken", about: "Brined for a day, and brought to the table in the pan it was roasted in. Feeds two or three.", price: 4200, photo: "roast-chicken", tags: ["gluten-free"], cost: 1350, popular: 6 },
      { id: "cedar-salmon", name: "Cedar salmon", about: "Cooked on the plank, with courgette, a warm tomato dressing and black vinegar.", price: 3100, photo: "salmon", tags: ["gluten-free"], cost: 1080, popular: 5 },
      { id: "oven-burger", name: "Oven burger", about: "Two smashed patties, cheddar, pickles and burger sauce on our own bun.", price: 1900, photo: "burger", choices: [CHOICES.sides], cost: 560, popular: 11 },
      { id: "sourdough-salad", name: "Sourdough salad", about: "Crisp leaves, golden tomatoes, a lot of parmesan, and croutons from yesterday's loaf.", price: 1500, photo: "salad", tags: ["vegetarian"], choices: [CHOICES.greens], cost: 360, popular: 7 },
    ],
  },
  {
    id: "brunch",
    name: "Brunch",
    about: "Until three o'clock, every day.",
    from: "08:00",
    until: "15:00",
    items: [
      { id: "tall-stack", name: "The tall stack", about: "Buttermilk pancakes, banana, and maple syrup from up the road.", price: 1700, photo: "pancakes", tags: ["vegetarian"], choices: [CHOICES.onTop], cost: 310, popular: 9 },
      { id: "egg-on-toast", name: "Fried egg on toast", about: "One very good egg, smashed avocado and chilli flakes on seeded bread.", price: 1300, photo: "egg-toast", tags: ["vegetarian"], choices: [CHOICES.greens], cost: 260, popular: 8 },
      { id: "greens-and-eggs", name: "Greens & soft eggs", about: "Avocado, spinach and two soft eggs on dark rye.", price: 1600, photo: "avocado-toast", tags: ["vegetarian"], choices: [CHOICES.greens], cost: 340, popular: 7 },
    ],
  },
  {
    id: "sweet",
    name: "Something sweet",
    about: "Made here. Ask what else came out of the oven.",
    items: [
      { id: "tiramisu", name: "Tiramisù", about: "Made the night before, so the coffee has time to do its work.", price: 1100, photo: "tiramisu", tags: ["vegetarian"], featured: true, cost: 240, popular: 11 },
      { id: "blueberry-cheesecake", name: "Blueberry cheesecake", about: "Baked, on a ginger biscuit base, with blueberries on top.", price: 1200, photo: "cheesecake", tags: ["vegetarian"], cost: 270, popular: 7 },
      { id: "brownie-sundae", name: "Brownie sundae", about: "Warm brownie, vanilla ice cream and hot caramel poured at the table.", price: 1200, photo: "sundae", tags: ["vegetarian"], cost: 260, popular: 6 },
      { id: "panna-cotta", name: "Strawberry panna cotta", about: "Cream set with agar instead of gelatine, under a layer of strawberries.", price: 1000, photo: "panna-cotta", tags: ["vegetarian", "gluten-free"], soldOut: true, cost: 190, popular: 4 },
    ],
  },
  {
    id: "drinks",
    name: "Coffee & cold drinks",
    about: "Coffee from seven. The cold ones are squeezed and steeped here.",
    items: [
      { id: "flat-white", name: "Flat white", about: "Two shots, silky milk.", price: 475, photo: "flat-white", tags: ["vegetarian"], choices: [CHOICES.milk], cost: 95, popular: 16 },
      { id: "iced-coffee", name: "Iced coffee", about: "Slow-brewed overnight, with a pour of cream.", price: 550, photo: "iced-coffee", choices: [CHOICES.milk], cost: 110, popular: 8 },
      { id: "lemon-mint", name: "Lemon & mint cooler", about: "Lemons squeezed when you order, with mint, soda and a lot of ice.", price: 650, photo: "lemon-mint", tags: ["vegan"], cost: 130, popular: 8 },
      { id: "smoked-iced-tea", name: "Smoked iced tea", about: "Black tea, maple and orange, in a glass filled with smoke from the oven.", price: 700, photo: "iced-tea", tags: ["vegan"], cost: 120, popular: 6 },
      { id: "pomegranate-thyme", name: "Pomegranate & thyme", about: "Pomegranate and orange over crushed ice, with thyme from the window box.", price: 750, photo: "pomegranate", tags: ["vegan"], cost: 190, popular: 7 },
    ],
  },
  {
    id: "to-take-home",
    name: "To take home",
    about: "From the counter by the door, until it's gone.",
    items: [
      { id: "country-loaf", name: "Country loaf", about: "Our everyday sourdough, sliced or whole. Out of the oven at seven.", price: 900, photo: "loaf", tags: ["vegan"], stock: [14, 6], counted: COUNTED["country-loaf"], unit: "800 g", cost: 170, popular: 10 },
      { id: "dark-rye", name: "Dark rye", about: "Dense, malty, and better on the second day.", price: 1000, photo: "loaves", tags: ["vegan"], stock: [4, 5], counted: COUNTED["dark-rye"], unit: "900 g", cost: 190, popular: 5 },
      { id: "pizza-kit", name: "Pizza kit for two", about: "Two balls of dough, sauce, mozzarella and basil, with instructions that work in any oven.", price: 2400, was: 2800, photo: "pizza-box", tags: ["vegetarian", "new"], stock: [9, 3], counted: COUNTED["pizza-kit"], unit: "makes two", cost: 780, popular: 5 },
    ],
  },
  {
    id: "larder",
    name: "From the larder",
    about: "What we reach for all day, in jars. It keeps, and it travels.",
    items: [
      { id: "hot-honey", name: "Hot honey", about: "The one that goes on the spinach pizza. Good on cheese, toast and most mistakes.", price: 1400, soldBy: [["the cheese shop on Fletcher Street", "https://example.com/hot-honey"]], tags: ["vegetarian"], stock: [26, 8], unit: "250 ml", cost: 480, popular: 2 },
      { id: "chilli-oil", name: "Chilli oil", about: "Crisp garlic, fennel seed, and enough heat to notice.", price: 1300, tags: ["vegan"], stock: [19, 8], unit: "250 ml", cost: 410, popular: 2 },
      { id: "pizza-flour", name: "Our pizza flour", about: "The blend we use ourselves, with the three-day recipe on the bag.", price: 1100, tags: ["vegan"], stock: [31, 10], unit: "2 kg", cost: 330, popular: 1 },
      { id: "oven-apron", name: "The apron", about: "Heavy cotton with two pockets, and already the colour of tomato.", price: 4200, stock: [7, 3], unit: "one size", cost: 1650, popular: 1 },
    ],
  },
];

/** What it costs to post something from the larder. */
export const RESTAURANT_SHIPPING = {
  on: true,
  rates: [
    { id: "standard", on: true, name: "Standard", places: ["CA"], priceMinor: 1200, eachMinor: 300, freeOverMinor: 9000, takes: "4 to 8 working days", taxRate: null },
    { id: "express", on: true, name: "Express", places: ["CA"], priceMinor: 2400, eachMinor: 300, freeOverMinor: 0, takes: "2 working days", taxRate: null },
  ],
  categories: ["larder"],
  isTaxed: true,
  note: "We post on Mondays, when the kitchen's quiet, and on Thursdays.",
} as const;

export const restaurantCatalog = (clock: SampleClock): SampleTable[] => catalogTables(clock, SECTIONS);
