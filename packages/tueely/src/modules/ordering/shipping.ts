/**
 * Orders that go by post or courier: where they can go, what that costs,
 * who carries them and how to follow them. What the owner decides is one
 * setting, "ordering.shipping", changed on the shipping page. Plain
 * functions, so the pages and the server come to the same price.
 */
import {
  COUNTRIES,
  countryName,
  isCountry,
  isRecord,
  listCountries,
  needsPostalCode,
  parseJson,
  readAddress,
  readPostalCode,
  readRows,
  readText,
  regionsOf,
  type PostalAddress,
  type Region,
  type ResolvedSite,
} from "../../core/index.js";

/** A price for sending an order somewhere. */
export interface ShippingRate {
  readonly id: string;
  readonly on: boolean;
  /** "Standard" */
  readonly name: string;
  /** Countries, "CA", and provinces or states, "CA-ON". None for everywhere no other price names. */
  readonly places: readonly string[];
  /** In the currency's smallest unit. */
  readonly priceMinor: number;
  /** On top, for each thing after the first. */
  readonly eachMinor: number;
  /** Free from this subtotal. 0 for never. */
  readonly freeOverMinor: number;
  /** "3 to 7 working days" */
  readonly takes: string;
  /** The sales tax there, in hundredths of a percent. null for the usual. */
  readonly taxRate: number | null;
}

export interface ShippingPlan {
  readonly on: boolean;
  readonly rates: readonly ShippingRate[];
  /** The categories whose items can be sent. Empty when everything can. */
  readonly categories: readonly string[];
  /** Whether sales tax is charged on the price of sending, too. */
  readonly isTaxed: boolean;
  /** A line under the choice at checkout: "We post on Tuesdays and Fridays." */
  readonly note: string;
}

export const NO_SHIPPING: ShippingPlan = { on: false, rates: [], categories: [], isTaxed: false, note: "" };

export const MOST_RATES = 30;
const MOST_PLACES = 80;

const money = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), 1e10) : 0);

function isPlace(place: unknown): place is string {
  if (typeof place !== "string") return false;
  const [country = "", region] = place.split("-");
  return isCountry(country) && (region === undefined || regionsOf(country).some((entry) => entry.code === region));
}

/** The stored setting, or what a browser sent, keeping only what makes sense. */
export function readShipping(value: unknown): ShippingPlan {
  if (!isRecord(value)) return NO_SHIPPING;
  return {
    on: value.on === true,
    rates: readRows(value.rates, MOST_RATES, (row, id) => {
      const name = readText(row.name, 60);
      if (!name) return null;
      return {
        id,
        on: row.on !== false,
        name,
        places: [...new Set((Array.isArray(row.places) ? row.places : []).filter(isPlace))].slice(0, MOST_PLACES),
        priceMinor: money(row.priceMinor),
        eachMinor: money(row.eachMinor),
        freeOverMinor: money(row.freeOverMinor),
        takes: readText(row.takes, 80),
        taxRate: typeof row.taxRate === "number" && Number.isInteger(row.taxRate) && row.taxRate >= 0 && row.taxRate <= 5000 ? row.taxRate : null,
      };
    }),
    categories: (Array.isArray(value.categories) ? value.categories : []).filter((id): id is string => typeof id === "string" && id !== "").slice(0, 200),
    isTaxed: value.isTaxed === true,
    note: readText(value.note, 300),
  };
}

const offered = (plan: ShippingPlan) => plan.rates.filter((rate) => rate.on);

/** The countries an order can be sent to. */
export function countriesFor(plan: ShippingPlan): readonly string[] {
  const rates = offered(plan);
  if (rates.some((rate) => rate.places.length === 0)) return COUNTRIES;
  return [...new Set(rates.flatMap((rate) => rate.places.map((place) => place.slice(0, 2))))];
}

/**
 * The ways to send an order to a place, in the owner's order. Prices for the
 * province or state come before the country's, and those for a country before
 * the ones for everywhere else: whoever has a price of their own sees only that.
 */
export function ratesFor(plan: ShippingPlan, country: string, region: string): readonly ShippingRate[] {
  const rates = offered(plan);
  const nearest = [
    rates.filter((rate) => rate.places.includes(`${country}-${region}`)),
    rates.filter((rate) => rate.places.includes(country)),
    rates.filter((rate) => rate.places.length === 0),
  ];
  return isCountry(country) ? (nearest.find((found) => found.length > 0) ?? []) : [];
}

/** Whether what's offered in a country depends on the province or state. */
export function dependsOnRegion(plan: ShippingPlan, country: string): boolean {
  return offered(plan).some((rate) => rate.places.some((place) => place.startsWith(`${country}-`)));
}

/** What a rate comes to for a number of things. */
export function shippingFee(rate: ShippingRate, { subtotalMinor, count }: { readonly subtotalMinor: number; readonly count: number }): number {
  if (rate.freeOverMinor > 0 && subtotalMinor >= rate.freeOverMinor) return 0;
  return rate.priceMinor + Math.max(0, count - 1) * rate.eachMinor;
}

/** The first line that has to be collected, such as a hot lunch, or null when all of them can be sent. */
export function mustCollect<Line extends { readonly categoryId: string | null }>(plan: ShippingPlan, lines: readonly Line[]): Line | null {
  return plan.categories.length === 0 ? null : (lines.find((line) => line.categoryId === null || !plan.categories.includes(line.categoryId)) ?? null);
}

/** Countries whose word for a part of an address isn't everyone's. */
const OWN_WORDS = { region: ["AU", "CA", "US"], postalCode: ["AU", "GB", "US"] } as const;

/** What the checkout page needs to know of every country an order can be sent to. */
export function shipToChoices(site: ResolvedSite, plan: ShippingPlan) {
  const { locale, contact } = site.site;
  const countries = listCountries(locale, countriesFor(plan));
  const has = (code: string | undefined) => countries.some((country) => country.code === code);
  const [first] = countries;
  const home = contact?.address?.country;
  const known = (codes: readonly string[]) => codes.filter(has);
  return {
    countries,
    only: countries.length === 1 && first ? site.t("ordering.checkout.onlyCountry", { country: countryName(first.code, locale) }) : null,
    start: home && has(home) ? home : (first?.code ?? ""),
    regions: Object.fromEntries(known(OWN_WORDS.region).map((code) => [code, regionsOf(code)])) as Readonly<Record<string, readonly Region[]>>,
    needsCode: countries.filter((country) => needsPostalCode(country.code)).map((country) => country.code),
    regionWords: Object.fromEntries(known(OWN_WORDS.region).map((code) => [code, site.t(`ordering.checkout.region.${code}`)])) as Readonly<Record<string, string>>,
    codeWords: Object.fromEntries(known(OWN_WORDS.postalCode).map((code) => [code, site.t(`ordering.checkout.postalCode.${code}`)])) as Readonly<Record<string, string>>,
    words: {
      title: site.t("ordering.checkout.shipTo"),
      country: site.t("ordering.checkout.country"),
      line1: site.t("ordering.checkout.addressHint"),
      line2: site.t("ordering.checkout.line2"),
      city: site.t("ordering.checkout.city"),
      region: site.t("ordering.checkout.region"),
      postalCode: site.t("ordering.checkout.postalCode"),
      choose: site.t("ordering.checkout.choose"),
    },
    note: plan.note,
  };
}

export type ShipToChoices = ReturnType<typeof shipToChoices>;

/** The parts of an address that can be missing or wrong. */
export type AddressPart = "country" | "line1" | "city" | "region" | "postalCode";

/** An address as someone typed it, tidied, or the first part of it that needs another look. */
export function readShipTo(typed: Partial<Readonly<Record<keyof PostalAddress, unknown>>>): { readonly ok: true; readonly address: PostalAddress } | { readonly ok: false; readonly part: AddressPart } {
  const country = readText(typed.country, 2).toUpperCase();
  const region = readText(typed.region, 60);
  const regions = regionsOf(country);
  const address = { line1: readText(typed.line1, 120), line2: readText(typed.line2, 80), city: readText(typed.city, 80), region, country };
  if (!isCountry(country)) return { ok: false, part: "country" };
  if (address.line1.length < 3) return { ok: false, part: "line1" };
  if (address.city.length < 2) return { ok: false, part: "city" };
  if (regions.length > 0 && !regions.some((entry) => entry.code === region)) return { ok: false, part: "region" };
  const postalCode = readPostalCode(readText(typed.postalCode, 20), country);
  return postalCode === null ? { ok: false, part: "postalCode" } : { ok: true, address: { ...address, postalCode } };
}

/** A stored address, or null when there's none that can be read. */
export function storedAddress(json: string | null | undefined): PostalAddress | null {
  const value = json ? parseJson(json) : null;
  if (!isRecord(value)) return null;
  const part = (key: keyof PostalAddress) => readText(value[key], 120);
  return { line1: part("line1"), line2: part("line2"), city: part("city"), region: part("region"), postalCode: part("postalCode"), country: part("country") };
}

/** Who carries a parcel, or a delivery the business doesn't bring itself. */
export interface Carrier {
  readonly name: string;
  /** Their page for following one, with {number} in it. Without one, the link has to be pasted in. */
  readonly link: string | null;
}

export const CARRIERS: readonly Carrier[] = [
  { name: "Canada Post", link: "https://www.canadapost-postescanada.ca/track-reperage/en#/details/{number}" },
  { name: "Purolator", link: "https://www.purolator.com/en/shipping/tracker?pin={number}" },
  { name: "UPS", link: "https://www.ups.com/track?tracknum={number}" },
  { name: "FedEx", link: "https://www.fedex.com/fedextrack/?trknbr={number}" },
  { name: "DHL", link: null },
  { name: "USPS", link: "https://tools.usps.com/go/TrackConfirmAction?tLabels={number}" },
  { name: "Royal Mail", link: "https://www.royalmail.com/track-your-item#/tracking-results/{number}" },
  { name: "Australia Post", link: "https://auspost.com.au/mypost/track/#/details/{number}" },
];

/** How to follow a parcel. Each part is empty when it isn't known. */
export interface Tracking {
  readonly carrier: string;
  readonly number: string;
  readonly url: string;
}

/**
 * What staff typed when they sent something. The link they pasted counts;
 * without one it's made from the carrier and the number. Null when there's
 * nothing to follow it by.
 */
export function readTracking(typed: { readonly carrier: string; readonly number: string; readonly url: string }): Tracking | null {
  const carrier = readText(typed.carrier, 60);
  const number = readText(typed.number, 60).replace(/\s+/g, "");
  const pasted = readAddress(typed.url);
  const link = CARRIERS.find((entry) => entry.name === carrier)?.link;
  const url = pasted.startsWith("https://") ? pasted : link && number ? link.replace("{number}", encodeURIComponent(number)) : "";
  return carrier || number || url ? { carrier, number, url } : null;
}

/** "Canada Post 7023210039414604", for a list or the order's own story. */
export function trackingText(tracking: Tracking | null): string {
  return tracking ? [tracking.carrier, tracking.number].filter(Boolean).join(" ") || tracking.url : "";
}
