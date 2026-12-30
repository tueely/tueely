# The website and its look

Every site gets the same finished website from the package: the pages, the header and footer around them, how they behave on a phone, and the admin. A site doesn't design its own. It says which business it is, picks its colours, adds its logo and photos, and the rest follows. See it at [demo.tuee.ly](https://demo.tuee.ly).

The design has one idea: the business's name, painted across the top like the sign over a shop. Every other page has a board of its own in the same colour, with its name standing on the lower edge: Menu, What's on, Contact. Everything around it is quiet, so the signs, the photos and the prices are what people see.

![Four pages on a phone: the home page with the name painted large, the menu, a post, and booking a table](images/phone.webp)

## What a site changes

| To change | Where | Who |
| --- | --- | --- |
| The name, contact details, hours | `tueely.config.ts` to begin with, then the admin | Developer, then owner |
| What its things are called, and any other word | `names` and `vocabulary` in `tueely.config.ts` ([how](FEATURES.md#what-things-are-called)) | Developer |
| Colours, corners, the logo, and how pages start | `theme.css` and the config's `site`, or the admin's Look page | Developer or owner |
| Typefaces | `theme.css` | Developer |
| The home page, other pages, the menu | The admin | Owner and editors |
| Which features are on | `tueely.config.ts` to begin with, then the admin's Features page | Developer, then owner |

Try any of it on the [test site](DEV-AND-PROD.md) first.

## Colours

Start from a ready-made look:

```css
/* theme.css */
@import "tailwindcss";
@import "tueely/theme.css";
@import "tueely/themes/harbour.css";
```

| Look | |
| --- | --- |
| `marigold` | Marigold and bark brown, on white. Tueely's own. |
| `harbour` | Clear blue and navy |
| `orchard` | Green |
| `brick` | Red |
| `plum` | Purple |
| `rose` | Pink |
| `coal` | Yellow and black |

![The same home page in six looks: harbour, orchard, brick, plum, rose and coal](images/looks.webp)

Then change any part of it below the imports. What comes last wins:

```css
@theme {
  --color-primary: #0f766e;
  --color-primary-foreground: #ffffff;
  --color-link: #0f766e;
  --color-ink: #0b2b29;
}
```

### What the owner can change

On the admin's Look page, the owner picks one of the same looks or types in a brand colour, chooses how round the corners are, and uploads a logo, with a preview beside it. It shows on the site at once, and what they save wins over `theme.css`. "As set up" goes back to it.

Under **The top of each page** they choose how a page such as the menu, the contact page or an event starts: with its name on the brand colour, like the sign on the home page, or on white. Painted is how a site starts. A quieter one can begin plain, with `pageTops: "plain"` in its config. Checkout and someone's own orders are always plain.

A logo is drawn for a white page, so on the brand colour it needs a choice: on a white tile, all in white (for a drawing in one colour with a clear background), or as it is. That's at the top of the site, in the admin, and at the foot of [a picture of a post](PICTURES.md). When the logo has the name in it, a switch leaves the name out beside it. A site's config can say both for the logo it comes with: `logoStyle` and `logoHasName`, in [GETTING-STARTED.md](GETTING-STARTED.md#config).

From a brand colour, the page works out the rest: whether text on it is white or dark, a darker version for links when the colour is too pale to read, the dark blocks, the quiet surfaces. Every pair is checked against the contrast people need to read it.

### Every token

A token is a CSS variable the package's pages are drawn with. They're all in [`theme.css`](../packages/tueely/theme.css), with what each is for. In a page of your own, use them as Tailwind classes: `bg-primary`, `text-muted-foreground`, `rounded-card`.

| Token | For |
| --- | --- |
| `--color-primary`, `--color-primary-foreground` | The brand colour: the main button, blocks of colour, the link you're on, and the text on them |
| `--color-primary-hover`, `--color-primary-soft` | The same under the pointer, and as a faint wash. They follow the brand colour by themselves. A site can set its own soft colour, which stays until the owner picks another brand colour. |
| `--color-sign`, `--color-sign-foreground` | The sign: the board at the top of every page, the name at the foot, and the ground of a picture of a post. It's the brand colour until a site gives it one of its own, such as a pale one with a strong one for the buttons. A look the owner picks puts it back in the brand colour. |
| `--color-link` | Links in text. Darker than the brand colour when that one is pale. |
| `--color-background`, `--color-foreground` | The page and its text |
| `--color-muted`, `--color-muted-foreground` | Quiet surfaces, and text that matters less |
| `--color-ink`, `--color-ink-foreground` | The dark blocks: the foot of the page, the visit section, the admin's sidebar |
| `--color-accent`, `--color-accent-foreground` | Labels such as "New" |
| `--color-card`, `--color-border` | Panels and lines |
| `--color-danger`, `--color-success`, each with `-foreground` | What can't be undone, and what went well |
| `--color-ring` | The outline around whatever the keyboard is on |
| `--color-chart` | Bars and lines in the admin's charts |
| `--radius-card`, `--radius-photo`, `--radius-control` | Corners of panels, photos, and buttons and fields. `999px` makes buttons pills. |
| `--font-display`, `--font-sans` | Signs and headlines, and everything else |

Renaming or removing a token is a breaking change, so a site's own colours keep working when it upgrades.

## Typefaces

The looks are set in Tueely's own two, both open source and served from the site itself, so no visitor's browser asks another company for them:

- **Bayon** for signs and headlines. It only has capitals. The accents that French, Spanish, German, Polish, Vietnamese and most other languages in the Latin alphabet need were added to it, so a "Café" keeps its É.
- **Archivo** for everything else. It has every weight, and every width from narrow figures to wide labels.

For another pair, install the fonts and name them. Typefaces differ in height and width, so tell the design how yours is set too:

```css
@import "tailwindcss";
@import "tueely/theme.css";
@import "tueely/themes/harbour.css";
/* pnpm add @fontsource-variable/bricolage-grotesque */
@import "@fontsource-variable/bricolage-grotesque";

@theme {
  --font-display: "Bricolage Grotesque Variable", sans-serif;
  --display-case: none; /* it has small letters, so use them */
  --display-weight: 700;
  --display-scale: 0.72; /* headings, all at once */
  --display-ratio: 1.35; /* about how wide it sets next to Bayon, for the sign and long words */
}
```

The sign has to fit its line exactly. In Tueely's typefaces the server works that out from the letters. In another, it starts from `--display-ratio` and the browser corrects it once the font has loaded, so get the number roughly right and the correction won't be seen. `--display-tracking`, `--display-leading` and `--display-stretch` are there too.

## The home page

The owner edits it in the admin, under Pages. The top is the sign, a sentence and a photo, in one of three layouts: a wide photo under the sign, a tall one beside it, or words only. A long name goes over two or three lines. In a low window, such as a laptop's, the sign breaks elsewhere or gets smaller, so that the words and the buttons are always on the first screen. The buttons there are what people come to do, from the features that are on: order, book.

Below it are [sections](#sections). A new home page starts with a strip that says whether the place is open and how soon an order is ready, then a part from each feature that's on, a story in the owner's words, and where to find the place. Each can be moved, renamed or left out, and more can be added.

A section with nothing in it doesn't show, and neither does one whose feature is off. A new site with a menu and opening hours looks finished on its first day.

## Sections

The home page and every page the owner writes are put together from the same sections. The owner adds one from a list, drags it where it goes, and sees it beside the boxes as they fill them in, exactly as it will look on the site.

With words and photos of their own:

| Section | What it is |
| --- | --- |
| Text | A heading and some words, with a photo beside them if there's one |
| Big words and a button | The one thing the owner would like people to do, on a block of colour |
| Tiles | Each with a photo, a name, a few words and a link |
| Steps | What happens, in order, such as how to sign up |
| Photos | Photos for this page only. Each opens larger. |
| Video or post | A video from YouTube, Vimeo or a file, or [a post from another site](CHANNELS.md#what-can-come-from-where), such as Instagram. Nothing is asked of that site until someone presses play or show. |

From the rest of the site, each for the feature it comes from:

| Section | What it shows |
| --- | --- |
| Featured items, Services | Those marked as featured, or one group of services |
| The week | What's on each day, from the times of the services. On a phone it's a day at a time, from today |
| Events, Posts | The next ones or the newest, or one topic |
| From your channels | The latest from [Telegram and YouTube](CHANNELS.md), or from one channel: its [playlists](CHANNELS.md#playlists) when it has them. One in the owner's own order, such as a book read aloud, isn't news and waits to be asked for |
| When you're live | The next few [live sessions](CHANNELS.md#when-its-live), and where to join. Left out when nothing is planned |
| Quote of the day | [The one for today](CHANNELS.md#quotes-and-reminders), from all of them or one page: the newest while it's new, and then another one each day. With buttons to share it and save it as a picture |
| Reviews, Gallery | The featured ones. Four photos or more go from edge to edge of the window, with one open and the others a point away |
| People | Everyone, or one team |
| Questions | Those for the home page, or one topic |
| Form | One of the owner's forms, to fill in right there |
| Support, Flyers | Amounts to give, a goal or every way to give, and pictures to pass on |
| Newsletter, Stamp card | A box to join each |
| Hours and contact | Where the place is, when it's open and how to reach it |

Under each of these the editor lists what's in it, to change from there: [from a page to its editor](ADMIN.md#from-a-page-to-its-editor).

Each can have a heading of its own and one of five backgrounds: plain, quiet, a tint, the brand colour or dark. Buttons, choices and the quiet words change with it, so everything can be read on all five. When two people open the same page to change it, the second one is told who has it: see [the admin](ADMIN.md#one-person-at-a-time).

### When texts and photos don't match

Real content is uneven: one class has three paragraphs and a tall photo from a phone, the next has one line and none. Lists are drawn for that. In a row of cards, the photos have the same shape, and names, prices and buttons sit on the same lines, whatever the texts above them do. A long text about a person shows how it begins and opens to the rest. Nothing has to be cut to size first.

## The menu

Each feature and each page adds its own link. The first few show at the top and the rest go under "More"; on a phone they're one list. The owner puts them in order under Pages, then Menu, and chooses which only show at the foot of the page. Until then they follow the order of `modules` in the config, and `nav` in the config can change that starting point.

The one or two **buttons** beside the menu are what people come to do. They're also first on the home page. Without a choice they come from the features that are on (order, book, see our programs). The owner can write others in the same place, with any words, to any page: "Register" to a form, "Support us" to the page for that.

## The help button

A button in the corner of every page, for people who'd rather ask than look. It opens the site's [questions and answers](FEATURES.md#website): press one and the answer is there, or type a few words to find one. When theirs isn't among them, they leave a message without leaving the page, and it arrives with the others under Messages. There's no robot behind it, and nobody has to sit and wait for people to write.

The owner switches it on under Pages, then Questions, and can add a line such as "We answer within a day". It's off to begin with. It steps aside while someone scrolls down, so it never covers what they're reading.

## Photos

Photos matter more than anything else here. Good ones are the difference between this looking like a template and looking like the business.

- **Shape:** the top of the home page is wide on a computer and tall on a phone. Keep what matters near the middle.
- **Size:** 1,600 to 2,400 pixels across for the big ones, 1,000 for the rest. The admin makes large photos smaller before it sends them.
- **Any shape is fine.** On cards each photo fills the same shape, and a tall one keeps its upper part, where a face is. On its own page a photo is shown whole. In a post, two or three beside each other come out at the same height, none of them cut.
- **Covers are never cropped.** With `"catalog.layout": "covers"`, books and posters stand whole on a plain field, tall or wide.
- **Without one:** a dish, a class or a book with no photo gets a tile in the brand colour with its name on it. Half a menu with photos still looks deliberate.
- **Larger:** photos in posts, in the gallery, on an item's page and in a page's own sections open over the whole window, with the others an arrow key or a swipe away.

Photos in the site's `public/` folder have addresses like `/photos/room.webp`. Photos uploaded in the admin are at `/media/…`, with their size in the name: `3f2a-1600x1067.webp`. That's how a page keeps a photo's place while it loads, and knows a tall one from a wide one. Name your own files in `public/` the same way for the same care: `room-1600x1067.webp`.

## Pages of a site's own

Most new pages don't need code: the owner writes them in the admin. For one that does, the site keeps [an app folder of its own](OWN-APP.md), with a route before the package's. The page gets the same header and footer, and wins when both have the same address:

```ts
// app/routes.ts
import { route, type RouteConfig } from "@react-router/dev/routes";
import { tueelyRoutes } from "tueely/routes";
import config from "../tueely.config";

export default [route("press", "routes/press.tsx"), ...tueelyRoutes(config)] satisfies RouteConfig;
```

```tsx
// app/routes/press.tsx
import { getPageMeta } from "tueely/server";
import { PageHeader, PAGE_TOP } from "tueely/ui";
import type { Route } from "./+types/press";

// The header at the top goes along with PageHeader: both painted, or both plain.
export const handle = PAGE_TOP;

export function loader({ context, request }: Route.LoaderArgs) {
  return { meta: getPageMeta(context, request, { title: "Press", description: "Photos and facts for articles." }) };
}

export const meta: Route.MetaFunction = ({ loaderData }) => loaderData?.meta ?? [];

export default function Press() {
  return (
    <main>
      <PageHeader title="Press" intro="Photos and facts for articles. Write to us for anything else." />
      <div className="site-width pb-20">
        <p className="max-w-prose leading-relaxed">We opened in a former garage, with one oven and nine chairs.</p>
      </div>
    </main>
  );
}
```

`tueely/ui` has the parts the package's own pages are made of: `PageHeader`, `SectionHeading`, `Sign`, `Photo`, `Price`, `MoreLink`, `Questions`, form fields and icons. `site-width` and `section-pad` keep the same margins as every other page, and `display-xs` to `display-xl` are the heading sizes. `tone-brand` and `tone-ink` paint a section in the brand colour or the dark one, and what's in it takes colours that can be read there. `on-card` makes something on it go back to the page's own. Each module's `/server` entry has its queries, so a page can list the menu or the next events without SQL of its own.

Add the page to `/sitemap.xml` with the config's `sitemap`, and to the menu with `nav`.

## A frame of a site's own

In a site with [an app folder of its own](OWN-APP.md), `app/root.tsx` passes on everything from `tueely/site`: the page's `<html>`, the frame, and what shows when something is missing or breaks. One that needs a different header can write only that part and keep the rest:

```tsx
// app/root.tsx
import { Outlet } from "react-router";
import { useFrame } from "tueely/site";
import { SiteHeader, useIsStaffPage } from "tueely/ui";
import "../theme.css";

export { ErrorBoundary, Layout, meta } from "tueely/site";
export { loader } from "tueely/site/server";

export default function App() {
  const frame = useFrame();
  // The admin and the till draw their own.
  if (useIsStaffPage() || !frame) return <Outlet />;
  return (
    <>
      <SiteHeader site={frame.site} nav={frame.nav} actions={frame.actions} tagline={false} sticky />
      <Outlet />
      <footer className="site-width py-10 text-sm text-muted-foreground">{frame.site.name}</footer>
    </>
  );
}
```

`sticky` keeps the header at the top while the page scrolls. What else stays in view, such as the menu's bar of sections, then goes under it. For a header of your own that stays at the top, set its height for them in `theme.css`:

```css
html {
  --header-height: 4rem;
  scroll-padding-top: 5rem;
}
```

`ErrorBoundary` is what shows when a page is missing or breaks. While `app/root.tsx` passes on the package's, that shows inside the frame, with the header and footer around it. Export one of your own instead and it gets every error, on the package's pages too. `tueelyRoutes` reads the file to know which, so restart `pnpm dev` after changing over.

`useFrame()` has the business's details, the links in the owner's order, the buttons, the cart, the opening hours and the look. To add to it, write a `loader` that calls `getFrameData(context, request)` from `tueely/site/server` and returns that with your own data. Keep `look` in what it returns: that's how the admin knows the Look page works on this site, and `Layout` writes it into the page.

## Sites from before there was one

Up to 0.3.0 a site drew its own header, footer and home page. Those keep working after an upgrade, and so does its own page for errors. The package's own pages in them, such as the menu, the checkout and the admin, take the new design in the site's own colours and typefaces, with the settings they had. The Look page isn't in their admin, because nothing there would use what it saves. To move one over:

1. Replace `app/root.tsx`, `app/routes.ts` and `app/entry.server.tsx` with the lines in [A site with an app folder of its own](OWN-APP.md#the-files). Once nothing in the folder is the site's own any more, [it can go](OWN-APP.md#going-back).
2. Move the colours from `theme/tokens.css` to `theme.css`, after a look.
3. Add `website()` to the modules, for the home page, and take out the site's own.
4. Copy and apply the new migrations, then fill in the home page in the admin.
5. For a restaurant, the menu as a list with a bar of its sections is `settings: { "catalog.layout": "list", "catalog.sectionNav": true }`, or the same two on the admin's Settings page. Until then it's cards. In a list, a section with an odd number of dishes starts with a big one, when its first dish has a photo.
