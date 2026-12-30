// Preset definition.
import type { IconName } from "./icon-names.js";
import type { Names } from "./names.js";
import type { Vocabulary } from "./vocabulary.js";

/** A preset fits the package to one kind of business. E.g. restaurant, retail etc. Sets wording, paths and default setting values. Cannot add modules or code. Site config still lists modules. */
export interface PresetDefinition {
  readonly name: string;
  /** What this kind of business calls its things, one and many: { "catalog.item": ["dish", "dishes"] }. */
  readonly names?: Names;
  readonly vocabulary?: Vocabulary;
  /** URL paths for module routes, by route id. E.g. { "catalog.index": "menu" }. */
  readonly paths?: Readonly<Record<string, string>>;
  /** Default values for module settings. E.g. { "catalog.showSoldOut": false }. */
  readonly settings?: Readonly<Record<string, unknown>>;
  /** A module's icon in the admin, by the module's name, where another says it better: { services: "class" }. */
  readonly icons?: Readonly<Record<string, IconName>>;
  /** What search engines are told the business is: a schema.org type, e.g. "Restaurant". A site can set its own in site.businessType. */
  readonly businessType?: string;
}

export function definePreset(definition: PresetDefinition): PresetDefinition {
  return Object.freeze(definition);
}
