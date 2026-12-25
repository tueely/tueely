// Module shape.
import { defineModule } from "../../core/index.js";

const page = (file: string) => `dist/modules/services/routes/${file}.js`;

/**
 * What the business does rather than sells: haircuts, repairs, lessons,
 * private hire. Each has a price or a way to ask for one, how long it takes
 * and a page of its own. With bookings on, people choose one when they
 * book; with quotes on, one that has to be priced leads to that form.
 */
export function services() {
  return defineModule({
    name: "services",
    title: "services.title",
    about: "services.about",
    icon: "service",
    package: "tueely",
    enhances: ["bookings", "enquiries"],
    permissions: { "services.edit": { label: "services.permission.edit", roles: ["manager", "editor"] } },
    routes: [
      { id: "services.index", path: "services", file: page("services-page") },
      { id: "services.item", path: "services/:service", file: page("service-page") },
      { id: "services.admin", path: "admin/services", file: page("admin-services"), area: "admin" },
      { id: "services.adminItem", path: "admin/services/:id", file: page("admin-service"), area: "admin" },
    ],
    nav: [{ route: "services.index", label: "services.title" }],
    action: { route: "services.index", label: "services.action", standIn: 3 },
    adminNav: [{ route: "services.admin", label: "services.title", description: "services.admin.about", permission: "services.edit", group: "sell", icon: "service" }],
    setup: [
      {
        label: "services.setup",
        route: "services.admin",
        permission: "services.edit",
        done: async ({ db }) => (await db.prepare("SELECT 1 AS found FROM services_items LIMIT 1").first()) !== null,
      },
    ],
    migrations: "migrations/services",
    vocabulary: SERVICES_VOCABULARY,
    sitemapPaths: async (db, href) => {
      const { results } = await db.prepare("SELECT slug, name FROM services_items WHERE is_visible = 1 ORDER BY position").all<{ slug: string; name: string }>();
      return results.map((row) => ({ path: href("services.item", { service: row.slug }), title: row.name }));
    },
  });
}

export const SERVICES_VOCABULARY = {
  "services.title": "Services",
  "services.action": "See what we do",
  "services.about": "A list of what you do, with prices and how long each takes. People can choose one when they book.",
  "services.intro": "What we do, what it costs and how long it takes.",
  "services.empty": "Our services will be listed here soon.",
  "services.other": "Everything else",
  "services.more": "Also from us",
  "services.back": "All services",
  "services.book": "Book this",
  "services.ask": "Ask for a price",
  "services.contact": "Get in touch",
  "services.takes": "How long",
  "services.costs": "Price",
  "services.notFound": "We don't offer that any more.",
  "services.seeAll": "See everything we do",

  "services.price.from": "From {price}",
  "services.price.hour": "{price} an hour",
  "services.price.person": "{price} a person",
  "services.price.free": "Free",
  "services.price.ask": "Priced to suit",
  "services.duration.minutes": "{minutes} min",
  "services.duration.hour": "1 hour",
  "services.duration.hours": "{hours} hours",
  "services.duration.both": "{hours} h {minutes} min",

  "services.permission.edit": "Change services and their prices",
  "services.setup": "List what you do",

  "services.admin.about": "What you do, what it costs and how long it takes.",
  "services.admin.add": "Add a service",
  "services.admin.none": "Nothing here yet. Add the first thing people ask you for.",
  "services.admin.groups": "Headings",
  "services.admin.groupsHint": "Group your services under headings. Leave this empty to list them all together.",
  "services.admin.groupName": "Heading",
  "services.admin.groupDescription": "A line under it (optional)",
  "services.admin.addGroup": "Add a heading",
  "services.admin.deleteGroup": "Delete {name}? Its services stay, under no heading.",
  "services.admin.noGroup": "No heading",
  "services.admin.hidden": "Hidden",
  "services.admin.featured": "On the home page",
  "services.admin.see": "See it on the site",

  "services.field.name": "Name",
  "services.field.summary": "In one sentence",
  "services.field.summaryHint": "Shown in the list, under the name.",
  "services.field.body": "The whole story",
  "services.field.group": "Heading",
  "services.field.priceKind": "How it's priced",
  "services.field.price": "Price",
  "services.field.priceHint": "Leave it empty if it's free or has to be quoted.",
  "services.field.duration": "How long it takes",
  "services.field.durationHint": "In minutes. Leave it empty if it varies.",
  "services.field.bookable": "People can book it",
  "services.field.featured": "Show it on the home page",
  "services.field.visible": "Show it on the website",
  "services.field.photo": "Photo",
  "services.kind.fixed": "One price",
  "services.kind.from": "From a price",
  "services.kind.hour": "By the hour",
  "services.kind.person": "By the person",
  "services.kind.free": "Free",
  "services.kind.ask": "Ask for a price",
  "services.details": "Details",
  "services.deleteConfirm": "Delete {name}? This can't be undone.",

  "services.problem.name": "Give it a name.",
  "services.problem.price": "Write the price, such as 45 or 45.00.",
  "services.problem.notFound": "That service has been deleted.",
  "services.problem.group": "Give the heading a name.",

  "services.activity.saved": "Changed the service {name}",
  "services.activity.added": "Added the service {name}",
  "services.activity.deleted": "Deleted the service {name}",
  "services.activity.groups": "Changed the headings for services",
} as const;
