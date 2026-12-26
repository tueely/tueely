---
"tueely": minor
---

For any business, not only a restaurant. A school, a charity, a studio or a shop can now have its own forms, classes with days and places, donations and flyers to pass on, and everything it posts on Telegram and YouTube, all made of parts that any other business can use too. What's on a site can be saved as a picture in its own look. And the site can send email.

**The new features stay off until a site asks for them.** Four are modules, so they come with the sites that list them. Most of the rest is a setting, an option or a button in the admin. What changes by itself is how the site's own pages look:

- **Every page has its own sign.** The menu, the events, the contact page and the others start with their name on a board in the brand colour, as big as there's room for, its letters standing on the board's lower edge. On a phone it goes from side to side. `pageTops: "plain"` in the config, or a choice on the Look page, puts them on white as before.
- **The button on the brand colour** has its two colours the other way round: white with burgundy letters on burgundy, dark with yellow letters on yellow. It was always dark, and a dark brand colour swallowed it.
- **The menu as a list** has bigger photos, and a section with an odd number of dishes starts with a large one instead of ending in a hole.
- **The visit page** starts with the address as big as a street sign, and a button each for directions, the phone and email.
- **The featured photos** on the home page go from edge to edge of the window, when there are four or more.
- **The photo page** has its photos in full rows, those in a row as tall as each other, in the order the owner put them in. They used to run down in columns.
- **The home page on a phone** is shorter: the hours, the address and the phone number take a line each, and more than a few services do too.
- **Apostrophes** are curly, as in print: in the package's words, in a site's own words and in every text with bold words and links. What people type is kept as they typed it.
- **A Share button** is on each post, event and service. A phone opens its own list of apps and people. A computer offers WhatsApp, Facebook, email and the address to copy.
- **Pages with many dates and prices** take the server about half the time: a week of classes, a long list of recordings.

**New features**, each `tueely/<name>`, in `docs/FEATURES.md`:

- **channels:** what a business posts on Telegram and YouTube is on its own site by itself: photos, videos, recordings, files, notes and live sessions. Each channel gets a page to read, watch, listen and search. A recording keeps playing while people look around, and carries on where they stopped, and hundreds of them on one page don't make it slow. Nothing is copied, so it takes no storage. Posts on Instagram, Facebook, TikTok, X, Threads and LinkedIn, and files on Google Drive, are added by their address. See the new `docs/CHANNELS.md`.
- **forms:** the owner writes a form in the admin with a preview beside it: registering for a class, volunteering, a special request. What people send waits in one place with a status and a note, comes as a spreadsheet, and can have files with it. A question can be private, and then its answers stay out of emails. A long form keeps what someone typed until they send it.
- **giving:** a page to support the place, with amounts and what each one does, the owner's own payment links (PayPal and Stripe get the amount by themselves), bank details to copy, goals, and ways to help without money. No money passes through the site.
- **sharing:** flyers, posters and cards that people send to a friend or print. Each has its own page, so its link arrives with the picture.

**New for the whole site:**

- **Pictures of posts.** A post, an event, a program, an open job, a dish or a form can be saved as a picture, for a story, a chat or the shop's window: its words and photo in the site's typefaces and colours, with the name and an address at the foot. The owner sets how they look, and whether visitors get the button too. The browser draws them, so it costs the site nothing. See the new `docs/PICTURES.md`.
- **Short addresses.** `example.com/winter` for a page whose own is too long to type from a poster, with how often each was used, and a code to scan.
- **Links that show what they lead to.** An address on a line of its own, in a post or any other text, becomes the video, the post or the document. Nothing is loaded from the other site until someone asks for it.
- **Email.** With `mail: { from: "noreply@example.com" }` in the config and Cloudflare's `send_email` binding, the site writes to its owner when a message, a booking, an order or a form comes in, and can answer the person who sent it, in the owner's words. The admin's new Email page says where it goes, what's on, and what was sent. Another mail service works too. See the new `docs/EMAIL.md`.
- **The logo on the brand colour.** A logo drawn for a white page can be on a white tile, all in white or as it is, at the top of the home page, in the admin and on pictures. One with the name in it can leave the name out beside it. Until someone chooses, it's on a tile. The owner chooses on the Look page, and a config can say it with `logoStyle` and `logoHasName`.
- **A colour for the sign.** `--color-sign` in a site's `theme.css` gives the board at the top of its pages a colour of its own, such as a pale one with a strong one for the buttons. Until then it's the brand colour.
- **Not in Google yet.** A site that isn't ready, or a copy to show somebody, can ask search engines to leave it out: `settings: { "core.showInSearch": false }`, or a switch on the Settings page. The admin's first page keeps it on its list until it's switched on. Every site is shown until someone says otherwise.
- **`school()`**, a fourth preset: programs come first, with days, prices and a form to register.
- **One person at a time.** Whoever opens a page, a post or a form in the admin has it, and the next person sees who that is, can read it and can take over. Nobody's work is overwritten any more.
- **Files besides photos:** PDFs, Word documents and recordings, up to 1 GB each with an R2 bucket and 1.5 MB without.

**In the features there were:**

- **website:** the home page and every other page can be put together from the same sections, with a live preview: tiles, steps, photos, a video, a form, one team of people, the next events and more. The owner chooses the two buttons at the top. Until then they're what the features offer, and on a new site none leads to an empty page: "Order online" waits for something to sell, and "Book" for the opening hours. A help button in the corner, off to begin with, opens the site's questions and answers and takes a message when none of them fits. People can be in teams, and a long text about someone folds. The big name on the home page fits the window's height as well as its width, so what the place does and the buttons are on a laptop's first screen.
- **services:** days and times, a first and a last day, who it's for, how much room is left, more than one price, a list with photos, and the week at a glance, a day at a time on a phone. A class that's on several times a day is said once, with when each begins. A service's button can lead to a form with that service already chosen, and one that people can also book shows both buttons: register, or come and try it.
- **ordering:** `ordering({ shipping: true })` sends orders by post or courier: the owner's prices for each place, an address at checkout, a packing slip, and a link to follow the parcel. A delivery that somebody else brings can have a link too.
- **catalog:** `"catalog.layout": "covers"` shows books and posters whole, whatever their shape. With `catalog({ pages: true })`, an item can point to other shops that sell it. Searching finds names in any alphabet, on the site, at the till and in the admin.
- **blog:** photos in a post keep their shape, stand side by side at the same height, and open larger. A post can be about more than one topic. The list has three layouts. With `"blog.showArchive": true`, older posts are reached by month and year.
- **reviews:** a testimonial without stars or a day shows as what was said, and a long one is cut on the home page with a link to the rest.
- **jobs:** with `"jobs.askCv": true` people can attach a CV, and only staff who may read applications can open it.
- **Texts:** a paragraph in Arabic or Hebrew runs from the right. A phone number stays on one line, and shows the way it was written while its link has the country's code.
- **The sample restaurant** serves no alcohol and no pork any more, and has the new features filled in. `tueely sample` only adds what isn't there, so a demo filled with the old one is started over with `--replace`.
- **Bars, breweries, distilleries and wineries** are no longer on the package's list of places that serve food. A site with one of those as its `type` still works, and search engines now read what it sells as a list of offers and not as a menu.
- **For photos in a site's `public/` folder:** a name such as `room-1600x1067.webp` tells the page its size, so nothing jumps while it loads and a tall one keeps its upper part. Uploads get such names by themselves.

**For a site's own code:** `visitorPicture`, `staffPicture`, `addShortAddress`, `nothingAt`, `sendMail`, `editing` and `editingProblem`, `saveFile`, `keepFile` and `deleteFiles` in `tueely/server`; `EditingLock`, `RowsEditor`, `FileField`, `JsonField` and `PhotoPicker` in `tueely/admin`; `PictureButton`, `EmbedBox`, `SectionTabs`, `ShareButton`, `CopyButton`, `SiteLogo`, `PhotoViewer`, `PAGE_TOP`, `PageTopsContext`, `waysOn` for the buttons of a `MessagePage`, and the button tone `"reverse"` in `tueely/ui`; `scanCode`, `readEmbed`, `siteLogo`, `formatStarts`, `beginningOf`, `keepTogether`, `isEmailAddress`, `curlyApostrophes`, and `dateFormat`, `numberFormat`, `listFormat` and `nameFormat`, which make each of the browser's slow formatters once, in `tueely`; `matchesSearch` and `searchTerms` in `tueely/catalog/ui`; `whole` on `Photo`, and `low` on `Sign`. A module's `action` can have `isReady`, and then its button waits until its page has something on it.

**Upgrading a site:** this release adds core migrations `0004_mail.sql`, `0005_editing.sql`, `0006_files.sql` and `0007_short_addresses.sql`, catalog's `0004_sellers.sql`, ordering's `0002_shipping.sql`, and a second file each for website, services, blog, jobs and reviews. Run `tueely migrations`, then apply them to the site's database before deploying, because the admin and the shop read the new tables and columns. To take on one of the new features, list it in `modules` first, so that its own tables come along.
