/**
 * The sections pages are made of. Some hold what the owner writes in them:
 * a text with a photo, tiles, steps. The others show a part of another
 * feature: what's coming up, a form, the people. The home page is a list of
 * them, and any page the owner writes can have a list too.
 *
 * One that has nothing to show, or whose feature is switched off, leaves
 * itself out.
 */
import { isRecord, parseJson, readAddress, readText } from "../../core/index.js";

/** What the owner writes in the section itself. */
export const WRITTEN_SECTIONS = ["text", "call", "cards", "steps", "photos", "video"] as const;
/** A part of the rest of the site. */
export const SHOWN_SECTIONS = ["featured", "services", "timetable", "events", "blog", "reviews", "gallery", "people", "faq", "form", "channels", "live", "quotes", "giving", "sharing", "newsletter", "loyalty", "visit"] as const;
/** Only the home page has these. */
export const HOME_ONLY_SECTIONS = ["today", "story"] as const;

export type SectionKind = (typeof WRITTEN_SECTIONS)[number] | (typeof SHOWN_SECTIONS)[number] | (typeof HOME_ONLY_SECTIONS)[number];
export const SECTION_KINDS: readonly SectionKind[] = [...WRITTEN_SECTIONS, ...SHOWN_SECTIONS, ...HOME_ONLY_SECTIONS];

/** The module a section shows something from. The rest are the website's own. */
export const SECTION_SOURCES: Partial<Record<SectionKind, string>> = {
  featured: "catalog",
  services: "services",
  timetable: "services",
  events: "events",
  blog: "blog",
  reviews: "reviews",
  gallery: "gallery",
  form: "forms",
  channels: "channels",
  live: "channels",
  quotes: "channels",
  giving: "giving",
  sharing: "sharing",
  newsletter: "newsletter",
  loyalty: "loyalty",
};

/** What's behind it: the page, a quiet shade, a wash of the brand colour, the brand colour, or the dark one. */
export const SECTION_TONES = ["plain", "muted", "soft", "brand", "ink"] as const;
export type SectionTone = (typeof SECTION_TONES)[number];

export interface SectionLink {
  readonly label: string;
  readonly href: string;
}

/** A tile, a step or a photo. */
export interface SectionItem {
  readonly photo: string;
  readonly photoAlt: string;
  readonly title: string;
  readonly text: string;
  readonly link: SectionLink | null;
}

export interface PageSection {
  /** Its own name on this page. The home page's ready-made ones go by their kind. */
  readonly id: string;
  readonly kind: SectionKind;
  readonly on: boolean;
  /** The heading. Empty for the usual one, or for none. */
  readonly title: string;
  /** Markdown. */
  readonly text: string;
  readonly tone: SectionTone;
  readonly photo: string;
  readonly photoAlt: string;
  /** Which side the photo is on, on a wide screen. */
  readonly side: "left" | "right";
  readonly links: readonly SectionLink[];
  readonly items: readonly SectionItem[];
  /** Which of several: the form's ID, the people's team, the questions' topic. Empty for all of them. */
  readonly from: string;
  /** How many to show, for one that shows the latest or the best of something. */
  readonly count: number;
  /** A video's address. */
  readonly video: string;
}

export const MOST_SECTIONS = 40;
export const MOST_ITEMS = 24;
/** How many characters all of a page's sections take together, at most, as they're stored. */
export const MOST_SECTION_TEXT = 200_000;

/** What each kind looks like until the owner says otherwise. */
const TONES: Partial<Record<SectionKind, SectionTone>> = { call: "brand", events: "ink", reviews: "muted", form: "muted", channels: "ink", quotes: "brand", giving: "soft", loyalty: "soft", visit: "ink", newsletter: "soft" };
/** How many, for the kinds that show a few of many. */
export const SECTION_COUNTS: Partial<Record<SectionKind, number>> = { featured: 5, services: 5, events: 3, blog: 3, reviews: 3, gallery: 6, faq: 6, channels: 6, live: 3, sharing: 3 };

/** A new section, empty. */
export function emptySection(kind: SectionKind, id: string): PageSection {
  return { id, kind, on: true, title: "", text: "", tone: TONES[kind] ?? "plain", photo: "", photoAlt: "", side: "right", links: [], items: [], from: "", count: SECTION_COUNTS[kind] ?? 0, video: "" };
}

/** Reads one stored section, filling in what's missing. Null when it isn't one. */
export function readSection(value: unknown): PageSection | null {
  if (!isRecord(value) || typeof value.id !== "string" || !/^[a-z0-9]{1,24}$/.test(value.id) || !SECTION_KINDS.includes(value.kind as SectionKind)) return null;
  const empty = emptySection(value.kind as SectionKind, value.id);
  const most = SECTION_COUNTS[empty.kind];
  return {
    ...empty,
    on: value.on !== false,
    title: readText(value.title, 120),
    text: readText(value.text, 10_000),
    tone: SECTION_TONES.includes(value.tone as SectionTone) ? (value.tone as SectionTone) : empty.tone,
    photo: readAddress(value.photo),
    photoAlt: readText(value.photoAlt, 200),
    side: value.side === "left" ? "left" : "right",
    links: (Array.isArray(value.links) ? value.links : []).map(readLink).filter((link) => link !== null).slice(0, 2),
    items: (Array.isArray(value.items) ? value.items : [])
      .filter(isRecord)
      .map((item) => ({ photo: readAddress(item.photo), photoAlt: readText(item.photoAlt, 200), title: readText(item.title, 160), text: readText(item.text, 2000), link: readLink(item.link) }))
      .filter((item) => item.photo || item.title || item.text)
      .slice(0, MOST_ITEMS),
    from: readText(value.from, 120),
    count: most ? Math.min(12, Math.max(1, Math.trunc(Number(value.count)) || most)) : 0,
    video: readAddress(value.video),
  };
}

/** Reads a page's stored sections, dropping what makes no sense and any that come twice. */
export function readSections(value: unknown): PageSection[] {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .map(readSection)
    .filter((section): section is PageSection => {
      if (!section || seen.has(section.id) || (HOME_ONLY_SECTIONS as readonly string[]).includes(section.kind)) return false;
      seen.add(section.id);
      return true;
    })
    .slice(0, MOST_SECTIONS);
}

/** The same, from the text of a form's hidden field. */
export function parseSections(json: string): unknown[] {
  const value = parseJson(json);
  return Array.isArray(value) ? value : [];
}

function readLink(value: unknown): SectionLink | null {
  if (!isRecord(value)) return null;
  const [label, href] = [readText(value.label, 60), readAddress(value.href)];
  return label && href ? { label, href } : null;
}
