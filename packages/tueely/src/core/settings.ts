/**
 * What a setting accepts. The admin's settings screen asks for a setting in
 * the way its input says, and every value an owner saves is checked here
 * first, so a typo can't take a site down. A stored value that no longer
 * passes (a module tightened a limit) reads as the default instead.
 */
import { currencyDigits } from "./money.js";
import type { SettingDefinition } from "./module.js";

export type SettingInput =
  /** On or off. */
  | { readonly kind: "switch" }
  /** A whole number. `unit` is a wording key shown after the box, such as "core.unit.minutes". */
  | { readonly kind: "number"; readonly min?: number; readonly max?: number; readonly unit?: string }
  /** An amount of money, stored in minor units (cents). The owner types "4.50". */
  | { readonly kind: "money"; readonly min?: number; readonly max?: number }
  /** A percentage, stored in hundredths of a percent: 13% is 1300. The owner types "13". */
  | { readonly kind: "percent"; readonly min?: number; readonly max?: number }
  /** Text. Multiline shows a larger box. */
  | { readonly kind: "text"; readonly maxLength?: number; readonly multiline?: boolean }
  /** One of a few values. Each label is a wording key. */
  | { readonly kind: "choice"; readonly choices: readonly { readonly value: string; readonly label: string }[] }
  /** A short list of whole numbers, such as tip percentages. The owner types "10, 15, 20". */
  | { readonly kind: "numbers"; readonly min?: number; readonly max?: number; readonly maxItems?: number };

/** Why a value was refused: a wording key and what fills it in. */
export interface SettingProblem {
  readonly key: string;
  readonly values?: Readonly<Record<string, string | number>>;
}

export type SettingCheck = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly problem: SettingProblem };

/** How the setting is asked for: its own input, else one that fits its default. null when it can't be edited on screen. */
export function settingInput(definition: SettingDefinition): SettingInput | null {
  if (definition.input) return definition.input;
  const value = definition.default;
  if (typeof value === "boolean") return { kind: "switch" };
  if (typeof value === "number" && Number.isInteger(value)) return { kind: "number" };
  if (typeof value === "string") return { kind: "text" };
  // An empty list could be a list of anything, so it needs an input to be edited on screen.
  if (Array.isArray(value) && value.length > 0 && value.every((item) => Number.isInteger(item))) return { kind: "numbers" };
  return null;
}

/**
 * Whether a value is one the setting accepts. Values of a setting with no
 * input only need the same type as the default. The currency only changes
 * how a money limit is written in the explanation.
 */
export function checkSetting(definition: SettingDefinition, value: unknown, currency = "CAD"): SettingCheck {
  const input = settingInput(definition);
  if (!input) return sameShape(definition.default, value) ? { ok: true, value } : refuse("core.setting.invalid");
  switch (input.kind) {
    case "switch":
      return typeof value === "boolean" ? { ok: true, value } : refuse("core.setting.invalid");
    case "number":
    case "money":
    case "percent":
      if (typeof value !== "number" || !Number.isInteger(value)) return refuse("core.setting.number");
      return inRange(value, input.min, input.max, input.kind === "money" ? currencyDigits(currency) : input.kind === "percent" ? -1 : null);
    case "text":
      if (typeof value !== "string") return refuse("core.setting.invalid");
      if (input.maxLength !== undefined && value.length > input.maxLength) return refuse("core.setting.tooLong", { max: input.maxLength });
      return { ok: true, value };
    case "choice":
      return input.choices.some((choice) => choice.value === value) ? { ok: true, value } : refuse("core.setting.invalid");
    case "numbers": {
      if (!Array.isArray(value) || !value.every((item) => typeof item === "number" && Number.isInteger(item))) {
        return refuse("core.setting.numbers");
      }
      if (input.maxItems !== undefined && value.length > input.maxItems) return refuse("core.setting.tooMany", { max: input.maxItems });
      for (const item of value as number[]) {
        const check = inRange(item, input.min, input.max, null);
        if (!check.ok) return check;
      }
      return { ok: true, value };
    }
  }
}

/**
 * Reads what the owner typed into the settings form. `text` is the field's
 * value, or null when the field wasn't sent (a switch left off). The result
 * still goes through checkSetting.
 */
export function readSettingText(input: SettingInput, text: string | null, currency: string): SettingCheck {
  const raw = (text ?? "").trim();
  switch (input.kind) {
    case "switch":
      return { ok: true, value: text !== null && text !== "" && text !== "false" };
    case "number":
      return /^-?\d+$/.test(raw) ? { ok: true, value: Number(raw) } : refuse("core.setting.number");
    case "money": {
      const minor = parseAmount(raw, currencyDigits(currency));
      return minor === null ? refuse("core.setting.money") : { ok: true, value: minor };
    }
    case "percent": {
      const hundredths = parseAmount(raw.replace(/%$/, "").trim(), 2);
      return hundredths === null ? refuse("core.setting.number") : { ok: true, value: hundredths };
    }
    case "text":
      // Keep the owner's line breaks, but not the spaces around the whole text.
      return { ok: true, value: (text ?? "").replace(/\r\n/g, "\n").trim() };
    case "choice":
      return { ok: true, value: raw };
    case "numbers": {
      if (raw === "") return { ok: true, value: [] };
      const parts = raw.split(/[\s,]+/).filter(Boolean);
      if (!parts.every((part) => /^-?\d+$/.test(part))) return refuse("core.setting.numbers");
      return { ok: true, value: parts.map(Number) };
    }
  }
}

/** The stored value written for the form: 450 cents gives "4.50", 1300 hundredths of a percent gives "13". */
export function settingText(input: SettingInput, value: unknown, currency: string): string {
  switch (input.kind) {
    case "money":
      return typeof value === "number" ? amountText(value, currencyDigits(currency)) : "";
    case "percent":
      return typeof value === "number" ? amountText(value, 2).replace(/\.?0+$/, "") : "";
    case "numbers":
      return Array.isArray(value) ? value.join(", ") : "";
    case "switch":
      return value === true ? "true" : "";
    default:
      return value === undefined || value === null ? "" : String(value);
  }
}

/**
 * An amount typed by a person, as a whole number of its smallest unit:
 * parseAmount("4.5", 2) gives 450. Accepts a leading currency sign and
 * thousands separators. null when it isn't an amount or has too many
 * decimal places.
 */
export function parseAmount(text: string, digits: number): number | null {
  const cleaned = text.replace(/^[^\d.-]+/, "").replace(/,(?=\d{3}(?:\D|$))/g, "").trim();
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(cleaned);
  if (!match || (match[2] === "" && !match[3])) return null;
  const decimals = match[3] ?? "";
  if (decimals.length > digits) return null;
  const minor = Number(match[2] || "0") * 10 ** digits + Number(decimals.padEnd(digits, "0") || "0");
  if (!Number.isSafeInteger(minor)) return null;
  return match[1] === "-" ? -minor : minor;
}

function amountText(minor: number, digits: number): string {
  if (digits === 0) return String(minor);
  const sign = minor < 0 ? "-" : "";
  const text = String(Math.abs(minor)).padStart(digits + 1, "0");
  return `${sign}${text.slice(0, -digits)}.${text.slice(-digits)}`;
}

/** `digits`: the currency's decimal places for money, -1 for a percentage, null for a plain number. */
function inRange(value: number, min: number | undefined, max: number | undefined, digits: number | null): SettingCheck {
  const show = (limit: number) => (digits === null ? String(limit) : digits < 0 ? `${limit / 100}%` : amountText(limit, digits));
  if (min !== undefined && value < min) return refuse("core.setting.tooLow", { min: show(min) });
  if (max !== undefined && value > max) return refuse("core.setting.tooHigh", { max: show(max) });
  return { ok: true, value };
}

function sameShape(expected: unknown, value: unknown): boolean {
  if (expected === null || value === null) return expected === value || expected === null;
  if (Array.isArray(expected)) return Array.isArray(value);
  return typeof expected === typeof value;
}

function refuse(key: string, values?: Readonly<Record<string, string | number>>): SettingCheck {
  return { ok: false, problem: values ? { key, values } : { key } };
}
