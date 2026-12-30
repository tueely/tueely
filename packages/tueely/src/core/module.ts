// Module contract.
import type { NavLink, ResolvedSite } from "./config.js";
import type { ContentTable } from "./content.js";
import type { DashboardContext, DashboardSource } from "./dashboard.js";
import type { Database } from "./database.js";
import type { IconName } from "./icon-names.js";
import type { ModuleMail } from "./mail.js";
import type { PermissionDefinition } from "./permissions.js";
import type { SettingInput } from "./settings.js";
import type { SiteEnv } from "./stage.js";
import type { Names } from "./names.js";
import type { Translate, Vocabulary } from "./vocabulary.js";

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
  /** Wording key for the page of its own where it's set, when that isn't the settings screen. Settings with the same one go together when they're copied to the other site. */
  readonly page?: string;
  /** The test site and the real one each have their own, and it's never copied: whether orders are paused right now, who gets the email. */
  readonly stays?: boolean;
  /** The only site it means something on, such as "prod" for being shown in search engines. The settings screen of the other leaves it out. */
  readonly onlyOn?: SiteEnv;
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
   * kept out of the sitemap, search engines and caches. Admin and staff pages
   * always are. So is an api endpoint, unless it says `false`, as one that
   * serves photos or a feed does.
   */
  readonly private?: boolean;
  /** `false` for a page that's only worth finding while there's something on it. Then the module's own `sitemapPaths` lists it. */
  readonly listed?: boolean;
}

/** A page from the database: "/menu/tea", "Tea". */
export interface ListedPage {
  readonly path: string;
  readonly title: string;
}

/** Link added to site's main navigation. */
export interface ModuleNavLink {
  /** ID for one of module's routes. */
  readonly route: string;
  /** Wording key for link text. E.g. "catalog.title". */
  readonly label: string;
  /** Where it goes. "header" (the default) is in the menu at the top and in the footer; "footer" is only in the footer. */
  readonly place?: NavPlace;
}

export type NavPlace = "header" | "footer";

/** What a visitor comes to do: order, book a table. The first few enabled modules' become the buttons in the header and on the home page. */
export interface ModuleAction {
  /** ID of a route of this module, or of one it requires. */
  readonly route: string;
  /** Wording key for the button. E.g. "ordering.action". */
  readonly label: string;
  /**
   * Set on something to do only when there's nothing better, such as "See the
   * menu" on a site that takes no orders: used when no module has an action
   * without it, lowest number first.
   */
  readonly standIn?: number;
  /**
   * Whether there's something to do there yet. On a new site, a button to an
   * empty page waits until it isn't. Runs for public pages, so keep it to one
   * quick query.
   */
  readonly isReady?: (context: DashboardContext) => Promise<boolean>;
}

/**
 * Where a link sits in the admin:
 *   day      what's happening now: orders, the till, bookings, messages;
 *   sell     what the business sells: the catalog, stock, services, sales;
 *   website  what the site shows: pages, posts, events, photos, reviews;
 *   people   who the customers are: subscribers, reward cards, applicants;
 *   manage   how it all runs: hours, settings, features, the team.
 */
export type AdminGroup = "day" | "sell" | "website" | "people" | "manage";

export const ADMIN_GROUPS: readonly AdminGroup[] = Object.freeze(["day", "sell", "website", "people", "manage"]);

/** Link added to the admin's navigation and home page. */
export interface AdminNavLink {
  /** ID of one of the module's admin or staff routes. */
  readonly route: string;
  /** Wording key for the link text. */
  readonly label: string;
  /** Wording key for one line about it on the admin home page. */
  readonly description?: string;
  /**
   * Wording key for what else people look for it by: "shop, products, prices".
   * "Find a page" knows these, what it's called here and what it's usually
   * called, so it finds it whatever a site renames.
   */
  readonly also?: string;
  /** The permission someone needs to see the link. The page checks it again. */
  readonly permission: string;
  /** Default "sell". See AdminGroup. */
  readonly group?: AdminGroup;
  readonly icon?: IconName;
  /** A number shown with the link, such as new orders. Runs on every admin page, so keep it to one quick query. */
  readonly count?: (db: Database) => Promise<number>;
  /** Wording key for what the number counts, on the admin's home page: "New orders". Default: the link's text. */
  readonly countLabel?: string;
  /** Only people with this permission are shown the number, when not everyone with the link can act on it. */
  readonly countPermission?: string;
}

/** A page of the admin that isn't in its menu, such as a tab of another: "Find a page" finds it. */
export type AdminTab = Pick<AdminNavLink, "route" | "label" | "description" | "also" | "permission">;

/** Where one of a module's public pages is changed. */
export interface PageEditor {
  /** ID of an admin page: the module's own, or one of core's, such as "core.business". */
  readonly route: string;
  /** The permission it needs. The page checks it again. */
  readonly permission: string;
  /** Wording key for what the public page is called, for "Find a page". Default: its link in the module's `nav`. */
  readonly title?: string;
  /** For a page from the database: the `id` in its editor's address, from what's in its own. See editorId. */
  readonly find?: (db: Database, params: Readonly<Record<string, string>>) => Promise<string | null>;
}

/** A PageEditor's `find`, for a table whose rows have a slug: editorId("events_events", "event") for /events/:event. */
export function editorId(table: string, param: string): NonNullable<PageEditor["find"]> {
  return async (db, params) => (await db.prepare(`SELECT id FROM ${table} WHERE slug = ?1 OR id = ?1`).bind(params[param] ?? "").first<{ id: string }>())?.id ?? null;
}

/** Something to do before the site is ready, for the checklist on the admin's home page. */
export interface SetupStep {
  /** Wording key for what to do: "Add your first photos". */
  readonly label: string;
  /** ID of the admin page where it's done: the module's own, or "core.settings". */
  readonly route: string;
  /** Only people with this permission see it. */
  readonly permission: string;
  /** Whether it's done. One quick query: it runs each time the admin's home page opens. */
  readonly done: (context: DashboardContext) => Promise<boolean>;
}

/** Module exports through a function. E.g. `catalog()`.  */
export interface ModuleDefinition<Options = unknown> {
  /** Short, lowercase and unique. E.g. "catalog". Also prefix of its tables, settings and permissions. */
  readonly name: string;
  /** Wording key for what the owner calls it, on the Features page. E.g. "blog.title". Default: its name. */
  readonly title?: string;
  /** Wording key for a sentence on what it does, on the Features page. */
  readonly about?: string;
  readonly icon?: IconName;
  /** Module files live in "tueely" for built-in, package name for add-on, path for client-only relative to their folder */
  readonly package: string;
  /** Modules that must also be enabled. `core` is always present and never listed. */
  readonly requires?: readonly string[];
  /** Modules this one adds extras to when present. Checked with `site.has()`. */
  readonly enhances?: readonly string[];
  /** Options the site passed in its config. E.g. `catalog({ stock: true })`. */
  readonly options?: Options;
  /** Off until the owner switches it on, on the Features page. Set by everyFeature() in tueely/features. */
  readonly startsOff?: boolean;
  /** Settings the owner can change. Namespaced with the module name. E.g. "catalog.showSoldOut". */
  readonly settings?: Readonly<Record<string, SettingDefinition>>;
  /**
   * The things it's about, one and many: { "catalog.item": ["item", "items"] }.
   * A text writes "Add [a catalog.item]" or "All [catalog.items]", and follows
   * when a preset or a site calls them something else. A module that mentions
   * another's name has it here too, for a site without the other.
   */
  readonly names?: Names;
  /** Default wording, in generic terms. Presets and sites rename. */
  readonly vocabulary?: Vocabulary;
  /** What staff can be allowed to do, by key: "catalog.edit". Namespaced with the module name. */
  readonly permissions?: Readonly<Record<string, PermissionDefinition>>;
  /** Pages the module adds. */
  readonly routes?: readonly ModuleRoute[];
  /** Links the module adds to the main navigation. */
  readonly nav?: readonly ModuleNavLink[];
  /** The button it adds to the header and the home page. */
  readonly action?: ModuleAction;
  /** Links the module adds to the admin, when the site has one. */
  readonly adminNav?: readonly AdminNavLink[];
  /** Its other admin pages, such as tabs, for "Find a page". */
  readonly adminTabs?: readonly AdminTab[];
  /**
   * Where its public pages are changed, by their route's ID, so that staff
   * can go from a page on the site to its editor, and the admin can list
   * every page the site has. Leave out one with nothing of its own on it.
   */
  readonly editors?: Readonly<Record<string, PageEditor>>;
  /** Folder of numbered SQL migrations relative to module's package root. E.g. "migrations/catalog". */
  readonly migrations?: string;
  /** Its tables with what the business wrote, which can be copied between the test site and the real one. See ContentTable. */
  readonly content?: readonly ContentTable[];
  /** Its other tables: what people sent or did, and what the site keeps for itself. They're never copied. */
  readonly stays?: readonly string[];
  /**
   * Pages that come from the database, such as each product's own page: for
   * /sitemap.xml, and with a title, so figures can name them. `href` fills in
   * a route's path: href("catalog.item", { item: "tea" }).
   */
  readonly sitemapPaths?: (db: Database, href: (routeId: string, params?: Readonly<Record<string, string>>) => string) => Promise<readonly (string | ListedPage)[]>;
  /**
   * Links to pages from the database, for the site's menus, such as a form's
   * own page, or one that's only there when there's something on it. `t` is
   * for the site's words. Runs for every public page, so keep it to one quick
   * query.
   */
  readonly menuLinks?: (db: Database, href: (routeId: string, params?: Readonly<Record<string, string>>) => string, t: Translate) => Promise<readonly NavLink[]>;
  /** What it shows on the admin's home page. Load server code with import() inside, so the config stays light. */
  readonly dashboard?: readonly DashboardSource[];
  /** What to do first with this module, for the checklist on the admin's home page. */
  readonly setup?: readonly SetupStep[];
  /** The emails it can send, for the Email page. Its server code sends them with sendMail. */
  readonly mails?: readonly ModuleMail[];
  /**
   * Runs after someone opens a public page, once it's been sent. For
   * counting visits: nothing waits for it, and a failure is only logged.
   */
  readonly onVisit?: (visit: PageVisit) => Promise<void>;
}

/** A public page someone opened. */
export interface PageVisit {
  readonly db: Database;
  readonly site: ResolvedSite;
  /** "/menu", without the query string. */
  readonly path: string;
  readonly request: Request;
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
    ["Email", (definition.mails ?? []).map((mail) => mail.key)],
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
  const ownPrefixes = [name, ...(definition.requires ?? [])];
  if (definition.action && !ownPrefixes.some((prefix) => definition.action!.route.startsWith(`${prefix}.`))) {
    throw new Error(`The action of module "${name}" points to route "${definition.action.route}", which belongs to neither it nor a module it requires.`);
  }
  for (const source of definition.dashboard ?? []) {
    if (!definition.permissions?.[source.permission]) {
      throw new Error(`Module "${name}" shows figures on the admin's home page to people with "${source.permission}", which isn't one of its permissions.`);
    }
  }
  const prefix = tablePrefix(name);
  for (const table of [...(definition.content ?? []).map((entry) => entry.table), ...(definition.stays ?? [])]) {
    if (!table.startsWith(prefix)) throw new Error(`Table "${table}" in module "${name}" must start with "${prefix}".`);
  }
  for (const step of definition.setup ?? []) {
    // Or the settings page, for something the owner decides there.
    if (step.route === "core.settings" && step.permission === "core.settings") continue;
    if (routes.get(step.route)?.area !== "admin" || !definition.permissions?.[step.permission]) {
      throw new Error(`The setup step "${step.label}" in module "${name}" needs one of the module's admin pages and permissions.`);
    }
  }
  for (const [id, editor] of Object.entries(definition.editors ?? {})) {
    if (!routes.has(id) || (routes.get(id)?.area ?? "site") !== "site") {
      throw new Error(`Module "${name}" says where "${id}" is changed, which isn't one of its pages on the site.`);
    }
    const isCore = editor.route.startsWith("core.") && editor.permission.startsWith("core.");
    if (!isCore && (routes.get(editor.route)?.area !== "admin" || !definition.permissions?.[editor.permission])) {
      throw new Error(`The editor of "${id}" in module "${name}" needs one of the module's admin pages and permissions, or core's.`);
    }
  }
  const links: readonly (AdminTab & Pick<AdminNavLink, "countPermission">)[] = [...(definition.adminNav ?? []), ...(definition.adminTabs ?? [])];
  for (const link of links) {
    const area = routes.get(link.route)?.area;
    if (area !== "admin" && area !== "staff") {
      throw new Error(`Admin link in module "${name}" points to route "${link.route}", which isn't one of the module's admin or staff pages.`);
    }
    const own = link.permission.startsWith(`${name}.`);
    if (own ? !definition.permissions?.[link.permission] : !link.permission.startsWith("core.")) {
      throw new Error(`Admin link "${link.route}" in module "${name}" needs permission "${link.permission}", which neither the module nor core defines.`);
    }
    if (link.countPermission && !definition.permissions?.[link.countPermission]) {
      throw new Error(`The number on admin link "${link.route}" in module "${name}" needs permission "${link.countPermission}", which the module doesn't define.`);
    }
  }
  return Object.freeze(definition);
}

/** The prefix a module's tables must use. E.g. "gift-cards" gives "gift_cards_". */
export function tablePrefix(moduleName: string): string {
  return `${moduleName.replaceAll("-", "_")}_`;
}
