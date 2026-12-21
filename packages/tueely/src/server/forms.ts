// Reading forms in actions. Everything a person types is trimmed and cut to
// a length, so one long paste can't fill the database.
import { currencyDigits, parseAmount } from "../core/index.js";

/** The field's text, trimmed and at most `max` characters. Empty when missing. */
export function formText(form: FormData, name: string, max = 200): string {
  const value = form.get(name);
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim().slice(0, max) : "";
}

/** The same, or null when empty. */
export function formOptional(form: FormData, name: string, max = 200): string | null {
  return formText(form, name, max) || null;
}

/** A whole number, or null when empty or not a whole number. */
export function formInteger(form: FormData, name: string): number | null {
  const text = formText(form, name, 20);
  return /^-?\d+$/.test(text) ? Number(text) : null;
}

/** An amount of money in minor units ("4.50" gives 450), or null when empty or not an amount. */
export function formMoney(form: FormData, name: string, currency: string): number | null {
  return parseAmount(formText(form, name, 30), currencyDigits(currency));
}

/** Whether a checkbox was ticked. */
export function formChecked(form: FormData, name: string): boolean {
  const value = form.get(name);
  return value !== null && value !== "" && value !== "false" && value !== "0";
}

/** Whether a form's hidden "website" field was filled in: only bots do that. */
export function isBot(form: FormData): boolean {
  return formText(form, "website") !== "";
}
