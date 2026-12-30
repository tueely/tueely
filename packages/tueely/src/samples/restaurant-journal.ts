// The sample restaurant's journal: posts by the people who work there, and
// a few at each step on the way to being published.
import type { SampleClock } from "./clock.js";
import { INES, KIT, ODILE, TOMAS, WREN } from "./people.js";
import type { SampleRow, SampleTable } from "./sql.js";

const THREE_DAYS = `People ask what's in the dough. Flour, water, salt and a pinch of yeast you could lose under a fingernail. That's the whole list. The part you can't see in it is three days.

## Friday: mix it and walk away

We mix on Friday for Monday. The dough is wet and sulky and looks like a mistake. It gets twenty minutes in the machine and then it goes in the cold, where nothing appears to happen.

Something is happening. In the cold, yeast slows to a crawl, but the enzymes in the flour keep going. They turn starch into sugar, which is where the brown blisters come from, and they loosen the gluten, which is why it stretches when you ask it to.

## Saturday: do nothing

This is the hardest day to teach. New cooks always want to poke it.

> Good dough is mostly the ability to leave something alone.

## Sunday: ball it

We cut it at 260 grams and roll each piece tight, like tucking in a bedsheet. Then it's back in the cold, with some space, because it's going to want it.

## Monday: ninety seconds

It comes out two hours before we need it. Then flour on the bench, fingertips from the middle outwards, never the rim, and never a rolling pin. A rolling pin squeezes out everything you waited three days for.

![A pizza on a wooden board in front of the oven's fire](/photos/oven.webp "Second forty of ninety.")
![A margherita on a patterned plate](/photos/margherita.webp "Brown blisters: that's the sugar.")

The oven's at 430 degrees. The pizza is done before you've sat down.

## If you're doing this at home

You can. Your oven won't get this hot, and that's fine.

1. Mix 500 g of strong flour, 340 g of cold water, 12 g of salt and 1 g of dried yeast.
2. Leave it in the fridge for two days at least. Three is better. Five is showing off.
3. Put a heavy tray on the top shelf and the oven as high as it goes, for a full hour.
4. Stretch, top lightly, and slide it straight onto the tray.

Or come to the [dough class](to:events.index), and make your mistakes next to someone who has already made them.`;

const OLD_BREAD = `We bake about forty loaves a day and sell thirty-six. This is about the other four.

![Three dark loaves with seeds and flour on a black table](/photos/loaves.webp "Thursday's. The one on the left didn't make it to Friday.")

Bread doesn't go off, it goes hard, and hard bread is an ingredient. Half of Italian cooking is someone's grandmother refusing to throw a loaf away.

## Croutons, but proper ones

Tear it. Don't cut it: you want corners that catch. Toss with more olive oil than feels right, salt, and a crushed clove of garlic. Fifteen minutes at 180, shake once. Ours go in the sourdough salad, and some of them even get there.

## Bread soup

- Half a stale loaf, torn up
- Two tins of tomatoes
- One onion, three cloves of garlic
- A litre of stock, or water and confidence
- Basil, if you have it

Soften the onion slowly in a lot of oil. Garlic, tomatoes, stock, twenty minutes. Then the bread, off the heat, with a lid on for ten. It should be thick enough to hold up a spoon. More oil on top, and don't let anyone call it leftovers.

## Crumbs

Blitz whatever is left, toast the crumbs in a dry pan, and keep them in a jar. Put them on pasta instead of cheese. You'll go looking for them at midnight.`;

const RAGU = `By eleven at night the oven has dropped to about a hundred and forty degrees. It's no good for pizza and too hot to clean. For years that heat went up the chimney. Then we worked out that it's exactly what beef shin wants.

## What goes in

Beef shin, in pieces the size of your fist. Never mince: mince is for people in a hurry, and we have nine hours. It's browned hard on the stove first, in batches, until the bottom of the pan looks alarming.

Then onions, carrots, celery, a tube of tomato paste cooked until it goes from red to brick, a good splash of vinegar, and enough stock to come halfway up. A rind of parmesan. One star anise, which nobody can ever name.

![Copper pans hanging above an old iron stove](/photos/pans.webp "The big one, bottom left, is the ragù's. It's only on its hook for the photo.")

Lid on. Into the back of the oven. Lights out.

## What comes out

Odile opens the door at six, before the bread goes in, and she says that smell is why she's never late. You could cut the meat with a harsh word. We pull it apart, skim it, and let it sit until lunch, because ragù is like most of us and better once it's had a few hours to itself.

At home, do it at 140 with a heavy lid for five or six hours. Start after breakfast. You'll be [very popular](to:catalog.index) by dinner.`;

const NAMES = `I've been told I have a good memory. I don't. I lose my keys twice a week.

What I do is this: when you tell me your name I say it back to you, once, and then I look at something you're wearing. After that you're Marcus-with-the-green-scarf until spring, when I have to start again.

## The book

There is also a book. It's by the host stand, it's falling apart, and nobody else is allowed to touch it. It doesn't say anything private. It says things like *likes the wall*, *doesn't like the wall*, *had an exam on Thursday, ask*, *brings his own hot sauce and that's fine.*

People think service is about being quick. Being quick is nice. But nobody ever came back to a restaurant because the bread arrived ninety seconds sooner. They come back because someone was pleased to see them.

## So here's what helps me

- Book under the name you want to be called.
- Tell me if you've had good news. Tell me if you'd *hate* us to mention it.
- If something's wrong with your plate, say so while I can still fix it. You're not being difficult. You're giving me a chance.

And if I call you by the wrong name, blame the scarf.`;

const SMOKE = `It began as a joke. Somebody ordered an iced tea at the end of a slow Tuesday, and I held the glass upside down over the mouth of the oven while they were in the washroom.

They came back, took a sip, and ordered another one. Then they told their friends, which is how a joke ends up on a menu.

## How it works now

We've tidied it up. There's a small tray of maple chips just inside the oven door. The glass goes over them for ten seconds and comes out cloudy, and the ice and the tea go straight in. Smoke sticks to cold and wet things, so they do the rest.

- Black tea, made strong and left to go cold
- A spoon of dark maple syrup
- Orange peel, squeezed over and then dropped in
- Mint, because Odile's window box has too much of it

## At home

You don't need an oven like ours. Light the end of a cinnamon stick, put a glass over it until the smoke has nowhere left to go, then turn it the right way up and be quick. Your kitchen will smell of it until Thursday.`;

const PATIO = `The patio has been a summer thing since we opened. From this month it's an all-year thing.

There's a glass roof now, with panels that open when it's warm, and four heaters that run off the kitchen's spare heat. There are blankets in the chest by the door. We washed them, and we'll keep washing them.

It adds twenty-six seats, and we're keeping every one of them for people who walk in. No booking and no list. If there's a chair, it's yours.

![A long wooden table set outside, with candles and a string of lights above it](/photos/shared-table.webp "The first Saturday. Nobody asked for a blanket until ten.")

Bring something warm for later. Or borrow something: there are three jumpers in the chest that nobody has come back for.`;

const TOMATOES = `Once a year we close the kitchen for an afternoon, open every tin of tomatoes we can get hold of, and taste them cold, with a spoon, blindfolded. It's less fun than it sounds.

This year there were eleven. We scored them for sweetness, acid, and whether we'd finish the spoon.

## What we learned

The most expensive tin came sixth. The cheapest came last, and it earned it. The winner was the one we already buy, by a single point, which was both a relief and slightly suspicious, so we did it again the next day with fresh spoons. Same result.

## What to look for

1. **Whole, not chopped.** The good ones go in whole. The rest get chopped so you can't tell.
2. **A short list.** Tomatoes, juice, maybe a basil leaf. No sugar and no calcium.
3. **A bit of give.** Squeeze one. It should fall apart like it's relieved.

Then do as little as you can. Ours get crushed by hand with salt, and that's the sauce. It isn't cooked until it's on a pizza.`;

const COFFEE = `For a year the coffee machine lived beside the oven, which meant that at nine in the morning you ordered a flat white at thirty-five degrees. In January, some of you liked that more than the coffee.

It's moved. There's a counter by the window now, with its own grinder, its own queue, and four stools for people who aren't staying.

## What's new

- Filter coffee, a different one each week. Ask what's on.
- Iced, all year. We've stopped arguing about it.
- Yesterday's bread for half, until it runs out, which is about nine.

Bring your own cup if you have one. If you forget it here it goes on the shelf, and the shelf is getting full.`;

const WINDOW = `It weighs nine hundred kilos and it's eleven centimetres wider than our door. We only knew the first of those numbers.

The man who delivered it looked at the door, looked at the oven, and went to buy a coffee. When he came back we'd taken out the front window. It took six people, two planks and a borrowed trolley, and the whole street came to watch. Somebody brought biscuits.

It's clay and sand, with walls as thick as a loaf is long, and that's why it never quite goes cold. The one day a year we let it go out, it's still warm the next evening.

## Can you see the join?

You can. Bottom left, where the new putty is a slightly different white. We could paint it. We won't.`;

const STALKS = `Most kitchens throw them away. They're tougher than the caps, and nobody puts them in a photo. They also taste more of mushroom than the rest of the mushroom.

## What to do with them

Chop them small, smaller than you think. Fry them in a dry pan until they stop squeaking, because that's the water leaving. Only then butter, salt and a little thyme.

What you have now is about a third of what you started with, and it goes on toast, under an egg, or on a pizza. It's what's hiding under the cheese on [ours](to:catalog.index).

A spoonful from the freezer makes a soup taste as if somebody had been home all day.`;

const LONG_TABLE = `People ask me for a table for two, and then they see the long one and go quiet.

It seats eighteen. It isn't a table for two. But sit at the end of it on a wet Wednesday, and by the time the bread comes you'll have borrowed someone's newspaper. In a year I've seen one job offered, one flat found, and one marriage proposed, between two people who hadn't come in together. She said no. They're friends now, and they have the end by the window.

If you'd rather have all of it, [you can](to:bookings.index): up to eighteen of you, any day but Saturday. On Saturdays it belongs to whoever walks in.`;

const FIRST_NIGHT = `We opened on a Thursday, because nobody opens on a Thursday and we wanted to make our mistakes quietly. Forty people came. We had eleven chairs.

Here's what broke: the card machine, at ten past seven. A chair, which left us with ten. The dishwasher, which had been making a noise all week that Tomas called settling in. And the door, which sticks when it rains, and it rained.

## What held

The oven. It ate four bags of wood and never dropped a degree. And the dough, which had been waiting three days for someone to believe in it.

At one in the morning we sat on the floor and shared the last pizza. It was burnt down one side. I've had better ones since, and I can't remember any of them.`;

export function restaurantJournal(clock: SampleClock): SampleTable[] {
  const post = (id: string, title: string, excerpt: string, body: string, topic: string | null, author: readonly [string, string | null], cover: readonly [string, string] | null, daysAgo: number, rest: SampleRow = {}): SampleRow => ({
    id: `post-${id}`,
    slug: id,
    title,
    excerpt,
    body,
    topic_id: topic,
    author: author[0],
    staff_id: author[1],
    cover_url: cover ? `/photos/${cover[0]}.webp` : null,
    cover_alt: cover?.[1] ?? "",
    status: "published",
    published_at: clock.at(clock.day(-daysAgo), "09:00"),
    reading_minutes: Math.max(1, Math.round(body.split(/\s+/).length / 200)),
    updated_by: author[0],
    created_at: clock.at(clock.day(-daysAgo - 3), "14:20"),
    updated_at: clock.at(clock.day(-daysAgo), "09:00"),
    ...rest,
  });
  const odile = [ODILE, null] as const;
  const tomas = [TOMAS, "staff-tomas"] as const;
  const wren = [WREN, "staff-wren"] as const;
  const kit = [KIT, "staff-kit"] as const;
  const ines = [INES, "staff-ines"] as const;
  return [
    {
      table: "blog_topics",
      rows: [
        { id: "topic-oven", slug: "from-the-oven", name: "From the oven", description: "How we make what we make, and what went wrong first.", position: 1 },
        { id: "topic-recipes", slug: "recipes", name: "Recipes", description: "Tested in our kitchen, written for yours.", position: 2 },
        { id: "topic-people", slug: "people", name: "People", description: "Who's behind the counter, and what they think about all day.", position: 3 },
        { id: "topic-news", slug: "news", name: "News", description: "What's new at the restaurant.", position: 4 },
      ],
    },
    {
      table: "blog_posts",
      rows: [
        post("three-days", "Three days to make a pizza, ninety seconds to cook it", "What happens to our dough between Friday and Monday, why we mostly leave it alone, and how to do it in an ordinary oven.", THREE_DAYS, "topic-oven", odile, ["dough", "An uncooked pizza with tomato, mozzarella and basil on a floured board"], 4, { is_featured: true }),
        post("the-patio", "The patio is open all year now", "A glass roof, four heaters and a chest of blankets. Twenty-six more seats, all kept for people who walk in.", PATIO, "topic-news", ines, ["plants", "A green banquette under hanging plants"], 9),
        post("overnight-ragu", "The ragù that cooks while we sleep", "At eleven at night the oven is no good for pizza and too hot to clean. It turns out that's just what beef shin wants.", RAGU, "topic-recipes", tomas, ["ragu", "Penne in a dark beef sauce, on a white plate"], 16),
        post("how-i-remember-your-name", "How I remember your name", "I don't have a good memory. I have a method, a green scarf and a book that nobody else is allowed to touch.", NAMES, "topic-people", wren, ["evening", "A table for two under a wooden lamp, against a dark green wall"], 27),
        post("yesterdays-bread", "Four things to do with yesterday's bread", "Bread doesn't go off, it goes hard. Here's what we do with the loaves that don't sell.", OLD_BREAD, "topic-recipes", odile, ["loaf", "A cut sourdough loaf on a wooden board"], 38),
        post("a-little-smoke", "Why there's smoke in your iced tea", "It started as a joke on a slow Tuesday. Then they ordered another one.", SMOKE, "topic-people", kit, ["iced-tea", "Two tall glasses of iced tea with mint"], 52),
        post("eleven-tins", "We tasted eleven tins of tomatoes so you don't have to", "Blindfolded, with a spoon. The most expensive came sixth.", TOMATOES, "topic-oven", tomas, ["margherita", "A margherita pizza with basil leaves"], 71),
        post("coffee-by-the-window", "Coffee gets a counter of its own", "It used to live beside the oven, at thirty-five degrees. Now there's a grinder, a queue and four stools.", COFFEE, "topic-news", kit, ["coffees", "Cups of coffee between green plants"], 124),
        post("in-through-the-window", "The day the oven came in through the window", "Nine hundred kilos, and eleven centimetres wider than the door.", WINDOW, "topic-oven", tomas, ["fire", "A wood fire burning inside the brick oven"], 201),
        post("keep-the-stalks", "Keep the mushroom stalks", "Nobody puts them in a photo, and they taste more of mushroom than the rest of the mushroom.", STALKS, "topic-recipes", tomas, ["mushrooms", "Golden mushrooms and a knife on a wooden board"], 268),
        post("one-long-table", "Why there's one long table", "A job, a flat and a marriage proposal, all in a year, all at the same end of it.", LONG_TABLE, "topic-people", wren, ["brunch-table", "A long table covered with plates, seen from above"], 356),
        post("the-first-night", "Eleven chairs, and what broke on the first night", "The card machine, a chair, the dishwasher and the door. Not the oven.", FIRST_NIGHT, "topic-people", ines, null, 488),
        post("the-spring-menu", "What's coming in when the snow goes", "Asparagus, wild garlic, and the first eggs from the farm up the road.", "The first asparagus gets here in a van, wrapped in wet newspaper, about three weeks after everyone stops believing in it.\n\nThis year we're doing very little to it. A minute in the oven's mouth, brown butter, a soft egg.\n\nThere'll be wild garlic on the mushroom pizza, and the ragù takes a holiday until the evenings get cold again.", "topic-news", tomas, ["egg-toast", "A soft egg on toast"], -6),
        post("coffee-without-the-lecture", "How to choose a coffee without a lecture", "Three questions, none of them about altitude.", "Nobody should have to pass a test to have a coffee after dinner. I ask three things.\n\n1. Are you waking up, or are you settling in?\n2. Do you want it to taste like fruit, or like chocolate?\n3. What did you have last time that you liked?\n\nThat's enough. I'm nearly always right, and when I'm not, I drink it.", "topic-people", kit, ["cups", "Eight cups of coffee in a circle, from black to nearly white, seen from above"], 0, { status: "review", published_at: null, updated_at: clock.minutes(-190) }),
        post("anchovies", "In defence of the anchovy", "", "People who say they don't like anchovies have been eating them for years without knowing.\n\nThey're in the ragù. They're in the dressing.", "topic-recipes", kit, null, 0, { status: "draft", published_at: null, updated_at: clock.minutes(-1500), feedback: "Love this. Can you add what to do with the rest of the tin? People always have half a tin left. Ines" }),
        post("a-new-baker", "Say hello to our new baker", "", "Notes for Ines: starts on the first, six months in Copenhagen, makes a rye that Odile won't admit is better than hers.", "topic-news", wren, null, 0, { status: "draft", published_at: null, updated_at: clock.minutes(-4200) }),
      ],
    },
    {
      table: "blog_post_topics",
      rows: [
        { post_id: "post-three-days", topic_id: "topic-recipes" },
        { post_id: "post-yesterdays-bread", topic_id: "topic-oven" },
        { post_id: "post-overnight-ragu", topic_id: "topic-oven" },
        { post_id: "post-a-little-smoke", topic_id: "topic-recipes" },
        { post_id: "post-one-long-table", topic_id: "topic-news" },
        { post_id: "post-the-first-night", topic_id: "topic-oven" },
      ],
    },
    {
      table: "blog_versions",
      rows: [
        { id: "version-three-days-1", post_id: "post-three-days", version: 1, title: "How we make our dough", excerpt: "Flour, water, salt and time.", body: THREE_DAYS.slice(0, 640), saved_by: ODILE, saved_at: clock.at(clock.day(-7), "15:05") },
        { id: "version-three-days-2", post_id: "post-three-days", version: 2, title: "Three days to make a pizza", excerpt: "What happens to our dough between Friday and Monday.", body: THREE_DAYS.slice(0, 1500), saved_by: INES, saved_at: clock.at(clock.day(-5), "11:40") },
      ],
    },
  ];
}
