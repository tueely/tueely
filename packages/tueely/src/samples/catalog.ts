/**
 * A sample business's catalogue as rows, from a plain list of what it sells:
 * the restaurant's menu, the school's books. And that list again as what
 * people can order, for the sample orders.
 */
import type { SampleClock } from "./clock.js";
import { numbered, type SampleRow, type SampleTable } from "./sql.js";

/** A group of choices: what it's called, how many to pick, and what each adds. */
export interface SampleChoice {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly options: readonly (readonly [name: string, addsMinor: number])[];
}

export interface SampleItem {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly price: number;
  readonly photo?: string;
  readonly tags?: readonly string[];
  readonly choices?: readonly SampleChoice[];
  readonly featured?: boolean;
  readonly soldOut?: boolean;
  /** Counted things: how many there are, and when to warn. */
  readonly stock?: readonly [count: number, warnAt: number];
  /** How it got to today's number, oldest first. */
  readonly counted?: readonly SampleCount[];
  readonly unit?: string;
  readonly was?: number;
  /** Other shops that sell it, and where. */
  readonly soldBy?: readonly (readonly [shop: string, url: string])[];
  readonly cost: number;
  /** How often it's ordered, for the sample orders. */
  readonly popular: number;
}

/** Days ago and the time (or minutes, when it's today), the change, why, and who. */
export type SampleCount = readonly [when: readonly [days: number, time: string] | number, change: number, reason: "received" | "sale" | "count" | "damaged", actor: string, note?: string];

export interface SampleSection {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly from?: string;
  readonly until?: string;
  readonly items: readonly SampleItem[];
}

export function catalogTables(clock: SampleClock, sections: readonly SampleSection[]): SampleTable[] {
  const items: SampleRow[] = [];
  const groups: SampleRow[] = [];
  const options: SampleRow[] = [];
  const all = sections.flatMap((section) => section.items);
  const counted = all.filter((item) => item.stock);
  for (const section of sections) {
    for (const [index, item] of section.items.entries()) {
      items.push({
        id: item.id,
        category_id: section.id,
        name: item.name,
        description: item.about,
        price_minor: item.price,
        image_url: item.photo ? `/photos/${item.photo}.webp` : null,
        position: index + 1,
        is_featured: item.featured ?? false,
        is_sold_out: item.soldOut ?? false,
        tags: item.tags ? JSON.stringify(item.tags) : null,
        slug: item.id,
        unit_label: item.unit ?? null,
        was_price_minor: item.was ?? null,
        cost_minor: item.cost,
        barcode: item.stock ? shopBarcode(counted.indexOf(item) + 1) : null,
        stock_count: item.stock?.[0] ?? null,
        low_stock_at: item.stock?.[1] ?? null,
        max_per_order: item.stock ? 6 : null,
        sellers: item.soldBy ? item.soldBy.map(([name, url], at) => ({ id: `shop${at + 1}`, name, url })) : null,
      });
      for (const [at, choice] of (item.choices ?? []).entries()) {
        const group = `${item.id}-${at + 1}`;
        groups.push({ id: group, item_id: item.id, name: choice.name, min_select: choice.min, max_select: choice.max, position: at + 1 });
        choice.options.forEach(([name, price], place) => {
          options.push({ id: `${group}-${place + 1}`, group_id: group, name, price_minor: price, is_default: choice.min === 1 && place === 0, position: place + 1 });
        });
      }
    }
  }
  const movements = all.flatMap((item) => {
    const changes = item.counted ?? [];
    return changes.map(([when, change, reason, actor, note], index) => ({
      item_id: item.id,
      change,
      // What was left after it: today's number, less everything that came later.
      stock_after: (item.stock?.[0] ?? 0) - changes.slice(index + 1).reduce((sum, [, later]) => sum + later, 0),
      reason,
      note: note ?? null,
      actor,
      created_at: typeof when === "number" ? clock.minutes(when) : clock.at(clock.day(when[0]), when[1]),
    }));
  });
  // Newest last, the way they'd have been written down.
  movements.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return [
    {
      table: "catalog_categories",
      rows: sections.map((section, index) => ({
        id: section.id,
        name: section.name,
        description: section.about,
        position: index + 1,
        slug: section.id,
        available_from: section.from ?? null,
        available_until: section.until ?? null,
      })),
    },
    { table: "catalog_items", rows: items },
    { table: "catalog_option_groups", rows: groups },
    { table: "catalog_options", rows: options },
    { table: "catalog_stock_movements", rows: numbered(movements) },
  ];
}

/** What someone can order. */
export const onSale = (sections: readonly SampleSection[]): SampleItem[] => sections.flatMap((section) => section.items).filter((item) => !item.soldOut);

/** A barcode for a label the shop prints itself: numbers that start with 2 are kept for that. The last digit checks the others. */
function shopBarcode(number: number): string {
  const digits = `2${String(number).padStart(11, "0")}`;
  const sum = [...digits].reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return `${digits}${(10 - (sum % 10)) % 10}`;
}
