# Pictures of posts, and short addresses

A link does nothing on a story, in the shop's window or on a table. So a post, an event, a program, an open job, a dish or a form can be saved as a picture instead: its words and photo in the site's own typefaces and colours, with the business's name at the foot and an address to type.

There's nothing to set up. The button is on the page itself for visitors, and in the admin for the team.

![Making a picture of a post: the picture on the left with its photo, title, first lines and address, and on the right its shape, colours and words](images/picture.webp)

## Making one

In the admin, open a post, an event or whatever it's about, and press **Make a picture**. The picture is on one side as it will be saved, and what can be changed is beside it:

- **Shape.** A post, a square, a story, a wide one for a screen or a slide, or a long one: a single picture as tall as the words need.
- **How much of the text.** All of it, over as many pictures as that takes, up to the ten that one post holds nearly everywhere; what fits on one; or none, which leaves the title.
- **Colours.** The brand's, the page's, or dark.
- **The words and the photo.** Changed here, they're only different on the picture. Another photo can come from the phone or computer, and isn't sent anywhere.
- **The address at the foot.** This page's, the list it's in, the site's, one that's typed, or none.
- **A code to scan,** for anything that's printed.

Then **Save**, **Copy**, or **Send**, which opens the phone's own list of apps and people.

**Always start like this** keeps the shape, colours, address and code for every picture from then on, and for the ones visitors make. Whoever may change how the site looks can press it.

A poster for any other page, or a few words on their own, starts on the admin's **Pictures** page.

## What visitors get

On a post, an event, a program, a channel's post and each of its [quotes](CHANNELS.md#quotes-and-reminders) there's **Save as a picture** beside Share. They choose the shape and how much of the text; the rest looks the way the owner set it. **Visitors can save posts as pictures too** switches it off, and then only the team has the button.

The pictures are drawn in the browser, so making them costs the site nothing and nothing is kept.

A quote's picture is its words, as big as they fit, with who said it under them. When it came with a photo, that's on it whole.

## Short addresses

Nobody types `example.com/events/winter-open-day-2027` from a poster. While making a picture, **A shorter address for this page** gives it one: `example.com/winter`.

All of them are on the Pictures page, with what each leads to and how often it was used, so a poster can be told from a story by giving each its own. They can also lead to another site, such as a page to buy tickets.

- A name the site has a page at can't be used, and one that leads somewhere already isn't changed by mistake.
- Capitals don't matter, and neither does what's around the name when someone pastes a whole address.
- When one is taken away, its address says that there's nothing there. Printed ones are better left alone.

## Who can do it

| Permission | Lets someone | Manager | Editor |
| --- | --- | --- | --- |
| Make posters and short addresses | Use the Pictures page, and make short addresses | ✓ | ✓ |
| Change the site's colours and logo | Keep a look for every picture, and switch the visitors' button off | ✓ | |

Everyone on the team who can open a post in the admin can make a picture of it.

## In a page of a site's own

A module, or a page in `app/routes/`, gets the button with two lines. Its loader says what's on the picture:

```tsx
import { visitorPicture } from "tueely/server";
import { PictureButton } from "tueely/ui";

export async function loader({ context, request }: LoaderFunctionArgs) {
  const picture = await visitorPicture(context, request, {
    path: "/open-day",
    title: "Open day",
    line: "Saturday, January 16, from 10",
    text: "Come and look around. *Everyone's welcome.*",
    photos: ["/photos/hall-1600x1067.webp"],
  });
  return { picture };
}

export default function OpenDay() {
  const { picture } = useLoaderData<typeof loader>();
  return <PictureButton picture={picture} />;
}
```

`visitorPicture` gives `null` when the owner keeps pictures to the team, and then the button isn't there. In the admin, `staffPicture` is the same with everything there is to choose.

The words on a picture can be anything the site's typefaces can draw, and what they can't comes from the phone or computer it's made on, such as Arabic or Chinese letters. Those are laid out from the right where they're read from there.
