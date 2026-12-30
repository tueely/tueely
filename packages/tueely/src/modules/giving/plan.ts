/**
 * What the owner writes for the page that asks for support: the amounts to
 * choose from, the ways to give, what it's for, and how else to help. All
 * of it is words and links. Money goes straight to the business through its
 * own payment page, bank or hands, so the site never holds any.
 */
import { currencyDigits, isRecord, readAddress, readRows, readText } from "../../core/index.js";

/**
 *   link      a payment page: PayPal, a Stripe payment link, a fundraising site;
 *   transfer  a bank transfer or e-transfer;
 *   cheque    a cheque in the post;
 *   cash      cash, by hand;
 *   other     anything else, such as things people can bring.
 */
export const WAY_KINDS = ["link", "transfer", "cheque", "cash", "other"] as const;
export type WayKind = (typeof WAY_KINDS)[number];

/** Something to copy: "Send it to", "giving@example.com". */
export interface WayDetail {
  readonly label: string;
  readonly value: string;
}

export interface GivingWay {
  readonly id: string;
  readonly on: boolean;
  readonly kind: WayKind;
  /** "PayPal" */
  readonly title: string;
  /** Markdown: how to do it. */
  readonly text: string;
  /** The payment page. `{amount}` in it is filled in, for one that takes the amount in its address. */
  readonly url: string;
  /** The button's words, in place of "Give $25 with PayPal". */
  readonly button: string;
  readonly details: readonly WayDetail[];
}

export interface GivingAmount {
  readonly id: string;
  /** In the currency's smallest unit. */
  readonly minor: number;
  /** What it does: "Dinner for two people". */
  readonly text: string;
}

export interface GivingGoal {
  readonly id: string;
  readonly on: boolean;
  readonly title: string;
  readonly text: string;
  readonly photo: string;
  readonly photoAlt: string;
  readonly targetMinor: number;
  readonly raisedMinor: number;
  /** The last day, or empty. */
  readonly endsOn: string;
}

/** A way to help that isn't money: "Give a Saturday". */
export interface GivingHelp {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly href: string;
}

export interface GivingPlan {
  readonly intro: string;
  /** Markdown. */
  readonly body: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string;
  readonly amounts: readonly GivingAmount[];
  readonly ways: readonly GivingWay[];
  readonly goals: readonly GivingGoal[];
  readonly helps: readonly GivingHelp[];
  /** Markdown. */
  readonly note: string;
}

export const EMPTY_PLAN: GivingPlan = { intro: "", body: "", imageUrl: null, imageAlt: "", amounts: [], ways: [], goals: [], helps: [], note: "" };

const MOST = { amounts: 6, ways: 10, goals: 12, helps: 9, details: 6 } as const;
export const MOST_AMOUNTS = MOST.amounts;

const money = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 1e12) : 0);

export const readAmounts = (value: unknown): GivingAmount[] =>
  readRows(value, MOST.amounts, (row, id) => {
    const minor = money(row.minor);
    return minor > 0 ? { id, minor, text: readText(row.text, 160) } : null;
  });

export const readWays = (value: unknown): GivingWay[] =>
  readRows(value, MOST.ways, (row, id) => {
    const kind = WAY_KINDS.includes(row.kind as WayKind) ? (row.kind as WayKind) : "other";
    const title = readText(row.title, 80);
    if (!title) return null;
    const details = (Array.isArray(row.details) ? row.details : [])
      .filter(isRecord)
      .map((detail) => ({ label: readText(detail.label, 60), value: readText(detail.value, 300) }))
      .filter((detail) => detail.value)
      .slice(0, MOST.details);
    return { id, on: row.on !== false, kind, title, text: readText(row.text, 2000), url: kind === "link" ? readAddress(row.url) : "", button: readText(row.button, 60), details };
  });

export const readGoals = (value: unknown): GivingGoal[] =>
  readRows(value, MOST.goals, (row, id) => {
    const title = readText(row.title, 120);
    if (!title) return null;
    return { id, on: row.on !== false, title, text: readText(row.text, 600), photo: readAddress(row.photo), photoAlt: readText(row.photoAlt, 200), targetMinor: money(row.targetMinor), raisedMinor: money(row.raisedMinor), endsOn: /^\d{4}-\d{2}-\d{2}$/.test(readText(row.endsOn, 10)) ? readText(row.endsOn, 10) : "" };
  });

export const readHelps = (value: unknown): GivingHelp[] =>
  readRows(value, MOST.helps, (row, id) => {
    const title = readText(row.title, 120);
    return title ? { id, title, text: readText(row.text, 300), href: readAddress(row.href) } : null;
  });

/**
 * The address of a payment page with an amount in it, or null when that page
 * can't be told: then whoever gives types it there.
 *
 *   PayPal.Me     paypal.me/name/25CAD
 *   Stripe        buy.stripe.com/abc?prefilled_amount=2500, for a link where people choose what to pay
 *   anything else {amount} in the address becomes 25, and {cents} becomes 2500
 */
export function withAmount(address: string, minor: number, currency: string): string | null {
  const digits = currencyDigits(currency);
  const decimal = (minor / 10 ** digits).toFixed(minor % 10 ** digits === 0 ? 0 : digits);
  if (/\{(amount|cents)\}/.test(address)) return address.replaceAll("{amount}", decimal).replaceAll("{cents}", String(minor));
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if ((host === "paypal.me" && parts.length === 1) || (host === "paypal.com" && parts[0] === "paypalme" && parts.length === 2)) {
    url.pathname = `/${[...parts, `${decimal}${currency}`].join("/")}`;
    return url.href;
  }
  if (host === "buy.stripe.com" || host === "donate.stripe.com") {
    url.searchParams.set("prefilled_amount", String(minor));
    return url.href;
  }
  return null;
}

/** The same without an amount, for someone who'd rather choose it there. */
export const withoutAmount = (address: string): string => address.replace(/\{(amount|cents)\}/g, "");
