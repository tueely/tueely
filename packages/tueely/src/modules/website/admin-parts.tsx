// The tabs over the website's admin pages.
import type { ResolvedSite } from "../../core/index.js";
import { FilterTabs } from "../../admin/index.js";

const TABS = [
  ["website.adminHome", "website.admin.home"],
  ["website.adminPages", "website.admin.pages"],
  ["website.adminMenu", "website.admin.menu"],
  ["website.adminPeople", "website.admin.people"],
  ["website.adminFaqs", "website.admin.faqs"],
] as const;

export interface WebsiteTabsData {
  readonly label: string;
  readonly tabs: ReadonlyArray<{ readonly href: string; readonly label: string; readonly active: boolean }>;
}

/** For a page's loader: the tabs, with its own marked. */
export function websiteTabs(site: ResolvedSite, active: (typeof TABS)[number][0]): WebsiteTabsData {
  return { label: site.t("website.admin.title"), tabs: TABS.map(([route, label]) => ({ href: site.href(route), label: site.t(label), active: route === active })) };
}

export function WebsiteTabs({ tabs }: { readonly tabs: WebsiteTabsData }) {
  return <FilterTabs {...tabs} />;
}
