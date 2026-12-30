# What's posted on Telegram and YouTube, on the site by itself

The `channels` module is for a place that already posts somewhere: a teacher who sends each class to a Telegram channel, a bakery that posts what's out of the oven, a club with a YouTube channel. They keep posting the way they do. Everything they post is on their own site within seconds, where anyone can read it, watch it, listen to it and look through it, without an account anywhere.

```ts
// tueely.config.ts
modules: everyFeature({ on: ["channels", "website"] }),
admin: true, // channels are connected there
```

With `school()` the pages are at `/classes`, and with `restaurant()` at `/kitchen`. Every other site's are at `/channels`. [When it's live](#when-its-live) and [quotes and reminders](#quotes-and-reminders) have pages of their own.

![A channel's page: its picture, name and description on a dark block, and under that everything posted there, by kind and by topic](images/channel.webp)

## What can come from where

| Posted on | How it gets on the site | What people can do there |
| --- | --- | --- |
| **Telegram**, a channel or a group | By itself, within seconds | Read it, look at photos, watch videos, play recordings, open files, and join a live session |
| **YouTube**, a channel or a playlist | By itself, within ten minutes | Watch it. An unlisted playlist works too, for videos that only people with the link should find |
| **Instagram, Facebook, TikTok, X, Threads, LinkedIn, Vimeo** | Paste the post's address in the admin | See the post itself, on the page |
| **Google Drive, Google Docs, the Internet Archive** | Paste its address | Read it or play it on the page. Anyone with the link has to be able to open it |
| **WhatsApp** | Paste the channel's or group's address. A [quote](#quotes-and-reminders) is pasted in as it was sent | Follow the link. WhatsApp has no way to show a post anywhere else, so there's nothing that could bring one in by itself |
| Anywhere else | Paste its address | Follow the link |

Nothing is loaded from another company until someone presses it, so there's no cookie banner to add for it.

A link works in more places than on a channel's page. In a post, a page or a description, an address on a line of its own becomes what it leads to: the video, the post, the document.

**Nothing from Telegram or YouTube is stored.** The site keeps the words and where each file is, asks for a file when someone opens it, and passes it on. A site with years of classes needs no storage for them.

## Telegram

### Why there's a bot

Telegram tells nobody about new posts except [a bot](https://core.telegram.org/bots/api) that's in the channel. So the site has one. It isn't something anyone talks to: it sits in the channel, silent, with no right to post or change anything, and it's free.

### Set it up once

1. On Telegram, write to [@BotFather](https://t.me/BotFather) and send it `/newbot`. It asks for a name and an address, and answers with a **token**. A bot tells one site at a time, so every business has its own.
2. Give the token to the site as a secret. It's the key to the bot, so it never goes in the config or the repository.

   ```bash
   tueely wrangler secret put TELEGRAM_BOT_TOKEN          # the test site, to try it
   tueely wrangler secret put TELEGRAM_BOT_TOKEN --prod   # the real site
   ```

3. In the admin, open **Channels** and press **Connect Telegram**.
4. Press **Add a channel** or **Add a group**. Telegram opens with a list of yours. Choose one, and agree to make the bot an administrator: it asks for no rights.
5. Back in the admin, the channel has shown up. Press **Put it on the site**. It gets a page with the channel's own name, picture and description.

From then on the owner does nothing. A second channel is steps 4 and 5 again, on a page of its own or on the same one.

Telegram can't reach a site that's running on your own computer, so this needs one that's online.

**The test site and the real one.** With one bot, connect it to the test site first and look at how the classes come out. When it's right, press **Connect Telegram** on the real site, which takes the bot over, and [take the pages over](DEV-AND-PROD.md#putting-something-on-the-real-site). From then on new posts arrive on the real site, and on the test site whenever it's brought up to date. Its photos and recordings are then passed on by the real one. To have new posts on both by themselves, give the test site a bot of its own.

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
| The week's program | The times of [the live page](#when-its-live) |
| A post that's changed later | Changes here too, unless someone has changed it in the admin |
| A poll | Its question and the choices, without the votes |
| Stickers, and "Anna joined the group" | Left alone |

A recording keeps playing while people look around the site, at the speed they like, and the next time it carries on where they stopped. When it ends, the next one on its page starts. A page with recordings can be followed as a podcast.

A voice message has no name. When something was written in the fifteen minutes before it, that's what it's called: people announce a lesson and then send it. If it was written in two languages, the name is the line in the site's own, and the rest are the recording's words. This works for a channel that brings in no notes too.

There can be hundreds. A page shows the latest 40 at a time, the box above them looks through all of them, and [playlists](#playlists) put them together by class.

From a **group**, only what its administrators send comes in, and not their answers to someone. A student's question stays in the group. Make each teacher an administrator, or have them post in a channel.

The owner decides for each channel what it brings in (notes, photos, videos, recordings, files), and whether it shows at once or waits until someone has looked at it.

### What Telegram doesn't do

- **It gives a site no file over 20 MB.** That's about two hours of a voice message, or twenty minutes of an ordinary MP3. A class recorded as a voice message fits; one exported from another app as MP3 may not. A long video is better on YouTube, unlisted if need be, with its link in the channel.
- **It doesn't say when a post is deleted.** Delete it in the admin too.
- **It says nothing about posts from before the bot came.** On the page in the admin, open **Bring in older posts**. It opens the bot; select the posts in the channel, up to a hundred at a time, and forward them to it. Each keeps the day it was first posted. What comes from a channel that's on the site follows that channel's settings, so forward the words that were sent before a recording along with it.
- **It doesn't record a live session by itself.** Whoever runs it presses Record. Telegram puts the recording in their own Saved Messages, and once they forward it to the channel it's on the site.

A voice message is an OGG file, which iPhones play [since iOS 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes), from spring 2025. On an older one, the player offers to open it on Telegram.

### A private channel

A private channel's posts are only on the site if its owner puts them there, and the page can be kept for people who have its link. Under **Who finds it**, choose **Only people with its link**: it's then left out of the menu, the list, the sitemap and search engines. Everyone who has that link can open it, so it's a way to keep a class to its students and not a lock.

Nobody can find a private channel on Telegram from the site either. If people should be able to join, put its invite link under **Where people can join**.

## When it's live

Whoever is live on Telegram every week has a page that says when, at `/live`: what's on next, the rest of the week, and a button to join. There's nothing to keep up to date. It goes by what's said on the channel, and it's in the menu as soon as there's something on it.

![The live page: the next session with its day and time as big as a sign, and a button to join on Telegram. Under it, the rest of the week](images/live.webp)

**The times come from the program.** When somebody posts it on the channel, the site reads it:

> **Weekly program**\
> Monday 8:30pm: Bread at home, with Sam Lee\
> Thursday 8:30pm: Knife skills\
> Friday 6pm: Soup

It can be written the way people write one: with the day and the time beside what's on or over it, in English, French, Arabic or the site's own language, or in two of them in one post. A newer program takes the place of the last one, a change in the post changes the site, and one that's pinned counts however old it is. The times are the business's own, whatever the visitor's clock says, and the page names the time zone. Next to a class are its [playlists](#playlists), for whoever missed the last one.

**What changes is said on the channel, as before.** "No class tonight" is shown over the times, in the words it was posted in, for as long as it's news: that evening, or until there's a session again when it says "until further notice". The site doesn't cross out a class because of it. It shows what was said, and people read it.

**A break is noticed.** Telegram tells the site when a session begins. When there hasn't been one for over a week, the page says since when, and has the times as the usual ones, without dates, so nobody waits for a class that isn't on. The next session, a new program or a day to start from ends it.

In the admin, all of this is on the channel's page, under **When it's live**:

- **Each time** can be changed there, or written there in the first place. A new program then leaves them alone, until somebody presses **Use what's on the channel**.
- **Nothing before** is the day it starts again after a break.
- **Show what was said last** can be switched off, and one post can be taken off by itself. The page shows a post as it was written, so if somebody gives a private reason for calling off a class, that's on it too.
- Where new posts wait until someone has looked at them, a new program waits as well, and nothing of what's said is shown.

The [section](WEBSITE.md#sections) **When you're live** has the next few on the home page, or on any other.

## Playlists

A teacher sends every class to one channel: a lesson of this on Monday, a lesson of that on Tuesday. On the site, each has a playlist with all its lessons from the first to the last, however far apart they were sent.

![A page's playlists as covers in the site's own colours, each with its name, its first letter and a button to play it](images/playlists.webp)

**They make themselves.** People name lessons in a way that says what they belong to, and the site reads it: "The third lesson of Bread at home", "Bread at home (3)", "Bread at home, lesson 3: Kneading", in English, French or Arabic. The second lesson of something starts its playlist, everything with that name goes in, and so does each new one as it comes. In there it's just "Lesson 3". A talk in two parts isn't a series, so parts make a playlist from the third.

**The rest is up to the owner**, on the channel's page in the admin:

- **Start a playlist** with a name, and every recording with that name in its own goes in.
- A playlist can go by several names, one on each line, for a class that was sometimes written another way.
- **Put more in** has everything else on the page to choose from, for a playlist of whatever goes together. Taking one out keeps it out, whatever it's called.
- Its name, picture, text, order and address are its own, and so is who finds it. Without a picture, its cover is its name in one of the site's colours.
- Deleting a playlist deletes no recordings, and it isn't made again.
- **Make playlists by itself** turns the first part off.

A recording has one address, on the page it was posted to, and can be in several playlists. A playlist has its own page, plays from start to end, and can be followed as a podcast. It works for videos too.

## Quotes and reminders

Some groups send a few words every day: a saying, a reminder, a line from a book. They go on as they are, and on the site each one is on a card of its own, at `/quotes`. With `school()` it's `/reminders`, and with `restaurant()` `/chalkboard`.

![The page with quotes: the one for today as big as a sign with buttons to share it and to save it as a picture, and under it the others, each on a card in one of the site's colours](images/quotes.webp)

**There's one for every day.** The newest is on top while it's new, today or yesterday. When nobody has sent any since, it's another one each day, the way a calendar on the wall goes on by itself. The [section](WEBSITE.md#sections) **Quote of the day** puts that one on the home page or any other.

**How they come in:**

- **From a Telegram channel or group:** connect it [like any other](#set-it-up-once), and on the last step choose **A page of its own, for quotes**. A page that's there already becomes one under **How it looks**. Several groups can share a page, and what two of them send in the same month is there once.
- **From WhatsApp, a book or anywhere else:** paste it under **Write one**, the way it was sent. Its lines and bold words stay.
- **As a picture**, when the words are on it. It's shown whole, never cut.

From Telegram, words and photos come in, and from a group only its administrators'. People also say thanks there, send links and tell each other when to come. What doesn't look like a quote waits in the admin until someone says yes: a few words, a link, a message with an hour in it. A picture by itself, words in quotation marks and anything with who said it under it go straight on.

**Not a word is changed.** The site only finds out which part is which, from the way people write them, and sets the words as big as their card has room for:

> Nadia said:\
> "The first loaf is for you."\
> [The Baker's Notes, p. 12]

"Nadia said:" is small above it, and where it's from is small under it. That's what stands on the last line or two, after a dash, in brackets, or behind a 📖. A long one gets a card twice as wide, and what doesn't fit on that is on its own page.

**In the site's own look, to send on.** Each card has two buttons: one to share its link, and one to save it as [a picture](PICTURES.md) with the business's colours, logo and address on it. So what a group sends as plain words, it gets back as something to post. The team has the same button beside each one in the admin, with more to choose from.

A picture like that is made on the phone or computer of whoever presses the button. The site keeps none of them, so there's nothing to store and nothing to clear out. A photo that came from Telegram stays there too. Only one that somebody adds by hand is in the site's own [storage](ADMIN.md#photos-and-other-files), until its quote is deleted.

## YouTube

In the admin, paste the address of a channel or a playlist. The site looks for new videos when someone opens the page, at most every ten minutes, in the public list YouTube keeps of the latest fifteen of each. It needs no key and no account.

A playlist is the way to bring in only some of a channel's videos. One that's unlisted works, and so do the unlisted videos in it.

## Anything else, by hand

Every page in the admin has **Add something yourself**: paste an address from the table above, or drop in recordings from a computer. A page can also be started without any channel, for exactly that.

Recordings from a computer take storage, and so does a picture somebody adds to a quote: an [R2 bucket](ADMIN.md#photos-and-other-files) for files up to 1 GB, or up to 1.5 MB each without one. If they're already on Telegram, YouTube or Google Drive, there's no need for it. A recording that's in a file on another site can also be added by the file's address: it plays here, and stays there.

### In an order of your own

A page shows the newest first, the oldest first, or everything in the order the owner puts it in. The last one is for what isn't news: a book read aloud, a course from its first lesson to its last. Such a page leaves out the day each part was put there, and none of it comes up among what's new.

## On other pages

The [section](WEBSITE.md#sections) **From your channels** puts the latest posts, one channel's, its playlists, or one playlist on the home page or any page the owner writes. **When you're live** and **Quote of the day** are sections too. In a page of a site's own, `tueely/channels/server` has `listPages`, `listPlaylists`, `listPosts`, `getPost`, `readWeek` and `sayingForToday`.

Each post has a page of its own, with a button to share it and one to [save it as a picture](PICTURES.md).
