/**
 * What the owner decides about the home page: its first words and photo,
 * the story, and which sections show, in what order and under what heading.
 * Stored in the setting "website.home".
 *
 * A section shows only when there's something in it, and only while the
 * feature it's from is on. So the same page suits a site with everything
 * and one with nothing but opening hours.
 */

/** Every section the home page can have, in the order a new site has them. */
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
  /** Every section, in order. */
  readonly sections: readonly { readonly id: HomeSection; readonly on: boolean; readonly title: string }[];
}

/** Reads the stored home page, filling in what's missing and dropping what makes no sense. */
export function readHome(value: unknown): HomeSettings {
  const stored = isRecord(value) ? value : {};
  const hero = isRecord(stored.hero) ? stored.hero : {};
  const story = isRecord(stored.story) ? stored.story : {};
  const link = isRecord(story.link) ? story.link : {};

  const seen = new Set<HomeSection>();
  const sections: { id: HomeSection; on: boolean; title: string }[] = [];
  for (const entry of Array.isArray(stored.sections) ? stored.sections : []) {
    if (!isRecord(entry) || !isSection(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    sections.push({ id: entry.id, on: entry.on !== false, title: text(entry.title, 80) });
  }
  // A section this release added goes where a new site has it: after the one before it.
  for (const [index, id] of HOME_SECTIONS.entries()) {
    if (seen.has(id)) continue;
    const before = HOME_SECTIONS.slice(0, index).reverse().find((other) => sections.some((section) => section.id === other));
    sections.splice(before ? sections.findIndex((section) => section.id === before) + 1 : 0, 0, { id, on: true, title: "" });
    seen.add(id);
  }

  return {
    hero: {
      layout: HERO_LAYOUTS.includes(hero.layout as HeroLayout) ? (hero.layout as HeroLayout) : "photo",
      sign: text(hero.sign, 60),
      text: text(hero.text, 300),
      photo: address(hero.photo),
      photoAlt: text(hero.photoAlt, 200),
    },
    story: {
      title: text(story.title, 200),
      text: text(story.text, 2000),
      photos: (Array.isArray(story.photos) ? story.photos : [])
        .filter(isRecord)
        .map((photo) => ({ src: address(photo.src), alt: text(photo.alt, 200) }))
        .filter((photo) => photo.src)
        .slice(0, 2),
      link: text(link.label, 60) && address(link.href) ? { label: text(link.label, 60), href: address(link.href) } : null,
    },
    sections,
  };
}

function isSection(value: unknown): value is HomeSection {
  return HOME_SECTIONS.includes(value as HomeSection);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

/** A path on the site or a full address, or nothing. */
export function address(value: unknown): string {
  const trimmed = text(value, 500);
  return /^(\/(?!\/)|https:\/\/)[^\s"'<>\\]*$/.test(trimmed) ? trimmed : "";
}
