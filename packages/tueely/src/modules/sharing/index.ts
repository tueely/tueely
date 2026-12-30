// Module shape.
import { defineModule, editorId, localDate } from "../../core/index.js";

const page = (file: string) => `dist/modules/sharing/routes/${file}.js`;

/**
 * Flyers, posters and cards that people pass on: a sale, a fundraiser, a new
 * class. Each has a page of its own, so that its link arrives with the
 * picture, and can be sent in two presses, saved or printed. They can be put
 * on any page as a section.
 */
export function sharing() {
  return defineModule({
    name: "sharing",
    title: "sharing.title",
    about: "sharing.about",
    icon: "share",
    package: "tueely",
    permissions: { "sharing.edit": { label: "sharing.permission.edit", roles: ["manager", "editor"] } },
    routes: [
      { id: "sharing.index", path: "share", file: page("flyers") },
      { id: "sharing.item", path: "share/:flyer", file: page("flyer") },
      { id: "sharing.sent", path: "share/:flyer/sent", file: page("sent"), area: "api" },
      { id: "sharing.admin", path: "admin/flyers", file: page("admin-flyers"), area: "admin" },
      { id: "sharing.adminItem", path: "admin/flyers/:id", file: page("admin-flyer"), area: "admin" },
    ],
    nav: [{ route: "sharing.index", label: "sharing.title", place: "footer" }],
    adminNav: [{ route: "sharing.admin", label: "sharing.title", description: "sharing.admin.about", also: "sharing.admin.also", permission: "sharing.edit", group: "website", icon: "share" }],
    editors: {
      "sharing.index": { route: "sharing.admin", permission: "sharing.edit" },
      "sharing.item": { route: "sharing.adminItem", permission: "sharing.edit", find: editorId("sharing_items", "flyer") },
    },
    migrations: "migrations/sharing",
    content: [{ table: "sharing_items", title: "sharing.title", name: ["title"], unique: ["slug"], stays: ["sends"], page: { route: "sharing.item", param: "flyer" }, edit: { route: "sharing.adminItem", permission: "sharing.edit" } }],
    vocabulary: SHARING_VOCABULARY,
    sitemapPaths: async (db, href) => {
      // A day behind at most, wherever the business is: the page itself knows exactly.
      const { results } = await db
        .prepare("SELECT slug, title FROM sharing_items WHERE is_visible = 1 AND (ends_on IS NULL OR ends_on >= ?) ORDER BY position")
        .bind(localDate(Date.now(), "UTC"))
        .all<{ slug: string; title: string }>();
      return results.map((row) => ({ path: href("sharing.item", { flyer: row.slug }), title: row.title }));
    },
  });
}

export const SHARING_VOCABULARY = {
  "sharing.title": "Flyers",
  "sharing.about": "Flyers, posters and cards people can send to friends or print. Each has its own page, so its link arrives with the picture.",
  "sharing.heading": "Pass it on",
  "sharing.intro": "Know someone who'd like one of these? Send it to them, or print one and put it up.",
  "sharing.empty": "There's nothing to pass on right now.",
  "sharing.seeAll": "See them all",
  "sharing.back": "All flyers",
  "sharing.notFound": "That flyer isn't up any more.",
  "sharing.more": "More about it",
  "sharing.send": "Send the picture",
  "sharing.save": "Save the picture",
  "sharing.print": "Print it",
  "sharing.larger": "See it larger",
  "sharing.until": "Until {date}",

  "sharing.permission.edit": "Put up and change flyers",

  "sharing.admin.about": "What people can send to friends or print, and how often they do.",

  "sharing.admin.also": "flyers, share, posters, leaflets, cards, print, send to friends",
  "sharing.admin.add": "New flyer",
  "sharing.admin.none": "Nothing here yet. Add a flyer, a poster or a card: any picture people might send to someone.",
  "sharing.admin.hidden": "Hidden",
  "sharing.admin.over": "Over",
  "sharing.admin.sends": "Passed on {count} times",
  "sharing.admin.sendsOne": "Passed on once",
  "sharing.admin.sendsNone": "Not passed on yet",
  "sharing.admin.see": "See it on the site",
  "sharing.admin.where": "On the site",
  "sharing.admin.deleteConfirm": "Delete {name}? Links people have already sent will stop working.",

  "sharing.field.title": "Name",
  "sharing.field.message": "What goes along with it",
  "sharing.field.messageHint": "The words people send with it, before the link. They can change them.",
  "sharing.field.picture": "Picture",
  "sharing.field.pictureHint": "Any shape. It's shown whole, never cut.",
  "sharing.field.alt": "What it says",
  "sharing.field.altHint": "Everything on it that matters, for people who can't see it.",
  "sharing.field.print": "A file to print",
  "sharing.field.printHint": "A PDF prints sharper than the picture. Without one, the picture is printed.",
  "sharing.field.link": "Where to find out more",
  "sharing.field.linkHint": "A page of your site, such as {example}, or a full address.",
  "sharing.field.linkLabel": "The button's words",
  "sharing.field.visible": "Show it on the site",
  "sharing.field.endsOn": "Last day",
  "sharing.field.endsOnHint": "It comes down by itself the day after. Leave it empty to keep it up.",

  "sharing.problem.title": "Give it a name.",
  "sharing.problem.picture": "Add the picture.",
  "sharing.problem.link": "An address starts with https:// or with /.",
  "sharing.problem.date": "Choose a day.",

  "sharing.activity.added": "Added the flyer “{name}”",
  "sharing.activity.saved": "Changed the flyer “{name}”",
  "sharing.activity.deleted": "Deleted the flyer “{name}”",
};
