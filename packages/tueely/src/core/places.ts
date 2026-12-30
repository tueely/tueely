/**
 * Countries, and the provinces and states of those whose addresses need
 * one, for anything that goes by post. Countries are named by the browser
 * or server itself, in the site's language, so only their codes are here.
 */
import { nameFormat } from "./formats.js";

/** Every country's two letters, and those of its far-off places with a post of their own. Where nobody lives is left out. */
export const COUNTRIES: readonly string[] = (
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ " +
  "DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ " +
  "OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ " +
  "UA UG US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW"
).split(" ");

export interface Region {
  /** "ON" */
  readonly code: string;
  /** "Ontario" */
  readonly name: string;
}

const listed = (text: string): readonly Region[] => text.split(", ").map((entry) => ({ code: entry.slice(0, entry.indexOf(" ")), name: entry.slice(entry.indexOf(" ") + 1) }));

const REGIONS: Readonly<Record<string, readonly Region[]>> = {
  AU: listed("ACT Australian Capital Territory, NSW New South Wales, NT Northern Territory, QLD Queensland, SA South Australia, TAS Tasmania, VIC Victoria, WA Western Australia"),
  CA: listed(
    "AB Alberta, BC British Columbia, MB Manitoba, NB New Brunswick, NL Newfoundland and Labrador, NS Nova Scotia, NT Northwest Territories, NU Nunavut, ON Ontario, PE Prince Edward Island, QC Quebec, SK Saskatchewan, YT Yukon",
  ),
  US: listed(
    "AL Alabama, AK Alaska, AZ Arizona, AR Arkansas, CA California, CO Colorado, CT Connecticut, DE Delaware, DC District of Columbia, FL Florida, GA Georgia, HI Hawaii, ID Idaho, IL Illinois, IN Indiana, IA Iowa, " +
      "KS Kansas, KY Kentucky, LA Louisiana, ME Maine, MD Maryland, MA Massachusetts, MI Michigan, MN Minnesota, MS Mississippi, MO Missouri, MT Montana, NE Nebraska, NV Nevada, NH New Hampshire, NJ New Jersey, " +
      "NM New Mexico, NY New York, NC North Carolina, ND North Dakota, OH Ohio, OK Oklahoma, OR Oregon, PA Pennsylvania, RI Rhode Island, SC South Carolina, SD South Dakota, TN Tennessee, TX Texas, UT Utah, " +
      "VT Vermont, VA Virginia, WA Washington, WV West Virginia, WI Wisconsin, WY Wyoming",
  ),
};

/** A country's provinces or states, where an address there has to name one. Empty for the rest. */
export function regionsOf(country: string): readonly Region[] {
  return REGIONS[country] ?? [];
}

export const isCountry = (code: string): boolean => COUNTRIES.includes(code);

/** "Canada" for "CA", in the language of a locale. */
export function countryName(code: string, locale: string): string {
  try {
    return nameFormat(locale, { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Countries by name, in a language's own order. All of them, unless told which. */
export function listCountries(locale: string, codes: readonly string[] = COUNTRIES): Array<{ readonly code: string; readonly name: string }> {
  return codes.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) => a.name.localeCompare(b.name, locale));
}

/** "Canada" for "CA", and "Ontario" for "CA-ON". */
export function placeName(place: string, locale: string): string {
  const [country = "", region] = place.split("-");
  return (region && regionsOf(country).find((entry) => entry.code === region)?.name) || countryName(country, locale);
}

/** Where a parcel goes. */
export interface PostalAddress {
  /** "12 Elm Street" */
  readonly line1: string;
  /** "Unit 4", or empty. */
  readonly line2: string;
  readonly city: string;
  /** "ON" where the package knows a country's regions, and otherwise what was typed. */
  readonly region: string;
  readonly postalCode: string;
  /** "CA" */
  readonly country: string;
}

/** Where a town comes after its code: "28001 Madrid". */
const CODE_FIRST = new Set("AT BE BG CH CZ DE DK EE ES FI FR GR HR IS IT LT LU MX NL NO PL PT RO RS SE SI SK TR".split(" "));
/** Where the code has a line to itself. */
const CODE_BELOW = new Set(["GB", "IE"]);

/**
 * An address the way it's written on a parcel, a line each. The country is
 * left out when it's `home`, where the parcel is sent from.
 */
export function postalLines(address: PostalAddress, { locale, home }: { readonly locale: string; readonly home?: string | undefined }): string[] {
  const { line1, line2, city, region, postalCode, country } = address;
  const join = (...parts: string[]) => parts.filter(Boolean).join(" ");
  const town = CODE_BELOW.has(country) ? [city, region, postalCode] : CODE_FIRST.has(country) ? [join(postalCode, city), region] : [join(city, region, postalCode)];
  return [line1, line2, ...town, country === home ? "" : countryName(country, locale)].filter(Boolean);
}

/** What a code looks like, where it's always asked for. */
const CODES: Readonly<Record<string, RegExp>> = {
  AU: /^\d{4}$/,
  CA: /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] \d[ABCEGHJ-NPRSTV-Z]\d$/,
  DE: /^\d{5}$/,
  FR: /^\d{5}$/,
  GB: /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/,
  US: /^\d{5}(-\d{4})?$/,
};

/** Whether an address in a country is no good without its postal code. */
export const needsPostalCode = (country: string): boolean => country in CODES;

/**
 * A postal code, tidied: "m5v2t6" gives "M5V 2T6". Null when it can't be
 * one of that country's, or is missing where it's needed. Where the package
 * doesn't know what they look like, whatever was typed is taken.
 */
export function readPostalCode(text: string, country: string): string | null {
  let code = text.trim().toUpperCase().replace(/\s+/g, " ").slice(0, 12);
  const shape = CODES[country];
  if (!shape) return code;
  if (country === "CA" || country === "GB") {
    code = code.replace(/[\s-]/g, "");
    code = `${code.slice(0, -3)} ${code.slice(-3)}`;
  }
  return shape.test(code) ? code : null;
}
