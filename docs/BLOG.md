# Writing and running the blog

The `blog` module is for posts of any kind: news, recipes, advice, what changed this week. Several people can write, and the owner decides who only writes and who can put things on the site. A restaurant's is called Journal, at `/journal`; every other site's is Blog, at `/blog`.

```ts
// tueely.config.ts
import { blog } from "tueely/blog";

modules: [blog(), website()],
admin: true, // posts are written there
```

Then `tueely migrations` and `wrangler d1 migrations apply` add its tables, as with any module.

## Who can do what

There are four permissions, and each role starts with some of them:

| Permission | Lets someone | Manager | Editor | Writer |
| --- | --- | --- | --- | --- |
| Write posts | Start posts, change their own until they're published, send them for review, and delete their own drafts | ✓ | ✓ | ✓ |
| Change anyone's posts | Edit every post, published ones too | ✓ | ✓ | |
| Publish | Publish, schedule, send a post back with a note, take one down, archive | ✓ | ✓ | |
| Delete, and set up topics | Delete any post and its versions for good, and add or change topics | ✓ | | |

The owner can do all of it. On the Team page the owner gives each person a role, and can change what each role may do: let writers publish, say, or let staff write.

- **Editor** is for whoever looks after the website: posts, pages, events, photos and reviews, and nothing about orders or money.
- **Writer** only sees their posts. They can read what's published and their own drafts, and nobody else's drafts, in the admin or on the site.

## From a draft to the site

```
            send for review                    publish
  Draft  ───────────────────▶  In review  ───────────────────▶  Published
    ▲                              │                                │
    └──── take back, or sent ──────┘                                │
    │     back with a note                                          │
    └────────────────────────── take down ──────────────────────────┘
```

- **Draft:** only its writer and the editors see it. "Preview" shows it on the site exactly as it will look, to them alone.
- **In review:** editors see a number on Posts in the menu and on the admin's home page. They publish it, or send it back with a note that shows above the post.
- **Scheduled:** publish with a later time, and it goes up by itself. The time is in the site's own timezone.
- **Published:** it's on the blog, on the home page, in the feed and in the sitemap. Someone who can publish doesn't need to send anything for review first.
- **Archived:** off the site and out of the way, without deleting it.

## Writing

![The editor with a post waiting for review: the text on the left, and buttons to publish it or send it back on the right](images/post.webp)

The editor is a plain box with buttons. Select words and press a button, or ⌘B, ⌘I and ⌘K on a Mac (Ctrl on Windows). Drop, paste or pick a photo and it goes in where the cursor is, made smaller first if it's a big one.

What the buttons write is [Markdown](https://commonmark.org/help/), so text can also be typed or pasted that way: headings, bold, italics, links, lists, quotes, photos with a caption, tables and code. Anything else shows as typed. HTML in a post isn't run, so nobody can put a script on the site.

Beside the text:

| Field | |
| --- | --- |
| In a sentence or two | For the list of posts, search engines and shared links. Left empty, it's the first lines. |
| Main photo | At the top of the post and in lists |
| Topic | One each. A topic has a page of its own, and readers can choose one. |
| Written by | The name that shows. It starts as whoever is writing. |
| Keep it at the top | Puts it first on the blog, whatever its date |
| Address | Made from the title. Changing it later breaks links people already have. |
| Search engines | A different title or description there, when it needs one |

Leaving the page with something unsaved asks first. If someone else saved the post while you were writing, nothing is lost or overwritten: it says who, and keeps your words in the boxes to copy.

### Earlier versions

Every change to a post's words keeps how it read before, with who changed it and when. Any of them can be brought back, and today's version is then kept too.

## For readers and search engines

Each post tells search engines its title, dates, author and photo. The feed at `/blog/feed.xml` has the last 20 posts in full, for people who follow by RSS and for newsletters that are built from one. Posts and topics are in `/sitemap.xml`.

## In a page of a site's own

```ts
// app/routes/press.tsx
import { listPosts, postView } from "tueely/blog/server";
import { getTueely } from "tueely/server";
import type { Route } from "./+types/press";

export async function loader({ context }: Route.LoaderArgs) {
  const { db, site } = getTueely(context);
  const { posts } = await listPosts(db, { limit: 3 });
  // With each post's address, date and topic in words, ready to show.
  return { posts: posts.map((post) => postView(site, post)) };
}
```

`PostRows` in `tueely/blog/ui` draws them the way the blog does, and `LeadPost` draws one of them big. `getPostAt(db, slug)` is one post with its text, and `<Markdown>` in `tueely/ui` draws that.
