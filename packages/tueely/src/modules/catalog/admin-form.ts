// Reading the catalog's admin forms on the server.
import { currencyDigits, parseAmount } from "../../core/index.js";
import { formChecked, formInteger, formMoney, formOptional, formText } from "../../server/index.js";
import type { OptionGroupInput } from "./admin.js";
import type { OptionGroup } from "./options.js";
import { TAG } from "./tags.js";

/** The editor's JSON, checked into groups the catalog can save. null when it can't be read. */
export function readOptionGroups(json: string, currency: string): OptionGroupInput[] | null {
  if (!json.trim()) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length > 20) return null;
  const digits = currencyDigits(currency);
  const groups: OptionGroupInput[] = [];
  for (const entry of raw as Array<Record<string, unknown>>) {
    if (!entry || typeof entry !== "object" || !Array.isArray(entry.options)) return null;
    const options = [];
    for (const option of entry.options as Array<Record<string, unknown>>) {
      const name = typeof option?.name === "string" ? option.name.trim() : "";
      if (!name) continue; // a blank row is one nobody filled in
      const price = typeof option.price === "string" && option.price.trim() ? parseAmount(option.price, digits) : 0;
      if (price === null) return null;
      options.push({
        id: typeof option.id === "string" && /^[\w-]{1,40}$/.test(option.id) ? option.id : null,
        name: name.slice(0, 80),
        priceMinor: price,
        isDefault: option.isDefault === true,
        isAvailable: option.isAvailable !== false,
      });
    }
    const name = typeof entry.name === "string" ? entry.name.trim().slice(0, 80) : "";
    if (!name && options.length === 0) continue;
    groups.push({
      id: typeof entry.id === "string" && /^[\w-]{1,40}$/.test(entry.id) ? entry.id : null,
      name,
      minSelect: Number.isInteger(entry.min) ? Number(entry.min) : 0,
      maxSelect: Number.isInteger(entry.max) ? Number(entry.max) : 1,
      options,
    });
  }
  return groups;
}

/** Groups as the editor starts with them. */
export function editorGroups(groups: readonly OptionGroup[], currency: string): Array<{
  id: string | null;
  name: string;
  min: number;
  max: number;
  options: Array<{ id: string | null; name: string; price: string; isDefault: boolean; isAvailable: boolean }>;
}> {
  const digits = currencyDigits(currency);
  const price = (minor: number) => (minor === 0 ? "" : digits === 0 ? String(minor) : (minor / 10 ** digits).toFixed(digits));
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    min: group.minSelect,
    max: group.maxSelect,
    options: group.options.map((option) => ({ id: option.id, name: option.name, price: price(option.priceMinor), isDefault: option.isDefault, isAvailable: option.isAvailable })),
  }));
}

/** Tags typed as "vegetarian, Spicy, chef special": lowercase, hyphenated, checked. null when one can't be a tag. */
export function readTags(text: string): string[] | null {
  const tags = text
    .split(",")
    .map((tag) => tag.trim().toLowerCase().replace(/\s+/g, "-"))
    .filter(Boolean);
  return tags.every((tag) => TAG.test(tag)) ? [...new Set(tags)].slice(0, 20) : null;
}

/** An amount field that may be left empty: null when empty, undefined when it isn't an amount. */
export function optionalMoney(form: FormData, name: string, currency: string): number | null | undefined {
  if (!formText(form, name, 30)) return null;
  return formMoney(form, name, currency) ?? undefined;
}

/** A whole-number field that may be left empty: null when empty, undefined when it isn't a whole number. */
export function optionalCount(form: FormData, name: string): number | null | undefined {
  if (!formText(form, name, 20)) return null;
  const value = formInteger(form, name);
  return value === null || value < 0 ? undefined : value;
}

export { formChecked, formOptional, formText };
