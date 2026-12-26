/**
 * Every feature the package has, for anything that lets someone choose:
 * a sign-up form, an account page, a script that sets up a site.
 *
 *   import { createModules, listFeatures } from "tueely/features"
 *
 *   listFeatures(restaurant())                 // what to offer, in a restaurant's words
 *   createModules(["catalog", "ordering"], { ordering: { till: true } })
 *
 * A site that knows what it wants imports those modules itself, so only
 * they end up in its Worker. Importing this one brings in all of them.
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

export function isFeature(name: string): name is FeatureName {
  return Object.hasOwn(RECIPES, name);
}
