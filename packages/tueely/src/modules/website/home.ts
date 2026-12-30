/**
 * What the owner decides about the home page: its first words and photo,
 * the story, and which sections show, in what order and under what heading.
 * Stored in the setting "website.home".
 *
 * A section shows only when there's something in it, and only while the
 * feature it's from is on. So the same page suits a site with everything
 * and one with nothing but opening hours. The owner can add their own
 * between them: see section.ts.
 */
import { isRecord, readAddress, readText } from "../../core/index.js";
import { emptySection, HOME_ONLY_SECTIONS, MOST_SECTIONS, readSection, type PageSection } from "./section.js";

/** The sections every home page has, in the order a new site has them. */
export const HOME_SECTIONS = ["today", "featured", "services", "story", "events", "reviews", "gallery", "blog", "loyalty", "faq", "visit"] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/**
 *   photo  the sign across the page, with a wide photo and the words under it;
 *   split  the sign and the words on one side, a tall photo on the other;
 *   sign   the sign and the words, with no photo.
 */
export const HERO_LAYOUTS = ["photo", "split", "sign"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

export interface HomeHero {
  readonly layout: HeroLayout;
  /** What's painted on the sign. Empty for the business's name. */
  readonly sign: string;
  /** A sentence or two on what the business is. Empty for its description. */
  readonly text: string;
  readonly photo: string;
  readonly photoAlt: string;
}

export interface HomeStory {
  /** Said big. */
  readonly title: string;
  /** Markdown. */
  readonly text: string;
  /** Up to two. */
  readonly photos: readonly { readonly src: string; readonly alt: string }[];
  readonly link: { readonly label: string; readonly href: string } | null;
}

export interface HomeSettings {
  readonly hero: HomeHero;
  readonly story: HomeStory;
  /** Every section, in order: the ready-made ones, each once, and the owner's own. */
  readonly sections: readonly PageSection[];
}

/** Reads the stored home page, filling in what's missing and dropping what makes no sense. */
export function readHome(value: unknown): HomeSettings {
  const stored = isRecord(value) ? value : {};
  const hero = isRecord(stored.hero) ? stored.hero : {};
  const story = isRecord(stored.story) ? stored.story : {};
  const link = isRecord(story.link) ? story.link : {};

  const seen = new Set<string>();
  const sections: PageSection[] = [];
  for (const entry of Array.isArray(stored.sections) ? stored.sections : []) {
    // A ready-made one goes by its kind.
    const section = readSection(isRecord(entry) && isReadyMade(entry.id) ? { ...entry, kind: entry.id } : entry);
    if (!section || seen.has(section.id) || (HOME_ONLY.has(section.kind) && !isReadyMade(section.id))) continue;
    seen.add(section.id);
    sections.push(section);
  }
  // A section this release added goes where a new site has it: after the one before it.
  for (const [index, id] of HOME_SECTIONS.entries()) {
    if (seen.has(id)) continue;
    const before = HOME_SECTIONS.slice(0, index).reverse().find((other) => sections.some((section) => section.id === other));
    sections.splice(before ? sections.findIndex((section) => section.id === before) + 1 : 0, 0, emptySection(id, id));
    seen.add(id);
  }

  return {
    hero: {
      layout: HERO_LAYOUTS.includes(hero.layout as HeroLayout) ? (hero.layout as HeroLayout) : "photo",
      sign: readText(hero.sign, 60),
      text: readText(hero.text, 300),
      photo: readAddress(hero.photo),
      photoAlt: readText(hero.photoAlt, 200),
    },
    story: {
      title: readText(story.title, 200),
      text: readText(story.text, 2000),
      photos: (Array.isArray(story.photos) ? story.photos : [])
        .filter(isRecord)
        .map((photo) => ({ src: readAddress(photo.src), alt: readText(photo.alt, 200) }))
        .filter((photo) => photo.src)
        .slice(0, 2),
      link: readText(link.label, 60) && readAddress(link.href) ? { label: readText(link.label, 60), href: readAddress(link.href) } : null,
    },
    sections: sections.slice(0, MOST_SECTIONS + HOME_SECTIONS.length),
  };
}

const HOME_ONLY: ReadonlySet<string> = new Set(HOME_ONLY_SECTIONS);
export const isReadyMade = (id: unknown): id is HomeSection => HOME_SECTIONS.includes(id as HomeSection);
