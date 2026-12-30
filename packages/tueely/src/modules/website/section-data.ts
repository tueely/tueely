/**
 * What each section of a page shows, worked out on the server. One with
 * nothing to show, or whose feature is off or in trouble, is left out.
 */
import type { RouterContextProvider } from "react-router";
import { localDate, readEmbed, shareView, siteOrigin, withoutLinks, type Embed, type NavLink, type PictureView, type ResolvedSite, type ShareView } from "../../core/index.js";
import { wordsFor } from "../../admin/index.js";
import { getSiteData, getTueely, visitorPicture } from "../../server/index.js";
import { EMBED_WORDS, type EmbedWords } from "../../ui/index.js";
import {
  allLabel,
  currentLive,
  getPage as getChannelPage,
  listPages as listChannelPages,
  listPlaylists,
  listPosts as listChannelPosts,
  listSounds,
  pageView,
  postViews,
  readWeek,
  refreshYouTube,
  sayingForToday,
  sayingPicture,
  sayingView,
  shelfViews,
  tracksHref,
  type LiveView,
  type LiveWeek,
  type PageView as ChannelPageView,
  type PostView as ChannelPostView,
  type SayingView,
  type ShelfPage,
} from "../channels/server.js";
import { CHANNEL_WORDS, playable, WEEK_WORDS, type ChannelWords, type PlayerTrack, type WeekWords } from "../channels/ui.js";
import { listPosts, postView, type PostView } from "../blog/server.js";
import { itemLayout, listFeaturedItems, orderingExtras, tagLabel, type CatalogItem } from "../catalog/server.js";
import type { FeaturedItemsProps } from "../catalog/ui.js";
import { eventCard, listEvents, type EventCard } from "../events/server.js";
import { formView, getForm, type FormViewData } from "../forms/server.js";
import { listFeaturedPhotos } from "../gallery/server.js";
import { getPlan, givingView, helpLinks, type GivingPlan, type GivingView } from "../giving/server.js";
import type { PhotoGridWords, PhotoView } from "../gallery/ui.js";
import { loyaltyPlan, planWords } from "../loyalty/server.js";
import { newsletterForm } from "../newsletter/server.js";
import type { NewsletterFormData } from "../newsletter/ui.js";
import { asap, leadMinutes, orderingConfig } from "../ordering/server.js";
import { listReviews, reviewView, type ReviewView } from "../reviews/server.js";
import { listServices, serviceView, weekOf } from "../services/server.js";
import type { ServiceLayout, ServiceView, WeekView } from "../services/ui.js";
import { flyerView, listFlyers, type FlyerView } from "../sharing/server.js";
import type { HomeStory } from "./home.js";
import { siteButtons } from "./links.js";
import type { PeopleData } from "./people.js";
import { SECTION_SOURCES, type PageSection, type SectionItem, type SectionLink, type SectionTone } from "./section.js";
import type { RewardsProps, TodayFact, VisitProps } from "./sections.js";
import { listFaqs, listPeople, shownFaqs, type Faq } from "./server.js";

/** A photo of a section's own. */
export interface SectionPhoto {
  readonly src: string;
  readonly alt: string;
}

/** A video by itself, which the browser plays. */
const VIDEO_FILE = /^(\/(?!\/)|https:\/\/)\S+\.(mp4|webm|m4v|mov)(\?\S*)?$/i;

/** What the owner wrote in it. */
interface Written {
  /** Markdown. */
  readonly text: string;
  readonly photo: SectionPhoto | null;
  readonly side: "left" | "right";
  readonly links: readonly SectionLink[];
}

export type SectionView = {
  readonly id: string;
  readonly tone: SectionTone;
  /** Empty for none. */
  readonly title: string;
  /** To the rest of it. */
  readonly link: NavLink | null;
} & (
  | { readonly kind: "today"; readonly facts: readonly TodayFact[] }
  | { readonly kind: "story"; readonly story: HomeStory }
  | ({ readonly kind: "text" | "call" } & Written)
  | ({ readonly kind: "cards" | "steps"; readonly items: readonly SectionItem[] } & Written)
  | ({ readonly kind: "photos"; readonly photos: readonly PhotoView[]; readonly words: PhotoGridWords } & Written)
  | ({ readonly kind: "video"; readonly href: string; /** null for a file, which the browser plays itself. */ readonly embed: Embed | null; readonly name: string; readonly words: EmbedWords } & Written)
  | { readonly kind: "featured"; readonly featured: FeaturedItemsProps }
  | { readonly kind: "services"; readonly services: readonly ServiceView[]; readonly layout: ServiceLayout }
  | { readonly kind: "timetable"; readonly week: WeekView }
  | { readonly kind: "events"; readonly events: readonly EventCard[] }
  | { readonly kind: "reviews"; readonly reviews: readonly ReviewView[] }
  | { readonly kind: "gallery"; readonly photos: readonly PhotoView[] }
  | { readonly kind: "blog"; readonly posts: readonly PostView[] }
  | { readonly kind: "people"; readonly people: PeopleData }
  | { readonly kind: "faq"; readonly faqs: readonly Faq[] }
  | ({ readonly kind: "form"; readonly form: FormViewData } & Written)
  | ({
      readonly kind: "channels";
      /** null for the latest of all of them. */
      readonly page: ChannelPageView | null;
      /** The page's playlists, when it has any: they say more than its latest posts. */
      readonly shelf: readonly ShelfPage[];
      readonly posts: readonly ChannelPostView[];
      /** What plays, when they're all recordings: then they're a list, not cards. */
      readonly queue: readonly PlayerTrack[];
      /** Where the rest of what plays is, when that isn't all. */
      readonly all: string | null;
      readonly live: readonly LiveView[];
      readonly words: ChannelWords;
    } & Written)
  | ({ readonly kind: "live"; readonly week: LiveWeek; readonly most: number; readonly words: WeekWords } & Written)
  | { readonly kind: "quotes"; readonly saying: SayingView; readonly date: string; readonly share: ShareView; readonly picture: PictureView | null }
  | ({ readonly kind: "giving"; readonly giving: GivingView } & Written)
  | ({ readonly kind: "sharing"; readonly flyers: readonly FlyerView[] } & Written)
  | { readonly kind: "newsletter"; readonly text: string; readonly form: NewsletterFormData }
  | { readonly kind: "loyalty"; readonly rewards: RewardsProps }
  | { readonly kind: "visit"; readonly visit: VisitProps }
);

type Context = Readonly<RouterContextProvider>;
type SiteData = Awaited<ReturnType<typeof getSiteData>>;

export interface SectionExtras {
  /** The home page's story. */
  readonly story?: HomeStory;
}

/** Every section of a page that's on and has something to show, in order. */
export async function sectionViews(context: Context, request: Request, sections: readonly PageSection[], extras: SectionExtras = {}): Promise<SectionView[]> {
  const { site } = getTueely(context);
  const views = await Promise.all(
    sections
      .filter((section) => section.on && (!SECTION_SOURCES[section.kind] || site.has(SECTION_SOURCES[section.kind]!)))
      .map(async (section) => {
        try {
          return await sectionView(context, request, section, extras);
        } catch (error) {
          // One feature's trouble mustn't take the page down.
          console.error(`The "${section.kind}" section couldn't be made:`, error);
          return null;
        }
      }),
  );
  return views.filter((view): view is SectionView => view !== null);
}

/** The links that go somewhere on this site. One to a feature that's off is left out. */
const working = (site: ResolvedSite, links: readonly SectionLink[]) => links.filter((link) => !site.isOff(link.href));

/** What it holds of its own, without links to what's switched off. */
function written(site: ResolvedSite, section: PageSection): Written {
  return {
    text: withoutLinks(section.text, site.isOff),
    photo: section.photo ? { src: section.photo, alt: section.photoAlt } : null,
    side: section.side,
    links: working(site, section.links),
  };
}

export const gridWords = (site: ResolvedSite): PhotoGridWords => ({
  open: site.t("website.photos.open"),
  close: site.t("core.nav.close"),
  previous: site.t("website.photos.previous"),
  next: site.t("website.photos.next"),
  photoOf: site.t("website.photos.photoOf"),
});

/** People as <People> draws them. */
export async function peopleData(context: Context, team = ""): Promise<PeopleData> {
  const { site, db } = getTueely(context);
  const people = (await listPeople(db)).filter((person) => !team || person.team === team);
  const teams = [...new Set(people.map((person) => person.team))];
  return {
    // One team's name is the section's heading already.
    teams: teams.map((name) => ({ name: teams.length > 1 ? name : "", people: people.filter((person) => person.team === name) })),
    words: { more: site.t("core.readMore"), less: site.t("core.readLess") },
  };
}

/** One section, or null when there's nothing to show in it. */
async function sectionView(context: Context, request: Request, section: PageSection, extras: SectionExtras): Promise<SectionView | null> {
  const tueely = getTueely(context);
  const { site, db, settings } = tueely;
  const { id, kind, tone, count, from } = section;
  const own = { id, tone, title: section.title, link: null };
  /** One that shows part of a feature has a heading even when the owner wrote none, and a link to the rest. */
  const shown = (heading: string, route?: string, label?: string) => ({
    ...own,
    title: section.title || heading,
    link: route && label && site.hasRoute(route) ? { href: site.href(route), label: site.t(label) } : null,
  });

  switch (kind) {
    case "text":
    case "call":
      return section.title || section.text || section.photo ? { ...own, kind, ...written(site, section) } : null;
    case "cards":
    case "steps": {
      const items = section.items
        .filter((item) => item.title || item.text || item.photo)
        .map((item) => ({ ...item, text: withoutLinks(item.text, site.isOff), link: item.link && !site.isOff(item.link.href) ? item.link : null }));
      return items.length > 0 ? { ...own, kind, items, ...written(site, section) } : null;
    }
    case "photos": {
      const photos = section.items.filter((item) => item.photo).map((item, index) => ({ id: `${id}-${index}`, imageUrl: item.photo, alt: item.photoAlt, caption: item.title || null }));
      return photos.length > 0 ? { ...own, kind, photos, words: gridWords(site), ...written(site, section) } : null;
    }
    case "video": {
      const { video: href } = section;
      const embed = readEmbed(href);
      if (!embed && !VIDEO_FILE.test(href)) return null;
      return { ...own, kind, href, embed, name: section.title || site.site.name, words: wordsFor(site.t, EMBED_WORDS), ...written(site, section) };
    }
    case "featured": {
      const items = await listFeaturedItems(db, { limit: count });
      if (items.length === 0) return null;
      const [showPrices, layout, ordering] = await Promise.all([settings.get<boolean>("catalog.showPrices"), settings.get<string>("catalog.layout"), orderingExtras(context, items)]);
      const tags = [...new Set(items.flatMap((item) => item.tags))];
      return {
        ...shown(site.t("website.home.featured"), "catalog.index", "catalog.seeAll"),
        kind,
        featured: {
          items,
          hrefs: site.hasRoute("catalog.item") ? Object.fromEntries(items.map((item: CatalogItem) => [item.id, site.href("catalog.item", { item: item.slug ?? item.id })])) : {},
          words: { soldOut: site.t("catalog.soldOut"), tags: site.t("catalog.tags"), wasPrice: site.t("catalog.wasPrice"), onlyLeft: site.t("catalog.onlyLeft") },
          tags: tags.map((value) => ({ value, label: tagLabel(site.t, value) })),
          currency: site.site.currency,
          locale: site.site.locale,
          showPrices: showPrices ?? true,
          ordering,
          layout: itemLayout(layout),
        },
      };
    }
    case "services": {
      const services = from ? (await listServices(db)).filter((service) => service.groupId === from).slice(0, count) : await listServices(db, { featured: true, limit: count });
      if (services.length === 0) return null;
      return { ...shown(site.t("website.home.services"), "services.index", "services.seeAll"), kind, services: services.map((service) => serviceView(site, service)), layout: (await settings.get<ServiceLayout>("services.layout")) ?? "list" };
    }
    case "timetable": {
      const services = await listServices(db);
      const week = weekOf(site, from ? services.filter((service) => service.groupId === from) : services);
      return week ? { ...shown(week.title, "services.index", "services.seeAll"), kind, week } : null;
    }
    case "events": {
      const events = (await listEvents(db, "upcoming", { limit: count * 2 })).filter((event) => event.status === "published").slice(0, count);
      return events.length > 0 ? { ...shown(site.t("website.home.events"), "events.index", "events.seeAll"), kind, events: events.map((event) => eventCard(site, event)) } : null;
    }
    case "reviews": {
      const reviews = await listReviews(db, "shown", { featured: true, limit: count });
      return reviews.length > 0 ? { ...shown(site.t("website.home.reviews"), "reviews.index", "reviews.seeAll"), kind, reviews: reviews.map((review, index) => reviewView(site, review, { most: index === 0 ? 420 : 240 })) } : null;
    }
    case "blog": {
      const [{ posts }, showAuthor] = await Promise.all([listPosts(db, { limit: count, ...(from ? { topic: from } : {}) }), settings.get<boolean>("blog.showAuthor")]);
      if (posts.length === 0) return null;
      const heading = shown(site.t("website.home.blog"), "blog.index", "blog.seeAll");
      return { ...heading, ...(from && heading.link ? { link: { ...heading.link, href: site.href("blog.topic", { topic: from }) } } : {}), kind, posts: posts.map((post) => postView(site, post, { showAuthor: showAuthor ?? true })) };
    }
    case "gallery": {
      const photos = await listFeaturedPhotos(db, count);
      return photos.length >= 3
        ? {
            ...shown(site.t("website.home.gallery"), "gallery.index", "website.home.allPhotos"),
            kind,
            photos: photos.map(({ id: photo, imageUrl, alt, caption, linkUrl }) => ({ id: photo, imageUrl, alt, caption, linkUrl: linkUrl && !site.isOff(linkUrl) ? linkUrl : null })),
          }
        : null;
    }
    case "people": {
      const people = await peopleData(context, from);
      return people.teams.length > 0 ? { ...shown(from || site.t("website.people.title")), kind, people } : null;
    }
    case "faq": {
      const faqs = from ? (await listFaqs(db)).filter((faq) => faq.topic === from) : await listFaqs(db, { featured: true });
      return faqs.length > 0 ? { ...shown(from || site.t("website.home.faq"), "website.faq", "website.home.allFaqs"), kind, faqs: shownFaqs(site, faqs.slice(0, count)) } : null;
    }
    case "form": {
      const form = await getForm(db, { id: from });
      if (!form) return null;
      const view = await formView(context, form, request);
      return { ...shown(form.title), kind, form: view, ...written(site, section), text: withoutLinks(section.text, site.isOff) || view.intro };
    }
    case "channels": {
      const tueely = getTueely(context);
      tueely.waitUntil(refreshYouTube(tueely));
      const words = wordsFor(site.t, CHANNEL_WORDS);
      const pages = from ? [] : await listChannelPages(db, { look: "posts" });
      if (!from) {
        const byId = new Map(pages.map((page) => [page.id, page]));
        const [{ posts }, live] = await Promise.all([listChannelPosts(db, null, { sort: "newest", limit: count, news: true }), currentLive(db, site, pages)]);
        const views = await postViews(db, site, posts, (post) => byId.get(post.pageId));
        if (views.length > 0 || live.length > 0) return { ...shown(site.t("channels.title"), "channels.index", "channels.back"), kind, page: null, shelf: [], posts: views, queue: [], all: null, live: live.slice(0, 1), words, ...written(site, section) };
      }
      // Without any news, as when everything is a book read aloud, it's the first page.
      const found = from ? await getChannelPage(db, { id: from }) : pages[0];
      if (!found || found.shown !== "all") return null;
      const [live, playlists] = await Promise.all([currentLive(db, site, [found]), found.parent ? [] : listPlaylists(db, { of: found.id })]);
      if (found.count === 0 && live.length === 0) return null;
      const page = pageView(site, found);
      const about = { ...own, title: section.title || page.title, kind, page, live, words, ...written(site, section), text: withoutLinks(section.text || page.text, site.isOff) };
      if (playlists.length > 0) {
        // In whole rows of four.
        const some = playlists.slice(0, Math.ceil(count / 4) * 4);
        return { ...about, link: { href: page.href, label: allLabel(site, found, playlists.length > some.length ? playlists.length : 0) }, shelf: await shelfViews(db, site, some), posts: [], queue: [], all: null };
      }
      // A class is heard from its beginning; anything else is here for what's new.
      const isSounds = found.count > 0 && found.sounds === found.count;
      const sounds = isSounds ? await listSounds(db, found, { limit: count }) : [];
      const posts = await postViews(db, site, sounds.length > 0 ? sounds : (await listChannelPosts(db, found, { sort: "newest", limit: count })).posts, () => found);
      const queue = sounds.length > 0 ? playable(posts) : [];
      // The first few are on the page, and the rest play after them.
      return { ...about, link: { href: page.href, label: page.size || site.t("channels.back") }, shelf: [], posts, queue, all: queue.length > 0 && found.sounds > queue.length ? tracksHref(site, found) : null };
    }
    case "live": {
      const page = from ? await getChannelPage(db, { id: from }) : null;
      if (from && page?.shown !== "all") return null;
      const week = await readWeek(db, site, { page });
      // Between two seasons there's nothing to come for.
      if (week.live.length === 0 && week.news.length === 0 && week.sessions.length === 0) return null;
      return { ...shown(site.t("channels.live.title"), "channels.live", "channels.live.all"), kind, week, most: count, words: wordsFor(site.t, WEEK_WORDS), ...written(site, section) };
    }
    case "quotes": {
      const chosen = from ? await getChannelPage(db, { id: from }) : null;
      if (from && (chosen?.shown !== "all" || chosen.look !== "quotes")) return null;
      const today = await sayingForToday(db, site, { page: chosen });
      const page = today && (chosen ?? (await getChannelPage(db, { id: today.post.pageId })));
      if (!page) return null;
      const saying = sayingView(site, page, { ...today.post, text: withoutLinks(today.post.text, site.isOff) });
      return {
        ...shown(page.title, "channels.quotes", "channels.quotes.back"),
        kind,
        saying,
        date: today.date,
        share: shareView(site, siteOrigin(site, request.url), { path: saying.href, title: saying.name }),
        picture: await visitorPicture(context, request, sayingPicture(site, page, saying)),
      };
    }
    case "giving": {
      const plan = await getPlan(db);
      const all = givingView(site, plan);
      const page = { href: site.href("giving.index"), label: site.t("giving.title") };
      if (from) {
        const goals = all.goals.filter((goal) => goal.id === from);
        const { links, ...words } = written(site, section);
        return goals.length > 0 ? { ...own, kind, giving: { ...all, goals }, ...words, links: links.length > 0 ? links : [page] } : null;
      }
      if (all.pay.length === 0 && all.ways.length === 0) return null;
      const rest = restOfGiving(site, plan, all);
      return { ...own, title: section.title || page.label, link: rest && { href: `${page.href}${rest.at}`, label: site.t(rest.label) }, kind, giving: { ...all, goals: [] }, ...written(site, section), text: withoutLinks(section.text || plan.intro, site.isOff) };
    }
    case "sharing": {
      const up = await listFlyers(db, site);
      const flyers = (from ? up.filter((flyer) => flyer.id === from) : up.slice(0, count)).map((flyer) => flyerView(site, siteOrigin(site, request.url), flyer));
      if (flyers.length === 0) return null;
      // One by itself is about that one. Several are about passing things on.
      return { ...(from ? { ...own, title: section.title || flyers[0]!.title } : shown(site.t("website.home.sharing"), "sharing.index", "sharing.seeAll")), kind, flyers, ...written(site, section) };
    }
    case "newsletter": {
      const form = newsletterForm(site);
      return form ? { ...shown(form.words.heading), kind, text: withoutLinks(section.text, site.isOff) || form.words.intro, form } : null;
    }
    case "loyalty": {
      if (!site.hasRoute("loyalty.join")) return null;
      const plan = await loyaltyPlan(db, site);
      // Nothing to promise until the owner has said what the reward is.
      if (!plan.isChosen) return null;
      const words = planWords(site, plan);
      const heading = shown(site.t("website.home.loyalty"));
      return {
        ...heading,
        kind,
        rewards: { site: site.site.name, stamps: plan.stamps, stamped: 3, label: site.t("loyalty.progress", { count: 3, total: plan.stamps }), text: words.intro, rule: words.rule, next: words.next, reward: plan.reward, action: { href: site.href("loyalty.join"), label: words.getCard } },
      };
    }
    case "visit": {
      const { hours, contact } = await getSiteData(context, request);
      return hours || contact ? { ...shown(site.t("website.home.visit")), kind, visit: { hours, contact, actions: (await siteButtons(context)).slice(1, 2) } } : null;
    }
    case "story": {
      const { story } = extras;
      if (!story?.title) return null;
      return { ...own, kind, story: { ...story, text: withoutLinks(story.text, site.isOff), link: story.link && !site.isOff(story.link.href) ? story.link : null } };
    }
    case "today": {
      const facts = await todayFacts(context, await getSiteData(context, request));
      return facts.length > 1 ? { ...own, kind, facts } : null;
    }
  }
}

/** What the page about giving has besides what a section shows of it. The amounts leave the other ways to it; without any, the ways are there already. */
function restOfGiving(site: ResolvedSite, plan: GivingPlan, { amounts, pay, ways }: GivingView): { readonly at: string; readonly label: string } | null {
  if (amounts.length > 0 && pay.length > 0 && ways.length > 0) return { at: "#ways", label: "giving.waysTitle" };
  if (plan.body) return { at: "#body", label: "giving.bodyTitle" };
  return helpLinks(site, plan).length > 0 ? { at: "#helps", label: "giving.helpsTitle" } : null;
}

/** What someone on their way wants to know. */
async function todayFacts(context: Context, data: SiteData): Promise<TodayFact[]> {
  const tueely = getTueely(context);
  const { site } = tueely;
  const facts: TodayFact[] = [];
  if (data.hours) {
    const { label, detail, note } = data.hours.status;
    facts.push({ kind: "open", text: label, detail: detail ?? note ?? null, href: site.hasRoute("website.visit") ? site.href("website.visit") : null });
  }
  // Only where ordering is what people come for: a school with a few books on sale has more to say.
  if (site.hasRoute("ordering.checkout") && site.hasRoute("catalog.index") && (await siteButtons(context)).slice(0, 2).some((button) => button.href === site.href("catalog.index"))) {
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
