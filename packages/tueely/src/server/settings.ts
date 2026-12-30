// Use default settings from the preset, then override with site's own defaults, then override with stored values.
import { checkSetting, type ResolvedSite } from "../core/index.js";
import type { Database } from "./database.js";

export interface Settings {
  /**
   * The setting's value: what the owner saved, else the default. A saved
   * value the setting no longer accepts (a module tightened a limit, or it
   * was edited by hand) reads as the default.
   */
  get<T = unknown>(key: string): Promise<T | undefined>;
  /** Saves a value. Throws when the setting doesn't accept it: check it with checkSetting first. */
  set(key: string, value: unknown): Promise<void>;
  /** Reads them again the next time, after they were written in some other way. */
  forget(): void;
}

export function createSettings(db: Database, site: ResolvedSite): Settings {
  // Read every row once per request, on first use.
  let stored: Promise<Map<string, unknown>> | undefined;
  const load = () =>
    (stored ??= db
      .prepare("SELECT key, value FROM core_settings")
      .all<{ key: string; value: string }>()
      .then(({ results }) => {
        const rows = new Map<string, unknown>();
        for (const row of results) {
          try {
            rows.set(row.key, JSON.parse(row.value) as unknown);
          } catch {
            // A value that isn't JSON reads as the default.
          }
        }
        return rows;
      }));

  return {
    async get<T>(key: string) {
      const rows = await load();
      const definition = site.settings.get(key);
      if (!rows.has(key)) return site.settingDefault<T>(key);
      const value = rows.get(key);
      if (definition && !checkSetting(definition, value, site.site.currency).ok) return site.settingDefault<T>(key);
      return value as T;
    },
    async set(key, value) {
      const definition = site.settings.get(key);
      if (definition) {
        const check = checkSetting(definition, value, site.site.currency);
        if (!check.ok) throw new Error(`Setting "${key}" doesn't accept ${JSON.stringify(value)}: ${check.problem.key}.`);
      }
      await db
        .prepare(
          "INSERT INTO core_settings (key, value, updated_at) VALUES (?1, ?2, ?3) " +
            "ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(key, JSON.stringify(value), new Date().toISOString())
        .run();
      stored = undefined;
    },
    forget() {
      stored = undefined;
    },
  };
}
