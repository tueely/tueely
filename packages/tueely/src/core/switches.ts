// Which features are on: what the owner chose on the Features page, and
// until then what the site's config starts with.
import type { ModuleDefinition } from "./module.js";

/** What the owner chose, by feature. One that isn't in it is as the config starts it, so a new feature never switches itself on. */
export type FeatureChoices = Readonly<Record<string, boolean>>;

/** Reads the setting "core.features". Until 0.5.0 it was a list of the ones that are off. */
export function readFeatureChoices(stored: unknown): FeatureChoices {
  if (Array.isArray(stored)) return Object.fromEntries(stored.filter((name) => typeof name === "string").map((name) => [name, false]));
  if (typeof stored !== "object" || stored === null) return {};
  return Object.fromEntries(Object.entries(stored).filter(([, on]) => typeof on === "boolean")) as FeatureChoices;
}

/** The names of the features that are off. */
export function featuresOff(modules: readonly Pick<ModuleDefinition, "name" | "startsOff">[], stored: unknown): string[] {
  const chosen = readFeatureChoices(stored);
  return modules.filter((mod) => !(chosen[mod.name] ?? !mod.startsOff)).map((mod) => mod.name);
}
