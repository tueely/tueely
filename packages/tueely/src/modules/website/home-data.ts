/**
 * Everything the home page shows, worked out on the server: the owner's
 * words, then a part from each feature that's on and has something to show.
 */
import type { RouterContextProvider } from "react-router";
import { localDate, withoutLinks } from "../../core/index.js";
import { getSiteData, getTueely } from "../../server/index.js";
import { listPosts, postView, type PostView } from "../blog/server.js";
import { listFeaturedItems, orderingExtras, tagLabel, type CatalogItem } from "../catalog/server.js";
import type { FeaturedItemsProps } from "../catalog/ui.js";
import { eventCard, listEvents, type EventCard } from "../events/server.js";
import { listFeaturedPhotos, type GalleryPhoto } from "../gallery/server.js";
import { loyaltyPlan, planWords } from "../loyalty/server.js";
import { asap, leadMinutes, orderingConfig } from "../ordering/server.js";
import { listReviews, reviewView, type ReviewView } from "../reviews/server.js";
import { listServices, serviceView } from "../services/server.js";
import type { ServiceView } from "../services/ui.js";
import type { HeroProps } from "./hero.js";
import { readHome, type HomeSection, type HomeSettings, type HomeStory } from "./home.js";
import type { RewardsProps, TodayFact, VisitProps } from "./sections.js";
import { listFaqs, shownFaqs, type Faq } from "./server.js";

interface Titled {
  readonly title: string;
  readonly link: { readonly href: string; readonly label: string } | null;
}

export type HomePart =
  | { readonly id: "today"; readonly facts: readonly TodayFact[] }
  | ({ readonly id: "featured"; readonly featured: FeaturedItemsProps } & Titled)
  | ({ readonly id: "services"; readonly services: readonly ServiceView[] } & Titled)
  | { readonly id: "story"; readonly story: HomeStory }
  | ({ readonly id: "events"; readonly events: readonly EventCard[] } & Titled)
  | ({ readonly id: "reviews"; readonly reviews: readonly ReviewView[] } & Titled)
  | ({ readonly id: "gallery"; readonly photos: readonly GalleryPhoto[] } & Titled)
  | ({ readonly id: "blog"; readonly posts: readonly PostView[] } & Titled)
  | { readonly id: "loyalty"; readonly rewards: RewardsProps }
  | ({ readonly id: "faq"; readonly faqs: readonly Faq[] } & Titled)
  | { readonly id: "visit"; readonly visit: VisitProps };

export interface HomeData {
  readonly hero: HeroProps;
  readonly parts: readonly HomePart[];
}

export async function homeData(context: Readonly<RouterContextProvider>, request: Request): Promise<HomeData> {
  const tueely = getTueely(context);
  const { site, settings } = tueely;
  const [home, data] = await Promise.all([settings.get<unknown>("website.home").then(readHome), getSiteData(context, request)]);

  const parts = await Promise.all(
    home.sections
      .filter((section) => section.on)
      .map(async (section) => {
        try {
          return await buildPart(section.id, section.title || site.t(`website.home.${section.id}`), { context, home, data });
        } catch (error) {
          // One feature's trouble mustn't take the home page down.
          console.error(`The home page's "${section.id}" section couldn't be made:`, error);
          return null;
        }
      }),
  );
  const shown = parts.filter((part): part is HomePart => part !== null);
  return {
    hero: {
      layout: home.hero.layout,
      sign: home.hero.sign || site.site.name,
      text: home.hero.text || site.site.description || site.site.tagline || null,
      photo: home.hero.photo || null,
      photoAlt: home.hero.photoAlt,
      actions: site.actions,
      // The strip under it says so already.
      status: shown.some((part) => part.id === "today") ? null : (data.hours?.status ?? null),
    },
    parts: shown,
  };
}

interface PartContext {
  readonly context: Readonly<RouterContextProvider>;
  readonly home: HomeSettings;
  readonly data: Awaited<ReturnType<typeof getSiteData>>;
}

/** One section's data, or null when there's nothing to show in it. */
async function buildPart(id: HomeSection, title: string, { context, home, data }: PartContext): Promise<HomePart | null> {
  const tueely = getTueely(context);
  const { site, db, settings } = tueely;
  const link = (route: string, label: string) => (site.hasRoute(route) ? { href: site.href(route), label: site.t(label) } : null);

  switch (id) {
    case "today": {
      const facts = await todayFacts(context, data);
      return facts.length > 1 ? { id, facts } : null;
    }
    case "featured": {
      if (!site.has("catalog")) return null;
      const items = await listFeaturedItems(db, { limit: 5 });
      if (items.length === 0) return null;
      const [showPrices, ordering] = await Promise.all([settings.get<boolean>("catalog.showPrices"), orderingExtras(context, items)]);
      const tags = [...new Set(items.flatMap((item) => item.tags))];
      return {
        id,
        title,
        link: link("catalog.index", "catalog.seeAll"),
        featured: {
          items,
          hrefs: site.hasRoute("catalog.item") ? Object.fromEntries(items.map((item: CatalogItem) => [item.id, site.href("catalog.item", { item: item.slug ?? item.id })])) : {},
          words: { soldOut: site.t("catalog.soldOut"), tags: site.t("catalog.tags"), wasPrice: site.t("catalog.wasPrice"), onlyLeft: site.t("catalog.onlyLeft") },
          tags: tags.map((value) => ({ value, label: tagLabel(site.t, value) })),
          currency: site.site.currency,
          locale: site.site.locale,
          showPrices: showPrices ?? true,
          ordering,
        },
      };
    }
    case "services": {
      if (!site.has("services")) return null;
      const services = await listServices(db, { featured: true, limit: 5 });
      return services.length > 0 ? { id, title, services: services.map((service) => serviceView(site, service)), link: link("services.index", "services.seeAll") } : null;
    }
    case "story": {
      const { title: heading, text, link: more } = home.story;
      return heading ? { id, story: { ...home.story, text: withoutLinks(text, site.isOff), link: more && !site.isOff(more.href) ? more : null } } : null;
    }
    case "events": {
      if (!site.has("events")) return null;
      const events = (await listEvents(db, "upcoming", { limit: 6 })).filter((event) => event.status === "published").slice(0, 3);
      return events.length > 0 ? { id, title, events: events.map((event) => eventCard(site, event)), link: link("events.index", "events.seeAll") } : null;
    }
    case "reviews": {
      if (!site.has("reviews")) return null;
      const reviews = await listReviews(db, "shown", { featured: true, limit: 3 });
      return reviews.length > 0 ? { id, title, reviews: reviews.map((review) => reviewView(site, review)), link: link("reviews.index", "reviews.seeAll") } : null;
    }
    case "blog": {
      if (!site.has("blog")) return null;
      const [{ posts }, showAuthor] = await Promise.all([listPosts(db, { limit: 3 }), settings.get<boolean>("blog.showAuthor")]);
      return posts.length > 0 ? { id, title, posts: posts.map((post) => postView(site, post, { showAuthor: showAuthor ?? true })), link: link("blog.index", "blog.seeAll") } : null;
    }
    case "loyalty": {
      if (!site.hasRoute("loyalty.join")) return null;
      const plan = await loyaltyPlan(db, site);
      // Nothing to promise until the owner has said what the reward is.
      if (!plan.isChosen) return null;
      const words = planWords(site, plan);
      return { id, rewards: { title, site: site.site.name, stamps: plan.stamps, stamped: 3, label: site.t("loyalty.progress", { count: 3, total: plan.stamps }), text: words.intro, rule: words.rule, next: words.next, reward: plan.reward, action: { href: site.href("loyalty.join"), label: words.getCard } } };
    }
    case "gallery": {
      if (!site.has("gallery")) return null;
      const photos = await listFeaturedPhotos(db, 6);
      const shown = photos.map((photo) => (photo.linkUrl && site.isOff(photo.linkUrl) ? { ...photo, linkUrl: null } : photo));
      return photos.length >= 3 ? { id, title, photos: shown, link: link("gallery.index", "website.home.allPhotos") } : null;
    }
    case "faq": {
      const faqs = await listFaqs(db, { featured: true });
      return faqs.length > 0 ? { id, title, faqs: shownFaqs(site, faqs.slice(0, 6)), link: link("website.faq", "website.home.allFaqs") } : null;
    }
    case "visit":
      return data.hours || data.contact ? { id, visit: { title, hours: data.hours, contact: data.contact, actions: site.actions.slice(1, 2) } } : null;
  }
}

/** What someone on their way wants to know. */
async function todayFacts(context: Readonly<RouterContextProvider>, data: PartContext["data"]): Promise<TodayFact[]> {
  const tueely = getTueely(context);
  const { site } = tueely;
  const facts: TodayFact[] = [];
  if (data.hours) {
    const { label, detail, note } = data.hours.status;
    facts.push({ kind: "open", text: label, detail: detail ?? note ?? null, href: site.hasRoute("website.visit") ? site.href("website.visit") : null });
  }
  if (site.hasRoute("ordering.checkout") && site.hasRoute("catalog.index")) {
    const config = await orderingConfig(tueely);
    if (config.accepting && config.pickup) {
      const now = asap(Date.now(), config.schedule, config.timing, { isDelivery: false });
      const href = site.href("catalog.index");
      facts.push(
        now.ok
          ? { kind: "order", text: site.t("website.today.pickup", { minutes: leadMinutes(false, config.timing) }), detail: site.t("website.today.order"), href }
          : { kind: "order", text: site.t("website.today.orderAhead"), detail: site.t("website.today.orderAheadDetail"), href },
      );
    }
  }
  if (site.has("events")) {
    const today = localDate(Date.now(), site.site.timezone);
    const [event] = (await listEvents(tueely.db, "upcoming", { limit: 3 })).filter((entry) => entry.status === "published" && localDate(new Date(entry.startsAt), site.site.timezone) === today);
    if (event) {
      const card = eventCard(site, event);
      facts.push({ kind: "event", text: card.title, detail: site.t("website.today.event", { time: card.time }), href: card.href });
    }
  }
  if (data.contact?.address) {
    const { street, city } = site.site.contact?.address ?? { street: data.contact.address.text, city: "" };
    facts.push({ kind: "place", text: [street, city].filter(Boolean).join(", "), detail: data.contact.address.directions, href: data.contact.address.mapUrl });
  }
  if (facts.length < 4 && data.contact?.phone) facts.push({ kind: "phone", text: data.contact.phone.text, detail: data.contact.phone.label, href: data.contact.phone.href });
  return facts;
}
