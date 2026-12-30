// Module shape.
import { defineModule, type SettingDefinition } from "../../core/index.js";
import type { Database } from "../../server/index.js";

const page = (file: string) => `dist/modules/reviews/routes/${file}.js`;

const SETTINGS: Record<string, SettingDefinition> = {
  "reviews.open": { default: true, label: "reviews.setting.open", hint: "reviews.setting.openHint", section: "reviews.title" },
};

/**
 * What customers say, in their own words. Someone reads each one before it
 * goes up, nobody can change what it says, and the business can answer
 * under it. Good ones said elsewhere can be added, with where they're from.
 *
 * There's no average and no star rating for search engines: a business
 * can't fairly mark itself, and Google ignores it when it does.
 */
export function reviews() {
  return defineModule({
    name: "reviews",
    title: "reviews.title",
    about: "reviews.about",
    icon: "star",
    package: "tueely",
    settings: SETTINGS,
    permissions: { "reviews.manage": { label: "reviews.permission.manage", roles: ["manager", "editor"] } },
    routes: [
      { id: "reviews.index", path: "reviews", file: page("reviews-page") },
      { id: "reviews.admin", path: "admin/reviews", file: page("admin-reviews"), area: "admin" },
    ],
    nav: [{ route: "reviews.index", label: "reviews.title", place: "footer" }],
    adminNav: [
      {
        route: "reviews.admin",
        label: "reviews.title",
        description: "reviews.admin.about",
        also: "reviews.admin.also",
        permission: "reviews.manage",
        group: "website",
        icon: "star",
        countLabel: "reviews.admin.toRead",
        count: async (db: Database) => (await db.prepare("SELECT COUNT(*) AS count FROM reviews_reviews WHERE status = 'new'").first<{ count: number }>())?.count ?? 0,
      },
    ],
    mails: [{ key: "reviews.received", to: "business", label: "reviews.mail.received", subject: "reviews.mail.receivedSubject", button: "reviews.mail.open" }],
    editors: { "reviews.index": { route: "reviews.admin", permission: "reviews.manage" } },
    migrations: "migrations/reviews",
    content: [{ table: "reviews_reviews", title: "reviews.title", name: ["name"], only: "status = 'shown'", stays: ["email"], edit: { route: "reviews.admin", permission: "reviews.manage" } }],
    names: { "reviews.review": ["review", "reviews"] },
    vocabulary: REVIEWS_VOCABULARY,
  });
}

export const REVIEWS_VOCABULARY = {
  "reviews.title": "[reviews.reviews]",
  "reviews.about": "People write [reviews.reviews] on your website. You read each one before it goes up, and can answer it.",
  "reviews.intro": "In their own words. We read every [reviews.review] before it goes up, and never change what it says.",
  "reviews.empty": "No [reviews.reviews] yet. Yours could be the first.",
  "reviews.stars": "{count} out of 5 stars",
  "reviews.from": "From {source}",
  "reviews.reply": "{name} replied",
  "reviews.seeAll": "Read more of them",
  "reviews.more": "Read it all",

  "reviews.mail.received": "Someone writes [a reviews.review]",
  "reviews.mail.receivedSubject": "{name} wrote [a reviews.review]",
  "reviews.mail.rating": "Rating",
  "reviews.mail.open": "Read it and answer",

  "reviews.write.title": "How was it?",
  "reviews.write.rating": "Your rating",
  "reviews.write.text": "Your [reviews.review]",
  "reviews.write.textHint": "What was good, and what we could do better.",
  "reviews.write.name": "Your name, as you'd like it shown",
  "reviews.write.email": "Email (optional)",
  "reviews.write.emailHint": "Only so we can write back. It's never shown.",
  "reviews.write.send": "Send my [reviews.review]",
  "reviews.write.sending": "Sending…",
  "reviews.write.doneTitle": "Thank you",
  "reviews.write.done": "We've got your [reviews.review]. It goes up once one of us has read it.",
  "reviews.write.star1": "1 star",
  "reviews.write.stars": "{count} stars",

  "reviews.permission.manage": "Read, show and answer [reviews.reviews]",
  "reviews.setting.open": "Take [reviews.reviews] on the website",
  "reviews.setting.openHint": "Switch off to keep the page but not the form.",

  "reviews.admin.about": "Read what people wrote, choose what goes up, and answer it.",

  "reviews.admin.also": "reviews, testimonials, ratings, feedback, comments",
  "reviews.admin.toRead": "[reviews.reviews] to read",
  "reviews.admin.view.new": "To read",
  "reviews.admin.view.shown": "On the site",
  "reviews.admin.view.hidden": "Hidden",
  "reviews.admin.none.new": "Nothing new to read.",
  "reviews.admin.none.shown": "None on the site yet.",
  "reviews.admin.none.hidden": "Nothing hidden.",
  "reviews.admin.show": "Show it",
  "reviews.admin.hide": "Hide it",
  "reviews.admin.feature": "Put on the home page",
  "reviews.admin.unfeature": "Take off the home page",
  "reviews.admin.featured": "On the home page",
  "reviews.admin.reply": "Answer",
  "reviews.admin.replyHint": "Shown under the [reviews.review], from the business.",
  "reviews.admin.saveReply": "Save answer",
  "reviews.admin.deleteConfirm": "Delete {name}'s [reviews.review]? This can't be undone.",
  "reviews.admin.add": "Add one from elsewhere",
  "reviews.admin.addHint": "Something kind from Google, a letter or a newspaper. Only with their words as they wrote them, and with stars only if they gave any.",
  "reviews.admin.source": "Where they said it",
  "reviews.admin.sourceUrl": "Its address (optional)",
  "reviews.admin.date": "When",
  "reviews.admin.name": "Who said it",
  "reviews.admin.text": "What they said",
  "reviews.admin.dateHint": "Leave it empty if you don't know.",
  "reviews.admin.rating": "Stars",
  "reviews.admin.noStars": "They gave none",
  "reviews.admin.addIt": "Add it",

  "reviews.problem.rating": "Choose how many stars.",
  "reviews.problem.text": "Write a few words.",
  "reviews.problem.name": "Tell us what name to show.",
  "reviews.problem.email": "That email address doesn't look right.",
  "reviews.problem.url": "That isn't a web address. It starts with https://.",
  "reviews.problem.closed": "We're not taking [reviews.reviews] here right now.",
  "reviews.problem.tooMany": "That's a lot of [reviews.reviews] at once. Try again later.",

  "reviews.activity.shown": "Put {name}'s [reviews.review] on the site",
  "reviews.activity.hidden": "Hid {name}'s [reviews.review]",
  "reviews.activity.reply": "Answered {name}'s [reviews.review]",
  "reviews.activity.added": "Added [a reviews.review] by {name}",
  "reviews.activity.deleted": "Deleted {name}'s [reviews.review]",
} as const;
