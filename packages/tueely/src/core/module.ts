// Module contract.
import type { Database } from "./database.js";
import type { PermissionDefinition } from "./permissions.js";
import type { SettingInput } from "./settings.js";
import type { Vocabulary } from "./vocabulary.js";

export interface SettingDefinition<T = unknown> {
  /** The default value for the setting. */
  readonly default: T;
  /** A description of what the setting does, for developers reading the code. */
  readonly description?: string;
  /** Wording key for its name on the admin's settings screen. A setting without one isn't shown there. */
  readonly label?: string;
  /** Wording key for a line under it that explains more. */
  readonly hint?: string;
  /** Wording key for the heading it's grouped under on the settings screen. Default: the module's own heading. */
  readonly section?: string;
  /** How the admin asks for it and which values it accepts. Default: from the type of `default`. */
  readonly input?: SettingInput;
}

/**
 * Where a page belongs:
 *   site   a public page, in the site's own frame (the default);
 *   api    an endpoint that returns data, not a page: no frame, not in the sitemap;
 *   admin  a staff page inside the admin's frame, behind sign-in;
 *   staff  a full-screen staff page, such as the till, behind sign-in.
 * Admin and staff pages exist only when the site config turns the admin on.
 */
export type RouteArea = "site" | "api" | "admin" | "staff";

/** Page added to site. */
export interface ModuleRoute {
  /** Unique. Start with module name. E.g. "catalog.index". */
  readonly id: string;
  /** URL path unless renamed by preset/site. E.g. "menu" from "catalog.index". */
  readonly path: string;
  /** Route module. Relative to module package root. E.g. "dist/modules/catalog/routes/catalog-page.js". */
  readonly file: string;
  /** Default "site". See RouteArea. */
  readonly area?: RouteArea;
  /**
   * A site page with someone's own details on it, such as an order's status:
   * kept out of the sitemap, search engines and caches. Admin, staff and api
   * pages always are.
   */
  readonly private?: boolean;
}

/** Link added to site's main navigation. */
export interface ModuleNavLink {
  /** ID for one of module's routes. */
  readonly route: string;
  /** Wording key for link text. E.g. "catalog.title". */
  readonly label: string;
}

/** Link added to the admin's navigation and home page. */
export interface AdminNavLink {
  /** ID of one of the module's admin or staff routes. */
  readonly route: string;
  /** Wording key for the link text. */
  readonly label: string;
  /** Wording key for one line about it on the admin home page. */
  readonly description?: string;
  /** The permission someone needs to see the link. The page checks it again. */
  readonly permission: string;
  /** A number shown with the link, such as new orders. Runs on every admin page, so keep it to one quick query. */
  readonly count?: (db: Database) => Promise<number>;
}

/** Module exports through a function. E.g. `catalog()`.  */
export interface ModuleDefinition<Options = unknown> {
  /** Short, lowercase and unique. E.g. "catalog". Also prefix of its tables, settings and permissions. */
  readonly name: string;
  /** Module files live in "tueely" for built-in, package name for add-on, path for client-only relative to their folder */
  readonly package: string;
  /** Modules that must also be enabled. `core` is always present and never listed. */
  readonly requires?: readonly string[];
  /** Modules this one adds extras to when present. Checked with `site.has()`. */
  readonly enhances?: readonly string[];
  /** Options the site passed in its config. E.g. `catalog({ stock: true })`. */
  readonly options?: Options;
  /** Settings the owner can change. Namespaced with the module name. E.g. "catalog.showSoldOut". */
  readonly settings?: Readonly<Record<string, SettingDefinition>>;
  /** Default wording, in generic terms. Presets and sites rename. */
  readonly vocabulary?: Vocabulary;
  /** What staff can be allowed to do, by key: "catalog.edit". Namespaced with the module name. */
  readonly permissions?: Readonly<Record<string, PermissionDefinition>>;
  /** Pages the module adds. */
  readonly routes?: readonly ModuleRoute[];
  /** Links the module adds to the main navigation. */
  readonly nav?: readonly ModuleNavLink[];
  /** Links the module adds to the admin, when the site has one. */
  readonly adminNav?: readonly AdminNavLink[];
  /** Folder of numbered SQL migrations relative to module's package root. E.g. "migrations/catalog". */
  readonly migrations?: string;
  /**
   * Pages for /sitemap.xml that come from the database, such as each
   * product's own page. `href` fills in a route's path: href("catalog.item", { item: "tea" }).
   */
  readonly sitemapPaths?: (db: Database, href: (routeId: string, params?: Readonly<Record<string, string>>) => string) => Promise<readonly string[]>;
}

const MODULE_NAME = /^[a-z][a-z0-9-]*$/;

export function defineModule<const Options>(definition: ModuleDefinition<Options>): ModuleDefinition<Options> {
  const { name } = definition;
  if (!MODULE_NAME.test(name)) {
    throw new Error(`Module name "${name}" must be lowercase letters, digits and hyphens, starting with a letter.`);
  }
  if (name === "core") {
    throw new Error(`"core" is reserved: every site runs it.`);
  }
  const namespaced: Array<[string, Iterable<string>]> = [
    ["Setting", Object.keys(definition.settings ?? {})],
    ["Permission", Object.keys(definition.permissions ?? {})],
    ["Route id", (definition.routes ?? []).map((route) => route.id)],
  ];
  for (const [kind, keys] of namespaced) {
    for (const key of keys) {
      if (!key.startsWith(`${name}.`)) {
        throw new Error(`${kind} "${key}" in module "${name}" must start with "${name}.".`);
      }
    }
  }
  const routes = new Map((definition.routes ?? []).map((route) => [route.id, route]));
  for (const link of definition.nav ?? []) {
    if (!routes.has(link.route)) {
      throw new Error(`Nav link in module "${name}" points to route "${link.route}", which the module doesn't define.`);
    }
  }
  for (const link of definition.adminNav ?? []) {
    const area = routes.get(link.route)?.area;
    if (area !== "admin" && area !== "staff") {
      throw new Error(`Admin link in module "${name}" points to route "${link.route}", which isn't one of the module's admin or staff pages.`);
    }
    const own = link.permission.startsWith(`${name}.`);
    if (own ? !definition.permissions?.[link.permission] : !link.permission.startsWith("core.")) {
      throw new Error(`Admin link "${link.route}" in module "${name}" needs permission "${link.permission}", which neither the module nor core defines.`);
    }
  }
  return Object.freeze(definition);
}

/** The prefix a module's tables must use. E.g. "gift-cards" gives "gift_cards_". */
export function tablePrefix(moduleName: string): string {
  return `${moduleName.replaceAll("-", "_")}_`;
}
