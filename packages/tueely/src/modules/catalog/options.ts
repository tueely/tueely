// Choices on an item: "Size" with Small and Large, "Extras" with up to three.
import type { Database } from "../../server/index.js";

export interface Option {
  readonly id: string;
  readonly name: string;
  /** Added to the item's price. */
  readonly priceMinor: number;
  readonly isDefault: boolean;
  readonly isAvailable: boolean;
}

export interface OptionGroup {
  readonly id: string;
  readonly name: string;
  /** How many must be picked: 1 for "pick one". 0 when it's optional. */
  readonly minSelect: number;
  /** How many may be picked. */
  readonly maxSelect: number;
  readonly options: readonly Option[];
}

/** Each item's choices, in order. Only the items asked for, or every item. */
export async function listOptionGroups(db: Database, itemIds?: readonly string[]): Promise<Map<string, OptionGroup[]>> {
  const { results } = await db
    .prepare(
      "SELECT g.item_id, g.id AS group_id, g.name AS group_name, g.min_select, g.max_select, " +
        "o.id AS option_id, o.name AS option_name, o.price_minor, o.is_default, o.is_available " +
        "FROM catalog_option_groups g LEFT JOIN catalog_options o ON o.group_id = g.id " +
        "ORDER BY g.item_id, g.position, g.name, o.position, o.name",
    )
    .all<{
      item_id: string;
      group_id: string;
      group_name: string;
      min_select: number;
      max_select: number;
      option_id: string | null;
      option_name: string | null;
      price_minor: number | null;
      is_default: number | null;
      is_available: number | null;
    }>();
  const wanted = itemIds ? new Set(itemIds) : null;
  const byItem = new Map<string, Array<{ id: string; name: string; minSelect: number; maxSelect: number; options: Option[] }>>();
  for (const row of results) {
    if (wanted && !wanted.has(row.item_id)) continue;
    const groups = byItem.get(row.item_id) ?? [];
    let group = groups[groups.length - 1];
    if (!group || group.id !== row.group_id) {
      group = { id: row.group_id, name: row.group_name, minSelect: row.min_select, maxSelect: Math.max(row.max_select, 1), options: [] };
      groups.push(group);
      byItem.set(row.item_id, groups);
    }
    if (row.option_id && row.option_name !== null) {
      group.options.push({
        id: row.option_id,
        name: row.option_name,
        priceMinor: row.price_minor ?? 0,
        isDefault: row.is_default === 1,
        isAvailable: row.is_available !== 0,
      });
    }
  }
  return byItem;
}

/** A choice as an order keeps it: copied, so the order stays right when the item changes. */
export interface ChosenOption {
  readonly group: string;
  readonly name: string;
  readonly priceMinor: number;
}

export type PricedChoice =
  | { readonly ok: true; readonly unitPriceMinor: number; readonly chosen: readonly ChosenOption[] }
  | { readonly ok: false; readonly problem: "unknownOption" | "optionUnavailable" | "tooFew" | "tooMany"; readonly group?: string };

/**
 * The price of one item with the choices picked, checked: every choice is
 * one of the item's and available, and each group has as many as it needs.
 * The browser's idea of the price is never trusted.
 */
export function priceChoices(basePriceMinor: number, groups: readonly OptionGroup[], optionIds: readonly string[]): PricedChoice {
  const picked = new Set(optionIds);
  const known = new Map(groups.flatMap((group) => group.options.map((option) => [option.id, { group, option }] as const)));
  for (const id of picked) {
    const found = known.get(id);
    if (!found) return { ok: false, problem: "unknownOption" };
    if (!found.option.isAvailable) return { ok: false, problem: "optionUnavailable", group: found.group.name };
  }
  let unitPriceMinor = basePriceMinor;
  const chosen: ChosenOption[] = [];
  for (const group of groups) {
    const inGroup = group.options.filter((option) => picked.has(option.id));
    // A group with nothing left to pick can't be required.
    const available = group.options.filter((option) => option.isAvailable).length;
    if (inGroup.length < Math.min(group.minSelect, available)) return { ok: false, problem: "tooFew", group: group.name };
    if (inGroup.length > group.maxSelect) return { ok: false, problem: "tooMany", group: group.name };
    for (const option of inGroup) {
      unitPriceMinor += option.priceMinor;
      chosen.push({ group: group.name, name: option.name, priceMinor: option.priceMinor });
    }
  }
  return { ok: true, unitPriceMinor, chosen };
}
