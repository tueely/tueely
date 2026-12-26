/**
 * Everything the home page shows, worked out on the server: the owner's
 * words, then its sections. See section-data.ts for those.
 */
import type { RouterContextProvider } from "react-router";
import { getSiteData, getTueely } from "../../server/index.js";
import type { HeroProps } from "./hero.js";
import { readHome } from "./home.js";
import { siteButtons } from "./links.js";
import { sectionViews, type SectionView } from "./section-data.js";

export interface HomeData {
  readonly hero: HeroProps;
  readonly sections: readonly SectionView[];
}

export async function homeData(context: Readonly<RouterContextProvider>, request: Request): Promise<HomeData> {
  const { site, settings } = getTueely(context);
  const home = readHome(await settings.get<unknown>("website.home"));
  const [data, actions, sections] = await Promise.all([getSiteData(context, request), siteButtons(context), sectionViews(context, request, home.sections, { story: home.story })]);
  return {
    hero: {
      layout: home.hero.layout,
      sign: home.hero.sign || site.site.name,
      text: home.hero.text || site.site.description || site.site.tagline || null,
      photo: home.hero.photo || null,
      photoAlt: home.hero.photoAlt,
      actions,
      // The strip under it says so already.
      status: sections.some((section) => section.kind === "today") ? null : (data.hours?.status ?? null),
    },
    sections,
  };
}
