# What's posted on Telegram and YouTube, on the site by itself

The `channels` module is for a place that already posts somewhere: a teacher who sends each class to a Telegram channel, a bakery that posts what's out of the oven, a club with a YouTube channel. They keep posting the way they do. Everything they post is on their own site within seconds, where anyone can read it, watch it, listen to it and look through it, without an account anywhere.

```ts
// tueely.config.ts
import { channels } from "tueely/channels";

modules: [channels(), website()],
admin: true, // channels are connected there
```

Then `tueely migrations` and `wrangler d1 migrations apply` add its tables, as with any module.

With `school()` the pages are at `/classes`, and with `restaurant()` at `/kitchen`. Every other site's are at `/channels`.

![A channel's page: its picture, name and description on a dark block, and under that everything posted there, by kind and by topic](images/channel.webp)

## What can come from where

| Posted on | How it gets on the site | What people can do there |
| --- | --- | --- |
| **Telegram**, a channel or a group | By itself, within seconds | Read it, look at photos, watch videos, play recordings, open files, and join a live session |
| **YouTube**, a channel or a playlist | By itself, within ten minutes | Watch it. An unlisted playlist works too, for videos that only people with the link should find |
| **Instagram, Facebook, TikTok, X, Threads, LinkedIn, Vimeo** | Paste the post's address in the admin | See the post itself, on the page |
| **Google Drive, Google Docs, the Internet Archive** | Paste its address | Read it or play it on the page. Anyone with the link has to be able to open it |
| **WhatsApp** | Paste the channel's or group's address | Follow the link. WhatsApp has no way to show a post anywhere else |
| Anywhere else | Paste its address | Follow the link |

Nothing is loaded from another company until someone presses it, so there's no cookie banner to add for it.

A link works in more places than on a channel's page. In a post, a page or a description, an address on a line of its own becomes what it leads to: the video, the post, the document.

**Nothing from Telegram or YouTube is stored.** The site keeps the words and where each file is, asks for a file when someone opens it, and passes it on. A site with years of classes needs no storage for them.

## Telegram

### Why there's a bot

Telegram tells nobody about new posts except [a bot](https://core.telegram.org/bots/api) that's in the channel. So the site has one. It isn't something anyone talks to: it sits in the channel, silent, with no right to post or change anything, and it's free.

### Set it up once

1. On Telegram, write to [@BotFather](https://t.me/BotFather) and send it `/newbot`. It asks for a name and an address, and answers with a **token**. Make one for each site, because a bot tells one site at a time.
2. Give the token to the site as a secret. It's the key to the bot, so it never goes in `wrangler.jsonc` or the repository.

   ```bash
   pnpm wrangler secret put TELEGRAM_BOT_TOKEN
   ```

3. In the admin, open **Channels** and press **Connect Telegram**.
4. Press **Add a channel** or **Add a group**. Telegram opens with a list of yours. Choose one, and agree to make the bot an administrator: it asks for no rights.
5. Back in the admin, the channel has shown up. Press **Put it on the site**. It gets a page with the channel's own name, picture and description.

From then on the owner does nothing. A second channel is steps 4 and 5 again, on a page of its own or on the same one.

This works on the live site only, because Telegram can't reach one that's running on your own computer.

### What comes in

| On Telegram | On the site |
| --- | --- |
| Text, with its bold words, lists, quotes and links | The same. A bold first line is its title, and hashtags are its topics |
| Photos, one or several | Together in one post, and each opens large |
| A video, a voice message, a recording, a round video message, up to 20 MB | Plays on the site |
| A PDF or any other file, up to 20 MB | Opens, or is saved |
| Anything bigger | Shown with its name and length, and a button that opens it on Telegram |
| A link to a video or a post | The video or the post |
| A live session, planned or running | "Live on Wednesday at 8:30 p.m." and then "Live now", with a button to join |
| A post that's changed later | Changes here too, unless someone has changed it in the admin |
| A poll | Its question and the choices, without the votes |
| Stickers, and "Anna joined the group" | Left alone |

A recording keeps playing while people look around the site, at the speed they like, and the next time it carries on where they stopped. When it ends, the next one on its page starts. A page with recordings can be followed as a podcast.

There can be hundreds. A page shows 120 recordings at a time, and the box above them looks through all of them.

From a **group**, only what its administrators send comes in, and not their answers to someone. A student's question stays in the group. Make each teacher an administrator, or have them post in a channel.

The owner decides for each channel what it brings in (notes, photos, videos, recordings, files), and whether it shows at once or waits until someone has looked at it.

### What Telegram doesn't do

- **It gives a site no file over 20 MB.** That's about two hours of a voice message, or twenty minutes of an ordinary MP3. A class recorded as a voice message fits; one exported from another app as MP3 may not. A long video is better on YouTube, unlisted if need be, with its link in the channel.
- **It doesn't say when a post is deleted.** Delete it in the admin too.
- **It says nothing about posts from before the bot came.** On the page in the admin, open **Bring in older posts**. It opens the bot; select the posts in the channel, up to a hundred at a time, and forward them to it. Each keeps the day it was first posted.
- **It doesn't record a live session by itself.** Whoever runs it presses Record. Telegram puts the recording in their own Saved Messages, and once they forward it to the channel it's on the site.

A voice message is an OGG file, which iPhones play [since iOS 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes), from spring 2025. On an older one, the player offers to open it on Telegram.

### A private channel

A private channel's posts are only on the site if its owner puts them there, and the page can be kept for people who have its link. Under **Who finds it**, choose **Only people with its link**: it's then left out of the menu, the list, the sitemap and search engines. Everyone who has that link can open it, so it's a way to keep a class to its students and not a lock.

Nobody can find a private channel on Telegram from the site either. If people should be able to join, put its invite link under **Where people can join**.

## YouTube

In the admin, paste the address of a channel or a playlist. The site looks for new videos when someone opens the page, at most every ten minutes, in the public list YouTube keeps of the latest fifteen of each. It needs no key and no account.

A playlist is the way to bring in only some of a channel's videos. One that's unlisted works, and so do the unlisted videos in it.

## Anything else, by hand

Every page in the admin has **Add something yourself**: paste an address from the table above, or drop in recordings from a computer. A page can also be started without any channel, for exactly that.

Recordings from a computer are the one thing that takes storage: an [R2 bucket](GETTING-STARTED.md#6-photos-and-files-d1-or-r2) for files up to 1 GB, or up to 1.5 MB each without one. If they're already on Telegram, YouTube or Google Drive, there's no need for it. A recording that's in a file on another site can also be added by the file's address: it plays here, and stays there.

### In an order of your own

A page shows the newest first, the oldest first, or everything in the order the owner puts it in. The last one is for what isn't news: a book read aloud, a course from its first lesson to its last. Such a page leaves out the day each part was put there, and none of it comes up among what's new.

## On other pages

The [section](WEBSITE.md#sections) **From your channels** puts the latest posts, or one channel's, on the home page or any page the owner writes. In a page of a site's own, `tueely/channels/server` has `listPages`, `listPosts` and `getPost`.

Each post has a page of its own, with a button to share it and one to [save it as a picture](PICTURES.md).
