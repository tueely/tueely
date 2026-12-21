// What the catalog's pages need when the site takes orders: the add
// buttons' words and each item's choices. null when ordering is off.
import type { RouterContextProvider } from "react-router";
import { wordsFor } from "../../admin/index.js";
import { getTueely } from "../../server/index.js";
import { orderingConfig } from "../ordering/server.js";
import { ORDERING_UI_WORDS } from "../ordering/ui.js";
import { listOptionGroups, type OptionGroup } from "./options.js";
import type { CatalogItem } from "./server.js";

export interface OrderingExtras {
  readonly words: Record<(typeof ORDERING_UI_WORDS)[number], string>;
  readonly paused: boolean;
  readonly checkoutHref: string;
  readonly orderHref: string;
  /** Each item's choices, by item id, for items that have any. */
  readonly groups: Readonly<Record<string, readonly OptionGroup[]>>;
}

export async function orderingExtras(context: Readonly<RouterContextProvider>, items: readonly CatalogItem[]): Promise<OrderingExtras | null> {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  if (!site.has("ordering") || !site.hasRoute("ordering.checkout")) return null;
  const withChoices = items.filter((item) => item.hasOptions && item.isOrderable).map((item) => item.id);
  const [config, groups] = await Promise.all([orderingConfig(tueely), withChoices.length > 0 ? listOptionGroups(db, withChoices) : Promise.resolve(new Map<string, OptionGroup[]>())]);
  return {
    words: wordsFor(site.t, ORDERING_UI_WORDS),
    paused: !config.accepting,
    checkoutHref: site.href("ordering.checkout"),
    orderHref: site.href("ordering.order", { token: "__token__" }),
    groups: Object.fromEntries(groups),
  };
}
