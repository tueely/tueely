// What the section editor offers to choose from: the kinds of section this
// site can have, and the forms, topics and teams a section can be about.
import type { RouterContextProvider } from "react-router";
import { getTueely } from "../../server/index.js";
import { listTopics } from "../blog/server.js";
import { listForms } from "../forms/server.js";
import { listPages, listPlaylists, listTimes } from "../channels/server.js";
import { getPlan } from "../giving/server.js";
import { listServiceGroups } from "../services/server.js";
import { listAllFlyers } from "../sharing/server.js";
import { wordsUnder } from "../../admin/index.js";
import { WEBSITE_VOCABULARY } from "./index.js";
import { allLinks } from "./links.js";
import { SECTION_SOURCES, SHOWN_SECTIONS, WRITTEN_SECTIONS, type SectionKind } from "./section.js";
import { listFaqs, listPeople } from "./server.js";

export interface SectionChoice {
  readonly value: string;
  readonly label: string;
}

/** Everything <SectionsEditor> needs besides the sections. */
export async function sectionSources(context: Readonly<RouterContextProvider>) {
  const { site, db } = getTueely(context);
  const has = (kind: SectionKind) => !SECTION_SOURCES[kind] || site.has(SECTION_SOURCES[kind]!);
  const [links, people, faqs, forms, groups, topics, flyers, giving, channels, playlists, times, quotes] = await Promise.all([
    allLinks(context),
    listPeople(db, { includeHidden: true }),
    listFaqs(db, { includeHidden: true }),
    has("form") ? listForms(db) : [],
    has("services") ? listServiceGroups(db) : [],
    has("blog") ? listTopics(db) : [],
    has("sharing") ? listAllFlyers(db) : [],
    has("giving") ? getPlan(db) : null,
    has("channels") ? listPages(db, { look: "posts" }) : [],
    has("channels") ? listPlaylists(db) : [],
    has("live") ? listTimes(db) : null,
    has("quotes") ? listPages(db, { look: "quotes" }) : [],
  ]);
  const named = (names: readonly string[]): SectionChoice[] => [...new Set(names)].filter(Boolean).map((name) => ({ value: name, label: name }));
  const timed = channels.filter((page) => times?.has(page.id));
  const [teams, about] = [named(people.map((person) => person.team)), named(faqs.map((faq) => faq.topic))];
  const choices: Partial<Record<SectionKind, readonly SectionChoice[]>> = {
    services: groups.map((group) => ({ value: group.id, label: group.name })),
    timetable: groups.map((group) => ({ value: group.id, label: group.name })),
    blog: topics.map((topic) => ({ value: topic.slug, label: topic.name })),
    people: teams,
    faq: about,
    form: forms.map((form) => ({ value: form.id, label: form.title })),
    channels: channels.flatMap((page) => [page, ...playlists.filter((list) => list.parent?.id === page.id)]).map((page) => ({ value: page.id, label: page.parent ? `${page.parent.title}: ${page.title}` : page.title })),
    // Only a choice when there's more than one that has times.
    live: timed.length > 1 ? timed.map((page) => ({ value: page.id, label: page.title })) : [],
    quotes: quotes.length > 1 ? quotes.map((page) => ({ value: page.id, label: page.title })) : [],
    giving: (giving?.goals ?? []).map((goal) => ({ value: goal.id, label: goal.title })),
    sharing: flyers.map((flyer) => ({ value: flyer.id, label: flyer.title })),
  };
  return {
    written: WRITTEN_SECTIONS.filter(has),
    shown: SHOWN_SECTIONS.filter(has),
    choices,
    /** The headings the kinds have when the owner writes none. */
    headings: {
      featured: site.t("website.home.featured"),
      services: site.t("website.home.services"),
      timetable: has("timetable") ? site.t("services.week.title") : "",
      events: site.t("website.home.events"),
      reviews: site.t("website.home.reviews"),
      gallery: site.t("website.home.gallery"),
      blog: site.t("website.home.blog"),
      loyalty: site.t("website.home.loyalty"),
      faq: site.t("website.home.faq"),
      visit: site.t("website.home.visit"),
      channels: has("channels") ? site.t("channels.title") : "",
      live: has("live") ? site.t("channels.live.title") : "",
      quotes: quotes.length === 1 ? quotes[0]!.title : has("quotes") ? site.t("channels.quotes.title") : "",
      giving: has("giving") ? site.t("giving.title") : "",
      sharing: site.t("website.home.sharing"),
      people: site.t("website.people.title"),
      newsletter: has("newsletter") ? site.t("newsletter.heading") : "",
    } as Partial<Record<SectionKind, string>>,
    /** Where a button can go, to choose from while typing. */
    links: links.map((link) => ({ value: link.href, label: link.label })),
    preview: site.href("website.preview"),
    /** What's changed over the page: where it's saved, and the teams and topics there are. */
    people: site.href("website.adminPeople"),
    faqs: site.href("website.adminFaqs"),
    teams: teams.map((team) => team.value),
    topics: about.map((topic) => topic.value),
    words: wordsUnder(site.t, WEBSITE_VOCABULARY, "website.sections.", "website.section.", "website.contents.", "website.person.", "website.faq."),
  };
}

export type SectionSources = Awaited<ReturnType<typeof sectionSources>>;
