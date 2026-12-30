/**
 * Every feature the package has: for a site whose owner picks from all of
 * them, and for anything else that lets someone choose, such as a sign-up
 * form or an account page.
 *
 *   import { createModules, everyFeature, listFeatures } from "tueely/features"
 *
 *   everyFeature({ on: ["catalog", "website"] })   // for a site's config: those two to begin with, the rest to switch on
 *   listFeatures(restaurant())                     // what to offer, in a restaurant's words
 *   createModules(["catalog", "ordering"], { ordering: { till: true } })
 *
 * A site that should never have more than a few imports those modules
 * itself, so only they end up in its Worker.
 */
import { resolveSite, type IconName, type ModuleDefinition, type PresetDefinition } from "../core/index.js";
import { blog } from "../modules/blog/index.js";
import { bookings } from "../modules/bookings/index.js";
import { catalog } from "../modules/catalog/index.js";
import { channels } from "../modules/channels/index.js";
import { enquiries } from "../modules/enquiries/index.js";
import { events } from "../modules/events/index.js";
import { forms } from "../modules/forms/index.js";
import { gallery } from "../modules/gallery/index.js";
import { giving } from "../modules/giving/index.js";
import { insights } from "../modules/insights/index.js";
import { jobs } from "../modules/jobs/index.js";
import { loyalty } from "../modules/loyalty/index.js";
import { newsletter } from "../modules/newsletter/index.js";
import { ordering } from "../modules/ordering/index.js";
import { reviews } from "../modules/reviews/index.js";
import { services } from "../modules/services/index.js";
import { sharing } from "../modules/sharing/index.js";
import { website } from "../modules/website/index.js";

type Chosen = Readonly<Record<string, boolean>>;

/** How to make each feature's module, and its options with whether each comes along unless someone says otherwise. */
interface Recipe {
  readonly make: (options: Chosen) => ModuleDefinition;
  readonly options?: Chosen;
}

/** In the order a site's menu has them. The website itself comes last: it shows what the others have. */
const RECIPES = {
  catalog: { make: catalog, options: { stock: true, barcodes: false, pages: false } },
  ordering: { make: ordering, options: { delivery: false, shipping: false, till: false } },
  bookings: { make: () => bookings() },
  services: { make: () => services() },
  events: { make: () => events() },
  gallery: { make: () => gallery() },
  blog: { make: () => blog() },
  reviews: { make: () => reviews() },
  forms: { make: () => forms() },
  sharing: { make: () => sharing() },
  giving: { make: () => giving() },
  channels: { make: () => channels() },
  enquiries: { make: enquiries, options: { quotes: true } },
  loyalty: { make: () => loyalty() },
  jobs: { make: () => jobs() },
  newsletter: { make: () => newsletter() },
  insights: { make: () => insights() },
  website: { make: () => website() },
} as const satisfies Record<string, Recipe>;

export type FeatureName = keyof typeof RECIPES;

/** The name of every feature, in order. */
export const FEATURE_NAMES = Object.keys(RECIPES) as readonly FeatureName[];

/** A part of a feature someone can have or leave out: a till, say. */
export interface FeatureOption {
  readonly name: string;
  readonly title: string;
  readonly about: string;
  /** Whether it comes with the feature unless someone says otherwise. */
  readonly isOn: boolean;
}

/** A feature as someone choosing would see it. */
export interface Feature {
  readonly name: FeatureName;
  /** "Menu" for a restaurant, "Products" for a shop. */
  readonly title: string;
  /** A sentence on what it does. */
  readonly about: string;
  readonly icon: IconName | null;
  readonly options: readonly FeatureOption[];
  /** Features it can't work without. */
  readonly needs: readonly FeatureName[];
  /** Features it does more with. */
  readonly worksWith: readonly FeatureName[];
}

/** Every feature in the words of a kind of business. Without a preset, in the plainest ones. */
export function listFeatures(preset?: PresetDefinition): Feature[] {
  const site = resolveSite({ site: { name: "-" }, modules: createModules(FEATURE_NAMES), ...(preset ? { preset } : {}) });
  return site.modules.map((mod) => ({
    name: mod.name as FeatureName,
    title: mod.title ? site.t(mod.title) : mod.name,
    about: mod.about ? site.t(mod.about) : "",
    icon: mod.icon ?? null,
    options: Object.entries(optionsOf(mod.name as FeatureName)).map(([name, isOn]) => ({ name, title: site.t(`${mod.name}.option.${name}`), about: site.t(`${mod.name}.option.${name}About`), isOn })),
    needs: (mod.requires ?? []).filter(isFeature),
    worksWith: (mod.enhances ?? []).filter(isFeature),
  }));
}

const optionsOf = (name: FeatureName): Chosen => (RECIPES[name] as Recipe).options ?? {};

/**
 * The modules for a site's config, from the names of the features someone
 * chose: in the right order, once each, with whatever they can't work
 * without. Options go by feature, `{ ordering: { till: true } }`; those
 * left out are as listFeatures says. A name that doesn't exist is an error.
 */
export function createModules(names: readonly string[], options: Readonly<Record<string, Chosen>> = {}): ModuleDefinition[] {
  for (const [name, chosen] of Object.entries(options)) {
    const known = isFeature(name) ? Object.keys(optionsOf(name)) : [];
    for (const option of Object.keys(chosen)) {
      if (!known.includes(option)) throw new Error(`The feature "${name}" has no option called "${option}".`);
    }
  }
  const make = (name: FeatureName) => (RECIPES[name] as Recipe).make({ ...optionsOf(name), ...options[name] });
  const wanted = new Set<FeatureName>();
  const add = (name: string) => {
    if (!isFeature(name)) throw new Error(`There's no feature called "${name}". There's: ${FEATURE_NAMES.join(", ")}.`);
    if (wanted.has(name)) return;
    wanted.add(name);
    for (const needed of make(name).requires ?? []) add(needed);
  };
  for (const name of names) add(name);
  return FEATURE_NAMES.filter((name) => wanted.has(name)).map(make);
}

/** The options of the features that have any: { catalog: { pages: true } }. */
export type FeatureOptions = {
  readonly [Name in FeatureName as "options" extends keyof (typeof RECIPES)[Name] ? Name : never]?: (typeof RECIPES)[Name] extends { readonly options: infer Options } ? { readonly [Option in keyof Options]?: boolean } : never;
};

/**
 * Every feature, for a site's config. The owner switches them on and off on
 * the Features page. `on` lists the ones to begin with, in the order of the
 * site's menu; without it they're all on. The website itself comes last,
 * because it shows what the others have.
 *
 *   modules: everyFeature({ on: ["services", "blog", "website"], catalog: { pages: true } }),
 */
export function everyFeature({ on, ...options }: FeatureOptions & { readonly on?: readonly FeatureName[] } = {}): ModuleDefinition[] {
  const modules = createModules(FEATURE_NAMES, options as Readonly<Record<string, Chosen>>);
  if (!on) return modules;
  // With whatever they can't work without.
  const starts = new Set(createModules(on).map((mod) => mod.name));
  const place = (name: string) => (name === "website" ? FEATURE_NAMES.length * 2 : on.includes(name as FeatureName) ? on.indexOf(name as FeatureName) : FEATURE_NAMES.length + FEATURE_NAMES.indexOf(name as FeatureName));
  return modules.map((mod) => (starts.has(mod.name) ? mod : { ...mod, startsOff: true })).sort((a, b) => place(a.name) - place(b.name));
}

export function isFeature(name: string): name is FeatureName {
  return Object.hasOwn(RECIPES, name);
}
