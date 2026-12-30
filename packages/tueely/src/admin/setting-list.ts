// The settings on the Settings page, in its sections. "Find a page" finds
// each one by its name.
import { settingInput, type ResolvedSetting, type ResolvedSite, type SettingInput } from "../core/index.js";

export interface ListedSetting {
  readonly key: string;
  readonly definition: ResolvedSetting;
  readonly input: SettingInput;
  /** Wording key for the heading it's under, and that heading's place on the page. */
  readonly section: string;
  readonly sectionId: string;
}

/** The settings with a label and a way to ask for them, that mean something on this one of the two sites. */
export function listedSettings(site: ResolvedSite): ListedSetting[] {
  return [...site.settings].flatMap(([key, definition]) => {
    const input = settingInput(definition);
    if (!definition.label || !input || (definition.onlyOn ?? site.env) !== site.env) return [];
    const section = definition.section ?? (definition.module === "core" ? "core.setting.website" : `${definition.module}.title`);
    return [{ key, definition, input, section, sectionId: section.replace(/[^a-zA-Z]+/g, "-") }];
  });
}
