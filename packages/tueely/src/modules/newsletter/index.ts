// Module shape.
import { defineModule } from "../../core/index.js";

const page = (file: string) => `dist/modules/newsletter/routes/${file}.js`;

/**
 * A list of people who want to hear from the business. They join in the
 * footer of every page or on a page of its own, and leave with one press.
 * Staff download the list, with each person's own link to leave, for
 * whatever they send emails with. Nothing is sent from here.
 */
export function newsletter() {
  return defineModule({
    name: "newsletter",
    title: "newsletter.title",
    about: "newsletter.about",
    icon: "send",
    package: "tueely",
    permissions: { "newsletter.manage": { label: "newsletter.permission.manage", roles: ["manager"] } },
    routes: [
      { id: "newsletter.join", path: "newsletter", file: page("join-page") },
      { id: "newsletter.leave", path: "newsletter/leave/:token", file: page("leave-page"), private: true },
      { id: "newsletter.admin", path: "admin/subscribers", file: page("admin-subscribers"), area: "admin" },
      { id: "newsletter.export", path: "admin/subscribers/csv", file: page("admin-export"), area: "staff" },
    ],
    adminNav: [{ route: "newsletter.admin", label: "newsletter.admin.title", description: "newsletter.admin.about", also: "newsletter.admin.also", permission: "newsletter.manage", group: "people", icon: "send" }],
    dashboard: [{ permission: "newsletter.manage", load: async (context) => (await import("./dashboard.js")).newsletterDashboard(context) }],
    migrations: "migrations/newsletter",
    stays: ["newsletter_subscribers"],
    vocabulary: NEWSLETTER_VOCABULARY,
  });
}

export const NEWSLETTER_VOCABULARY = {
  "newsletter.title": "Newsletter",
  "newsletter.about": "People leave their email to hear from you. Download the list for whatever you send emails with.",
  "newsletter.heading": "Hear it first",
  "newsletter.intro": "What's new and what's coming up. Once or twice a month, and never anyone else's adverts.",
  "newsletter.email": "Your email",
  "newsletter.name": "Your first name (optional)",
  "newsletter.join": "Sign me up",
  "newsletter.joining": "Signing you up…",
  "newsletter.consent": "We only use it to write to you. Every email has a link to leave.",
  "newsletter.joinedTitle": "You're on the list",
  "newsletter.joined": "Thanks. The next one will come to {email}.",
  "newsletter.thanks": "Thanks. You're on the list.",
  "newsletter.leaveTitle": "Leave the list?",
  "newsletter.leaveText": "We'll stop writing to {email}.",
  "newsletter.leave": "Take me off",
  "newsletter.leftTitle": "You're off the list",
  "newsletter.left": "We won't write to {email} again.",
  "newsletter.rejoin": "I changed my mind",
  "newsletter.notFound": "That link doesn't work any more. Write to us and we'll take you off the list.",

  "newsletter.permission.manage": "See and download the newsletter list",

  "newsletter.admin.title": "Subscribers",
  "newsletter.admin.about": "People who asked to hear from you.",
  "newsletter.admin.also": "newsletter, mailing list, emails, subscribers",
  "newsletter.admin.none": "Nobody yet. The form is at the foot of every page, and on a page you can link to.",
  "newsletter.admin.noneFound": "Nobody with that name or email.",
  "newsletter.admin.on": "On the list",
  "newsletter.admin.off": "Left",
  "newsletter.admin.search": "Search by name or email",
  "newsletter.admin.download": "Download the list",
  "newsletter.admin.how": "Sending a newsletter",
  "newsletter.admin.howText": "Download the list and bring it into the tool you send with. The last column is each person's own link to leave: put it at the end of every email. People who left are never in the download.",
  "newsletter.admin.add": "Add someone",
  "newsletter.admin.addHint": "Only someone who asked you to, in person or on paper.",
  "newsletter.admin.email": "Their email",
  "newsletter.admin.name": "Their first name (optional)",
  "newsletter.admin.addIt": "Add to the list",
  "newsletter.admin.remove": "Take off the list",
  "newsletter.admin.erase": "Erase",
  "newsletter.admin.eraseConfirm": "Erase {email} completely? Do this when someone asks you to delete what you have about them.",
  "newsletter.admin.joined": "Joined {when}",
  "newsletter.admin.leftOn": "Left {when}",
  "newsletter.admin.source.site": "On the website",
  "newsletter.admin.source.staff": "Added by staff",
  "newsletter.admin.count": "Subscribers",
  "newsletter.admin.thisMonth": "{count} in the last 30 days",
  "newsletter.admin.link": "Link to leave",

  "newsletter.problem.email": "That email address doesn't look right.",
  "newsletter.problem.left": "They left the list. Only they can sign up again.",
  "newsletter.problem.tooMany": "That's a lot of sign-ups at once. Try again later.",
  "newsletter.activity.added": "Added {email} to the newsletter list",
  "newsletter.activity.removed": "Took {email} off the newsletter list",
  "newsletter.activity.erased": "Erased someone from the newsletter list",
  "newsletter.activity.downloaded": "Downloaded the newsletter list",
} as const;
