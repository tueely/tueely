/**
 * What a section of a page shows from somewhere else, and where each thing
 * in it is changed: the people, the programs, the posts. The page's editor
 * lists it under the drawing, so that whoever sees something on a page can
 * change it from there. People and questions open right there; everything
 * else has an editor of its own.
 */
import type { RouterContextProvider } from "react-router";
import type { NavLink } from "../../core/index.js";
import { getTueely, type StaffMember } from "../../server/index.js";
import { listPosts, postView } from "../blog/server.js";
import { getPage as getChannelPage, listPages as listChannelPages, listTimes, pageView } from "../channels/server.js";
import { listFeaturedItems } from "../catalog/server.js";
import { eventCard, listEvents } from "../events/server.js";
import { getForm } from "../forms/server.js";
import { listFeaturedPhotos } from "../gallery/server.js";
import { getPlan } from "../giving/server.js";
import { listReviews } from "../reviews/server.js";
import { listServices, serviceView } from "../services/server.js";
import { listFlyers } from "../sharing/server.js";
import { SECTION_SOURCES, type PageSection } from "./section.js";
import { listFaqs, listPeople, type Faq, type Person } from "./server.js";

/** One thing with an editor of its own. */
export interface ContentEntry {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
  readonly photo: string | null;
  readonly href: string;
}

export type SectionContents = {
  /** How the owner says which ones show here. Empty when it needs no saying. */
  readonly note: string;
  /** The page of the admin that has all of them. */
  readonly all: NavLink | null;
} & (
  | { readonly of: "people"; readonly people: readonly Person[]; /** The team a new one is in. */ readonly team: string }
  | { readonly of: "faqs"; readonly faqs: readonly Faq[]; readonly topic: string; /** Whether a new one has to be marked for the home page to show here. */ readonly isFeatured: boolean }
  | { readonly of: "entries"; readonly entries: readonly ContentEntry[]; readonly add: NavLink | null }
);

type Context = Readonly<RouterContextProvider>;

/** What a section shows, for someone who may change it. Null when it's all in the section itself, when its feature is off, and when they may not. */
export async function sectionContents(context: Context, staff: StaffMember, section: Pick<PageSection, "kind" | "from" | "count">): Promise<SectionContents | null> {
  const { site, db } = getTueely(context);
  const { kind, from, count } = section;
  const source = SECTION_SOURCES[kind];
  if (source && !site.has(source)) return null;
  const may = (permission: string) => staff.permissions.has(permission);
  const link = (route: string, label: string, params?: Readonly<Record<string, string>>): NavLink => ({ href: site.href(route, params), label });
  const everything = (route: string, name: string) => link(route, site.t("website.contents.all", { name: site.t(name) }));
  const marked = (name: string) => site.t("website.contents.marked", { name: site.t(name) });
  const entries = (note: string, all: NavLink | null, list: readonly ContentEntry[], add: NavLink | null = null): SectionContents => ({ of: "entries", note, all, entries: list, add });

  switch (kind) {
    case "people": {
      const people = (await listPeople(db, { includeHidden: true })).filter((person) => !from || person.team === from);
      return { of: "people", note: "", all: everything("website.adminPeople", "website.admin.people"), people, team: from };
    }
    case "faq": {
      const faqs = (await listFaqs(db, { includeHidden: true })).filter((faq) => (from ? faq.topic === from : faq.isFeatured));
      return { of: "faqs", note: from ? "" : marked("website.faq.featured"), all: everything("website.adminFaqs", "website.admin.faqs"), faqs, topic: from, isFeatured: !from };
    }
    case "services":
    case "timetable": {
      if (!may("services.edit")) return null;
      const isWeek = kind === "timetable";
      const all = await listServices(db, isWeek || from ? {} : { featured: true, limit: count });
      const services = all.filter((service) => (!from || service.groupId === from) && (!isWeek || service.times.length > 0)).slice(0, isWeek ? undefined : count);
      return entries(
        isWeek || from ? "" : marked("services.field.featured"),
        everything("services.admin", "services.title"),
        services.map((service) => {
          const view = serviceView(site, service);
          return { id: service.id, name: service.name, detail: [view.audience, view.price].filter(Boolean).join(", "), photo: service.imageUrl, href: site.href("services.adminItem", { id: service.id }) };
        }),
        link("services.adminItem", site.t("services.admin.add"), { id: "new" }),
      );
    }
    case "featured": {
      if (!may("catalog.edit")) return null;
      const items = await listFeaturedItems(db, { limit: count });
      return entries(
        marked("catalog.field.featured"),
        everything("catalog.admin", "catalog.admin.title"),
        items.map((item) => ({ id: item.id, name: item.name, detail: item.description ?? "", photo: item.imageUrl, href: site.href("catalog.adminItem", { id: item.id }) })),
        link("catalog.adminItem", site.t("catalog.admin.addItem"), { id: "new" }),
      );
    }
    case "events": {
      if (!may("events.edit")) return null;
      const events = (await listEvents(db, "upcoming", { limit: count * 2 })).filter((event) => event.status === "published").slice(0, count);
      return entries(
        site.t("website.contents.next"),
        everything("events.admin", "events.title"),
        events.map((event) => ({ id: event.id, name: event.title, detail: eventCard(site, event).day, photo: event.imageUrl, href: site.href("events.adminEvent", { id: event.id }) })),
        link("events.adminEvent", site.t("events.admin.add"), { id: "new" }),
      );
    }
    case "blog": {
      if (!may("blog.write")) return null;
      const { posts } = await listPosts(db, { limit: count, ...(from ? { topic: from } : {}) });
      return entries(
        site.t("website.contents.newest"),
        everything("blog.admin", "blog.admin.title"),
        posts.map((post) => {
          const view = postView(site, post, { showAuthor: false });
          return { id: post.id, name: post.title, detail: view.date, photo: view.cover?.src ?? null, href: site.href("blog.adminPost", { id: post.id }) };
        }),
        link("blog.adminPost", site.t("blog.admin.add"), { id: "new" }),
      );
    }
    case "reviews": {
      if (!may("reviews.manage")) return null;
      const reviews = await listReviews(db, "shown", { featured: true, limit: count });
      const all = everything("reviews.admin", "reviews.title");
      // They have one page between them.
      return entries(marked("reviews.admin.featured"), all, reviews.map((review) => ({ id: review.id, name: review.name, detail: review.text, photo: null, href: `${all.href}?view=shown#${review.id}` })));
    }
    case "gallery": {
      if (!may("gallery.manage")) return null;
      const photos = await listFeaturedPhotos(db, count);
      const all = everything("gallery.admin", "gallery.admin.title");
      return entries(marked("gallery.admin.featured"), all, photos.map((photo) => ({ id: photo.id, name: photo.caption || photo.alt, detail: "", photo: photo.imageUrl, href: `${all.href}?photo=${photo.id}` })));
    }
    case "form": {
      if (!may("forms.edit")) return null;
      const form = await getForm(db, { id: from });
      const all = everything("forms.admin", "forms.title");
      return entries("", all, form ? [{ id: form.id, name: form.title, detail: site.t("website.contents.form", { count: form.questions.filter((question) => question.kind !== "heading").length }), photo: null, href: site.href("forms.adminForm", { id: form.id }) }] : []);
    }
    case "channels": {
      if (!may("channels.edit")) return null;
      const found = from ? await getChannelPage(db, { id: from }) : null;
      const pages = from ? (found ? [found] : []) : await listChannelPages(db);
      return entries(
        from ? "" : site.t("website.contents.newest"),
        everything("channels.admin", "channels.title"),
        pages.map((page) => ({ id: page.id, name: page.title, detail: pageView(site, page).size, photo: page.imageUrl, href: site.href("channels.adminPage", { id: page.id }) })),
      );
    }
    case "live": {
      if (!may("channels.edit")) return null;
      const [pages, times] = await Promise.all([listChannelPages(db, { look: "posts" }), listTimes(db)]);
      return entries(
        site.t("website.contents.live"),
        everything("channels.admin", "channels.title"),
        // Without any times yet, they're written on one of these.
        pages.filter((page) => (from ? page.id === from : times.size === 0 || times.has(page.id))).map((page) => ({ id: page.id, name: page.title, detail: pageView(site, page).size, photo: page.imageUrl, href: site.href("channels.adminPage", { id: page.id }) })),
      );
    }
    case "quotes": {
      if (!may("channels.edit")) return null;
      const pages = (await listChannelPages(db, { all: true, look: "quotes" })).filter((page) => !from || page.id === from);
      return entries(
        site.t("website.contents.quotes"),
        everything("channels.admin", "channels.title"),
        pages.map((page) => ({ id: page.id, name: page.title, detail: pageView(site, page).size, photo: page.imageUrl, href: site.href("channels.adminPage", { id: page.id }) })),
      );
    }
    case "giving": {
      if (!may("giving.edit")) return null;
      const goals = from ? (await getPlan(db)).goals.filter((goal) => goal.id === from) : [];
      const all = link("giving.admin", site.t("website.contents.giving"));
      return entries("", all, goals.map((goal) => ({ id: goal.id, name: goal.title, detail: "", photo: goal.photo || null, href: all.href })));
    }
    case "sharing": {
      if (!may("sharing.edit")) return null;
      const up = await listFlyers(db, site);
      const flyers = from ? up.filter((flyer) => flyer.id === from) : up.slice(0, count);
      return entries(
        "",
        everything("sharing.admin", "sharing.title"),
        flyers.map((flyer) => ({ id: flyer.id, name: flyer.title, detail: "", photo: flyer.imageUrl, href: site.href("sharing.adminItem", { id: flyer.id }) })),
        link("sharing.adminItem", site.t("sharing.admin.add"), { id: "new" }),
      );
    }
    case "loyalty":
      return may("core.settings") ? entries("", link("core.settings", site.t("website.contents.loyalty")), []) : null;
    case "visit": {
      const parts = [
        ...(may("core.hours") ? [{ id: "hours", name: site.t("core.admin.hours"), detail: site.t("core.admin.hoursAbout"), photo: null, href: site.href("core.hours") }] : []),
        ...(may("core.business") ? [{ id: "business", name: site.t("core.admin.business"), detail: site.t("core.admin.businessAbout"), photo: null, href: site.href("core.business") }] : []),
      ];
      return parts.length > 0 ? entries("", null, parts) : null;
    }
    default:
      return null;
  }
}
