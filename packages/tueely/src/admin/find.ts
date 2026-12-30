// What "Find a page" finds: the menu, the tabs of its pages, every page of
// the site by where it's changed, each setting, the features that are off,
// and things by their own name, such as one post or one person. All of it
// comes from what the features declare, so it stays right when a site
// renames something.
import type { RouterContextProvider } from "react-router";
import { ADMIN_GROUPS, contentName, CORE_CONTENT, CORE_VOCABULARY, siteWords, type AdminTab, type IconName, type ModuleDefinition } from "../core/index.js";
import { editorOf, getTueely, type StaffMember } from "../server/index.js";
import { findPages, plainWords, stemOf } from "./find-pages.js";
import { listedSettings } from "./setting-list.js";

/** One row of what's found. */
export interface FoundPage {
  readonly kind: "menu" | "tab" | "site" | "thing" | "setting" | "off";
  readonly href: string;
  readonly label: string;
  /** Where it is, at the end of the row: "What you offer", "Settings". */
  readonly place: string;
  /** A line under it: what it's for, or a page's address. */
  readonly note: string | null;
  readonly icon: IconName | null;
  /** What else it's found by, beside what its row says. */
  readonly also: string;
}

type Named = Pick<AdminTab, "label" | "also">;

/** What it's called before a kind of business or a site renames it, and the words people look for it by. */
function otherNames(mod: Pick<ModuleDefinition, "names" | "vocabulary"> | undefined, { label, also }: Named, t: (key: string) => string): string {
  const keys = also ? [label, also] : [label];
  const usual = siteWords([{ names: mod?.names, vocabulary: Object.fromEntries(keys.map((key) => [key, mod?.vocabulary?.[key] ?? ""])) }]);
  return [...keys.map((key) => usual[key]), also ? t(also) : ""].filter(Boolean).join(", ");
}

/** Everything this person can go to, but for the things in the database: see findThings. */
export async function finderPages(context: Readonly<RouterContextProvider>, staff: StaffMember): Promise<FoundPage[]> {
  const { site, db } = getTueely(context);
  const { t, whole } = site;
  const may = (permission: string) => staff.permissions.has(permission);
  const moduleOf = (name: string) => (name === "core" ? { vocabulary: CORE_VOCABULARY } : site.modules.find((mod) => mod.name === name));

  const place = (group = "sell") => ADMIN_GROUPS.indexOf(group as (typeof ADMIN_GROUPS)[number]);
  const menu = site.adminNav
    .filter((link) => may(link.permission))
    .sort((a, b) => place(a.group) - place(b.group))
    .map((link) => ({
      module: link.module,
      page: {
        kind: "menu",
        href: link.href,
        label: t(link.label),
        place: t(`core.group.${link.group ?? "sell"}`),
        note: link.description ? t(link.description) : null,
        icon: link.icon ?? null,
        also: otherNames(moduleOf(link.module), link, t),
      } satisfies FoundPage,
    }));
  const menuOf = (name: string) => menu.find((link) => link.module === name)?.page;

  const tabs = site.modules.flatMap((mod) =>
    (mod.adminTabs ?? [])
      .filter((tab) => may(tab.permission) && site.hasRoute(tab.route))
      .map((tab): FoundPage => ({ kind: "tab", href: site.href(tab.route), label: t(tab.label), place: menuOf(mod.name)?.label ?? "", note: tab.description ? t(tab.description) : null, icon: mod.icon ?? null, also: otherNames(mod, tab, t) })),
  );

  const settings = may("core.settings") ? listedSettings(site) : [];
  const settingHref = (sectionId: string) => `${site.href("core.settings")}#${sectionId}`;

  const onSite = await Promise.all(
    site.modules.flatMap((mod) =>
      Object.entries(mod.editors ?? {}).map(async ([id, editor]): Promise<FoundPage[]> => {
        const route = site.routes.find((entry) => entry.id === id);
        const label = editor.title ?? mod.nav?.find((link) => link.route === id)?.label;
        if (!route || !label || /[:*]/.test(route.resolvedPath) || !may(editor.permission)) return [];
        const address = `/${route.resolvedPath}`;
        // A page that's changed in the settings goes to its own part of them. One with nothing on it yet goes to its feature.
        const section = editor.route === "core.settings" ? settings.find((setting) => setting.definition.module === mod.name)?.sectionId : undefined;
        const href = section ? settingHref(section) : ((await editorOf({ site, db }, address, staff.permissions)) ?? menuOf(mod.name)?.href);
        return href ? [{ kind: "site", href, label: t(label), place: t("core.find.site"), note: address, icon: mod.icon ?? null, also: otherNames(mod, { label }, t) }] : [];
      }),
    ),
  );

  const off = may("core.features") ? whole.modules.filter((mod) => !site.has(mod.name)) : [];
  const seen = new Set(menu.map(({ page }) => `${page.href} ${page.label}`));
  return [
    ...menu.map(({ page }) => page),
    ...tabs,
    ...onSite.flat().filter((page) => !seen.has(`${page.href} ${page.label}`)),
    ...settings.map(
      ({ definition, section, sectionId }): FoundPage => ({
        kind: "setting",
        href: settingHref(sectionId),
        label: t(definition.label ?? ""),
        place: t("core.admin.settings"),
        note: t(section),
        icon: "settings",
        also: "",
      }),
    ),
    ...off.map(
      (mod): FoundPage => ({
        kind: "off",
        href: `${site.href("core.features")}#${mod.name}`,
        label: mod.title ? whole.t(mod.title) : mod.name,
        place: t("core.find.off"),
        note: mod.about ? whole.t(mod.about) : null,
        icon: mod.icon ?? null,
        also: (mod.adminNav ?? []).map((link) => `${whole.t(link.label)}, ${otherNames(mod, link, whole.t)}`).join(", "),
      }),
    ),
  ];
}

/** The most of one kind. */
const MOST = 6;
/** D1 takes patterns of up to 50 bytes. */
const LONGEST = 20;

/**
 * Things by their name: a post, a program, a person. A name matches as it
 * does everywhere in the finder, so "ragu" finds "Sunday ragù": SQL leaves
 * open every letter that can have an accent, and then the names are checked.
 */
export async function findThings(context: Readonly<RouterContextProvider>, staff: StaffMember, typed: string): Promise<FoundPage[]> {
  const { site, db } = getTueely(context);
  const words = plainWords(typed).slice(0, 5).map((word) => word.slice(0, LONGEST));
  if (words.join("").length < 2) return [];
  const pattern = (word: string) => `%${word.replace(/[\\%_]/g, "\\$&")}%`;
  const loose = words.map((word) => pattern(stemOf(word)).replace(/[aceinouy]/g, "_"));
  const lists = [{ name: "core", icon: "photo" as const, content: CORE_CONTENT }, ...site.modules].flatMap((mod) =>
    (mod.content ?? []).flatMap(({ table, title, name, edit, key, only }) => {
      if (!title || !name || !edit || !staff.permissions.has(edit.permission) || !site.hasRoute(edit.route)) return [];
      const called = `COALESCE(${name.map((column) => `NULLIF(TRIM(${column}), '')`).join(", ")}, '')`;
      const plain = `REPLACE(REPLACE(${called}, '’', ''), '''', '')`;
      const each = (from: number) => words.map((_, index) => `${plain} LIKE ?${from + index} ESCAPE '\\'`).join(" AND ");
      const sql = `SELECT ${edit.id ?? key?.[0] ?? "id"} AS "the id", ${name.map((column) => `SUBSTR(${column}, 1, 300) AS ${column}`).join(", ")} FROM ${table}
        WHERE ${only ? `(${only}) AND ` : ""}${each(1)} ORDER BY (${each(1 + words.length)}) DESC, LENGTH(${called}) LIMIT 40`;
      return [{ title, name, icon: mod.icon ?? null, edit, statement: db.prepare(sql).bind(...loose, ...words.map(pattern)) }];
    }),
  );
  if (lists.length === 0) return [];
  const results = await db.batch<Readonly<Record<string, string>>>(lists.map((list) => list.statement));
  return results.flatMap(({ results: rows }, index) => {
    const list = lists[index];
    if (!list) return [];
    const things = rows.map(
      (row): FoundPage => ({
        kind: "thing",
        // The id is for an address that has one: a list's hasn't.
        href: site.href(list.edit.route, { id: row["the id"] ?? "" }),
        label: contentName(list, row),
        place: site.t(list.title),
        note: null,
        icon: list.icon,
        also: contentName(list, row, 300),
      }),
    );
    return findPages(things, typed).slice(0, MOST);
  });
}
