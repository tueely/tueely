// Client's tueely.config.ts export. resolveSite(config) turns it into a ResolvedSite.
import { curlyApostrophes } from "./apostrophes.js";
import { withBusiness, type BusinessDetails, type SocialLink } from "./business.js";
import type { ContactInfo } from "./contact.js";
import {
  ADMIN_LAYOUT_FILE,
  ADMIN_PATH,
  CORE_ADMIN_NAV,
  CORE_PERMISSIONS,
  CORE_ROUTES,
  CORE_SETTINGS,
  CORE_VOCABULARY,
  MAIL_ROUTE,
  TEST_SITE_ROUTE,
} from "./core-module.js";
import { parseOpeningHours, type OpeningHours, type WeeklyHours } from "./hours.js";
import { LOGO_STYLES, PAGE_TOPS, type LogoStyle, type PageTops } from "./look.js";
import { isEmailAddress, type MailConfig, type ModuleMail } from "./mail.js";
import type { IconName } from "./icon-names.js";
import type { AdminNavLink, ModuleDefinition, ModuleRoute, NavPlace, RouteArea, SettingDefinition } from "./module.js";
import { ADJUSTABLE_ROLES, STAFF_ROLES, type AdjustableRole, type PermissionDefinition, type StaffRole } from "./permissions.js";
import type { PresetDefinition } from "./preset.js";
import type { SiteEnv } from "./stage.js";
import { manyOf, siteWords, type Names } from "./names.js";
import { createTranslator, RENAMED_WORDS, type Translate, type Vocabulary } from "./vocabulary.js";

export interface SiteInfo {
  /** The business name, shown in the header and page titles. */
  readonly name: string;
  readonly tagline?: string;
  /** One or two sentences about the business, for search results and link previews. */
  readonly description?: string;
  /** Path or URL of the logo, e.g. "/logo.svg" (files in the client's public/ folder). */
  readonly logo?: string;
  /** How it goes on the brand colour, as at the top of the home page: on a white "tile" (the default), all in "white", or "plain", just as it is. */
  readonly logoStyle?: LogoStyle;
  /** The logo has the business's name in it, so the name isn't written beside it. */
  readonly logoHasName?: boolean;
  /** The top of the menu, the contact page and the like: "painted" in the brand colour with the page's name on it like a sign (the default), or "plain". The owner can choose too. */
  readonly pageTops?: PageTops;
  /** Path or URL of the small picture in the browser's tab and on a home screen: square, best as SVG. Default: the logo. */
  readonly icon?: string;
  /** Picture shown when a link to the site is shared, e.g. "/og.jpg". 1200 × 630 pixels suits every app. */
  readonly image?: string;
  /** The address of the real site, e.g. "https://example.com". Links in the sitemap and in link previews use it. */
  readonly url?: string;
  /** The address of the test site, e.g. "https://test.example.com". Each of the two leads to the other. See docs/DEV-AND-PROD.md in tueely/tueely. */
  readonly testUrl?: string;
  /** Another address of the real site, e.g. "https://example.main.tuee.ly": to get it ready before `url` leads to it, and to reach it when something is wrong with that domain. Search engines leave it out. */
  readonly secondUrl?: string;
  /** BCP 47 locale, e.g. "en-CA". */
  readonly locale?: string;
  /** ISO 4217 code, e.g. "CAD". */
  readonly currency?: string;
  /** IANA zone, e.g. "America/Toronto". Opening hours are in this zone. */
  readonly timezone?: string;
  /** Address, phone and email. */
  readonly contact?: ContactInfo;
  /** Where else the business is online, for the footer: [{ label: "Instagram", href: "https://…" }]. */
  readonly links?: readonly SocialLink[];
  /** Opening hours, e.g. { tue: "11:30-14:30, 17:00-22:00", mon: "closed" }. A day left out is closed. */
  readonly hours?: OpeningHours;
  /** What search engines are told the business is: a schema.org type such as "Restaurant" or "Bakery". Default: the preset's, else "LocalBusiness". */
  readonly businessType?: string;
  /** The colour of the browser's bar on phones, and of the app when the site is added to a home screen, e.g. "#1d3f9a". */
  readonly themeColor?: string;
}

export interface NavLink {
  readonly href: string;
  readonly label: string;
  /** "footer" keeps it out of the menu at the top. Default "header". */
  readonly place?: NavPlace;
}

/**
 * The admin: the team, settings and every module's admin pages. Everybody
 * signs in to it with their own Google account, and the owner decides on the
 * team page who may do what. See docs/ADMIN.md in tueely/tueely.
 */
export interface AdminConfig {
  /**
   * Whether anyone with a Google account can try everything on the test
   * site, as an owner. Default true: nothing on it is real. With false only
   * the team gets in, as on the real site. The real site is never open.
   */
  readonly openTestSite?: boolean;
  /**
   * The roles this business uses, besides the owner: ["manager", "editor"].
   * Default: every role that one of its features has something for, so a
   * place that delivers nothing has no drivers.
   */
  readonly roles?: readonly AdjustableRole[];
}

/** What a client's `tueely.config.ts` exports. */
export interface SiteConfig {
  readonly site: SiteInfo;
  readonly preset?: PresetDefinition;
  readonly modules: readonly ModuleDefinition[];
  /**
   * What the business calls its things, one and many, as in the middle of a
   * sentence: { "catalog.item": ["book", "books"] }. Every text that mentions
   * them follows, on the site and in the admin.
   */
  readonly names?: Names;
  /** The site's own wording, which wins over the preset and module defaults. */
  readonly vocabulary?: Vocabulary;
  /** The site's own URL paths for module routes, which win over the preset's. */
  readonly paths?: Readonly<Record<string, string>>;
  /** The site's own defaults for settings, which win over the preset's. */
  readonly settings?: Readonly<Record<string, unknown>>;
  /** Replaces modules' built navigation. Receives default links so a site can reorder/drop/add to them. */
  readonly nav?: (defaults: readonly NavLink[]) => readonly NavLink[];
  /** Replaces the paths listed in /sitemap.xml. Receives the home page and every module page so a site can add its own pages. */
  readonly sitemap?: (defaults: readonly string[]) => readonly string[];
  /** Turns on the admin at /admin. Off by default: a site without it has no staff pages. */
  readonly admin?: boolean | AdminConfig;
  /**
   * Old addresses that should take people to new ones, such as the pages of
   * the site this one replaced: { "/reservations": "/book" }. Each answers
   * with a permanent redirect, keeping the query string. The new address can
   * be a path or a full URL.
   */
  readonly redirects?: Readonly<Record<string, string>>;
  /**
   * Turns on email: a notice to the business when something comes in, and
   * automatic replies the owner can switch on. Off by default. Needs a mail
   * service too: see docs/EMAIL.md in tueely/tueely.
   */
  readonly mail?: MailConfig;
}

export function defineConfig(config: SiteConfig): SiteConfig {
  return config;
}

export interface ResolvedRoute extends ModuleRoute {
  /** The module the route belongs to: its name and the package its files are in. "core" for the admin's own pages. */
  readonly module: Pick<ModuleDefinition, "name" | "package">;
  /** The final path, after preset and site renames, without a leading slash. */
  readonly resolvedPath: string;
  /** Where the page belongs. See RouteArea. */
  readonly area: RouteArea;
}

/** The admin, when the site has one. */
export interface ResolvedAdmin {
  /** "admin": every admin page is under /admin. */
  readonly path: string;
  /** Whether anyone with a Google account is an owner on the test site. */
  readonly openTestSite: boolean;
  /** The roles the config names, or null for those its features have something for. See ResolvedSite.roles. */
  readonly roles: readonly AdjustableRole[] | null;
  /** The admin's frame around its pages, from the tueely package. */
  readonly layoutFile: string;
}

/** A link in the admin, with its final address and wording. */
export interface ResolvedAdminLink extends AdminNavLink {
  /** The module that added it, or "core". */
  readonly module: string;
  readonly href: string;
}

/** An email, with the module that sends it. */
export interface ResolvedMail extends ModuleMail {
  readonly module: string;
}

/** A setting, with the module that defines it. */
export interface ResolvedSetting extends SettingDefinition {
  /** The module that defines it, or "core". */
  readonly module: string;
}

export type ResolvedSiteInfo = Required<Pick<SiteInfo, "name" | "locale" | "currency" | "timezone">> & SiteInfo;

export interface ResolvedSite {
  /** On the test site it has no `url`: links there go to wherever it was opened, on the web or on a developer's own computer. */
  readonly site: ResolvedSiteInfo;
  /** Which of the business's two sites this is. */
  readonly env: SiteEnv;
  /** The address of the other one: the real site's on the test site, and the test site's on the real one. null when there's only this one. */
  readonly otherUrl: string | null;
  /** Enabled modules, sorted so each comes after the modules it requires. */
  readonly modules: readonly ModuleDefinition[];
  /** Every page the enabled modules add, with final paths. */
  readonly routes: readonly ResolvedRoute[];
  /** The main navigation: module links, after the site's `nav` function. */
  readonly nav: readonly NavLink[];
  /** What visitors come to do, most important first: order, book. From the enabled modules. */
  readonly actions: readonly NavLink[];
  /** The same from only these modules, such as those with something to show already. */
  actionsOf(moduleNames: readonly string[]): readonly NavLink[];
  /** The schema.org type of the business: the site's, else the preset's, else "LocalBusiness". */
  readonly businessType: string;
  /** The preset's name, such as "restaurant". null without one. */
  readonly preset: string | null;
  /** The site's opening hours, checked and parsed. null when the config has none. */
  readonly openingHours: WeeklyHours | null;
  /** The paths /sitemap.xml lists, after the site's `sitemap` function. */
  readonly sitemapPaths: readonly string[];
  /** The admin, or null when the site config doesn't turn it on. */
  readonly admin: ResolvedAdmin | null;
  /** Old paths and where they go, from the config's redirects, without trailing slashes. */
  readonly redirects: ReadonlyMap<string, string>;
  /** Every permission staff can be given: core's and the enabled modules'. Empty without the admin. */
  readonly permissions: ReadonlyMap<string, PermissionDefinition>;
  /** The roles people on the team can have here, most trusted first. Empty without the admin. */
  readonly roles: readonly StaffRole[];
  /** Every setting: core's and the enabled modules', in module order. */
  readonly settings: ReadonlyMap<string, ResolvedSetting>;
  /** The admin's links: core's and the enabled modules'. Empty without the admin. */
  readonly adminNav: readonly ResolvedAdminLink[];
  /** Where the site's email comes from, or null when the site config doesn't turn email on. */
  readonly mail: MailConfig | null;
  /** Every email the enabled modules can send, by key, in module order. */
  readonly mails: ReadonlyMap<string, ResolvedMail>;
  /** Whether a module is enabled. `core` always is. */
  has(moduleName: string): boolean;
  /** Wording for a key, after module, preset and site layers. */
  readonly t: Translate;
  /**
   * The URL of a route, e.g. href("catalog.index") gives "/menu". Parameters
   * fill in the path: href("ordering.order", { token }) gives "/order/abc".
   */
  href(routeId: string, params?: Readonly<Record<string, string>>): string;
  /** Whether a route is enabled: its module is, and it's not an admin page on a site without the admin. */
  hasRoute(routeId: string): boolean;
  /**
   * Whether a link someone wrote, such as "/reservations" in an answer, goes
   * to a page of a feature that's switched off. Any other address is taken to
   * be there: a page of the site's own, a file, another site.
   */
  isOff(href: string): boolean;
  /** The default value of a setting, before any change the owner made in the admin. */
  settingDefault<T = unknown>(key: string): T | undefined;
  /** The site with every module in its config on. The same object when none is switched off. */
  readonly whole: ResolvedSite;
  /**
   * The site as it is with these modules switched off, as the owner does on
   * the Features page: no pages, links, settings or permissions of theirs,
   * nor of modules that can't work without them.
   */
  without(moduleNames: readonly string[]): ResolvedSite;
  /** The site with everything the owner changed in the admin: features off, and the business's details. */
  adjust(changes: { readonly off?: readonly string[]; readonly business?: BusinessDetails }): ResolvedSite;
}

/** Checks a site config and works out everything the package needs from it. `env` is which of the two sites it's for: siteEnv(env) in a Worker. */
export function resolveSite(config: SiteConfig, { env = "prod" }: { readonly env?: SiteEnv } = {}): ResolvedSite {
  return resolve(config, env, new Set(), null);
}

function resolve(config: SiteConfig, env: SiteEnv, off: ReadonlySet<string>, whole: ResolvedSite | null): ResolvedSite {
  const byName = new Map<string, ModuleDefinition>();
  for (const mod of config.modules) {
    if (byName.has(mod.name)) {
      throw new Error(`Module "${mod.name}" is listed twice in the site config.`);
    }
    if (!off.has(mod.name)) byName.set(mod.name, mod);
  }

  for (const mod of byName.values()) {
    for (const required of mod.requires ?? []) {
      if (required === "core") continue;
      if (!byName.has(required)) {
        throw new Error(`Module "${mod.name}" requires "${required}". Add ${required}() to the modules in the site config.`);
      }
    }
  }

  const modules = sortByRequires(byName).map((mod) => withIcon(mod, config.preset?.icons?.[mod.name]));
  checkNames(config);
  const admin = resolveAdmin(config.admin);

  const settings = new Map<string, ResolvedSetting>();
  for (const [key, definition] of Object.entries(CORE_SETTINGS)) settings.set(key, { ...definition, module: "core" });
  for (const mod of modules) {
    for (const [key, definition] of Object.entries(mod.settings ?? {})) settings.set(key, { ...definition, module: mod.name });
  }
  const settingDefaults: Record<string, unknown> = {};
  for (const [key, definition] of settings) settingDefaults[key] = definition.default;
  Object.assign(settingDefaults, config.preset?.settings, config.settings);

  const permissions = new Map<string, PermissionDefinition>();
  if (admin) {
    for (const [key, definition] of Object.entries(CORE_PERMISSIONS)) permissions.set(key, definition);
    for (const mod of modules) {
      for (const [key, definition] of Object.entries(mod.permissions ?? {})) {
        for (const role of definition.roles ?? []) {
          if (!ADJUSTABLE_ROLES.includes(role)) {
            throw new Error(`Permission "${key}" gives "${role}", which isn't a role. Roles: ${ADJUSTABLE_ROLES.join(", ")} (the owner has every permission).`);
          }
        }
        permissions.set(key, definition);
      }
    }
  }

  // A manager runs any place. The others are there when a feature has something for them to do.
  const useful = new Set<StaffRole>(["manager", ...[...permissions.values()].flatMap((permission) => permission.roles ?? [])]);
  const roles: readonly StaffRole[] = admin ? STAFF_ROLES.filter((role) => role === "owner" || (admin.roles ? admin.roles.includes(role) : useful.has(role))) : [];

  const t = createTranslator(
    siteWords([{ vocabulary: CORE_VOCABULARY }, ...modules, config.preset ?? {}, config]),
  );

  const paths: Record<string, string> = { ...config.preset?.paths, ...config.paths };
  const routes: ResolvedRoute[] = [];
  const byPath = new Map<string, string>();
  const sources: Array<{ module: Pick<ModuleDefinition, "name" | "package">; routes: readonly ModuleRoute[] }> = [
    ...(admin ? [{ module: { name: "core", package: "tueely" }, routes: CORE_ROUTES }] : []),
    ...modules.map((mod) => ({ module: mod, routes: mod.routes ?? [] })),
  ];
  for (const { module: mod, routes: own } of sources) {
    for (const route of own) {
      const area = route.area ?? "site";
      // Staff pages exist only on a site with the admin, and the Email page only on one that sends email.
      if (!admin && (area === "admin" || area === "staff")) continue;
      if (!config.mail && route.id === MAIL_ROUTE) continue;
      // The page between the two sites, when there are two.
      if (route.id === TEST_SITE_ROUTE && !(config.site.url && config.site.testUrl)) continue;
      const resolvedPath = trimSlashes(paths[route.id] ?? route.path);
      // The page reads its parameters by name: a new path must keep them all.
      if (pathParams(resolvedPath) !== pathParams(route.path)) {
        throw new Error(`The path for "${route.id}" must keep its parameters (${pathParams(route.path) || "none"}), as in "${route.path}", not "${resolvedPath}".`);
      }
      if (area === "admin" && resolvedPath !== ADMIN_PATH && !resolvedPath.startsWith(`${ADMIN_PATH}/`)) {
        throw new Error(`Route "${route.id}" is an admin page, so its path must start with "${ADMIN_PATH}/", not "${resolvedPath}".`);
      }
      const clash = byPath.get(resolvedPath);
      if (clash) {
        throw new Error(`Routes "${clash}" and "${route.id}" both use the path "/${resolvedPath}". Rename one in the site config's paths.`);
      }
      byPath.set(resolvedPath, route.id);
      routes.push({ ...route, module: { name: mod.name, package: mod.package }, resolvedPath, area });
    }
  }
  const routeById = new Map(routes.map((route) => [route.id, route]));

  const href = (routeId: string, params?: Readonly<Record<string, string>>) => {
    const route = routeById.get(routeId);
    if (!route) throw new Error(`No enabled module has a route "${routeId}".`);
    if (!params) return `/${route.resolvedPath}`;
    return `/${route.resolvedPath.replace(/:(\w+)/g, (match, name: string) => (name in params ? encodeURIComponent(params[name] ?? "") : match))}`;
  };

  const adminNav: ResolvedAdminLink[] = admin
    ? [
        ...modules.flatMap((mod) => (mod.adminNav ?? []).map((link) => ({ ...link, module: mod.name }))),
        ...CORE_ADMIN_NAV.map((link) => ({ ...link, module: "core" })),
      ]
        .filter((link) => routeById.has(link.route))
        .map((link) => ({ ...link, href: href(link.route) }))
    : [];

  const defaultNav: NavLink[] = modules.flatMap((mod) =>
    (mod.nav ?? []).filter((link) => routeById.has(link.route)).map((link) => ({ href: href(link.route), label: t(link.label), ...(link.place === "footer" ? { place: link.place } : {}) })),
  );

  const actionsOf = (names: readonly string[]): NavLink[] => {
    const offered = modules.flatMap(({ name, action }) => (action && names.includes(name) && routeById.has(action.route) ? [action] : []));
    const doing = offered.filter((action) => action.standIn === undefined);
    return (doing.length > 0 ? doing : [...offered].sort((a, b) => (a.standIn ?? 0) - (b.standIn ?? 0))).map((action) => ({ href: href(action.route), label: t(action.label) }));
  };

  const given: ResolvedSiteInfo = { locale: "en-CA", currency: "CAD", timezone: "America/Toronto", ...config.site };
  checkSiteInfo(given);
  const otherUrl = (env === "dev" ? given.url : given.testUrl) ?? null;
  // Its name stays as it's typed, because it may be registered like that.
  const { tagline, description } = given;
  const { url, ...info } = { ...given, ...(tagline ? { tagline: curlyApostrophes(tagline) } : {}), ...(description ? { description: curlyApostrophes(description) } : {}) };
  const site: ResolvedSiteInfo = env === "prod" && url ? { ...info, url } : info;

  const defaultSitemap = [
    "/",
    ...routes
      .filter((route) => route.area === "site" && !route.private && route.listed !== false && !/[:*]/.test(route.resolvedPath))
      .map((route) => `/${route.resolvedPath}`),
  ];
  const sitemapPaths = [...new Set(config.sitemap ? config.sitemap(defaultSitemap) : defaultSitemap)];
  for (const path of sitemapPaths) {
    if (!path.startsWith("/")) throw new Error(`Sitemap paths start with "/", like "/visit", not "${path}".`);
  }

  const redirects = resolveRedirects(config.redirects ?? {}, routes);
  if (config.mail && !isEmailAddress(config.mail.from)) throw new Error(`mail.from must be one email address, like "noreply@example.com", not "${config.mail.from}".`);

  // Each set of changes is worked out once, then kept until a few newer ones have come.
  const variants = new Map<string, ResolvedSite>();
  const adjust: ResolvedSite["adjust"] = ({ off: names = [], business = {} }) => {
    if (whole) return whole.adjust({ off: names, business });
    const gone = withDependents(config.modules, names);
    const info = withBusiness(config.site, business);
    if (gone.size === 0 && info === config.site) return resolved;
    const key = JSON.stringify([[...gone].sort(), info === config.site ? null : info]);
    let variant = variants.get(key);
    if (!variant) {
      variant = resolve(info === config.site ? config : { ...config, site: info }, env, gone, resolved);
      const [oldest] = variants.keys();
      if (variants.size >= 8 && oldest !== undefined) variants.delete(oldest);
      variants.set(key, variant);
    }
    return variant;
  };

  const resolved: ResolvedSite = Object.freeze({
    site,
    env,
    otherUrl,
    modules,
    routes,
    nav: config.nav ? config.nav(defaultNav) : defaultNav,
    actions: actionsOf(modules.map((mod) => mod.name)),
    actionsOf,
    businessType: site.businessType ?? config.preset?.businessType ?? "LocalBusiness",
    preset: config.preset?.name ?? null,
    openingHours: site.hours ? parseOpeningHours(site.hours) : null,
    sitemapPaths,
    admin,
    redirects,
    permissions,
    roles,
    settings,
    adminNav,
    mail: config.mail ?? null,
    mails: new Map(modules.flatMap((mod) => (mod.mails ?? []).map((mail) => [mail.key, { ...mail, module: mod.name }]))),
    has: (name: string) => name === "core" || byName.has(name),
    t,
    href,
    hasRoute: (routeId: string) => routeById.has(routeId),
    isOff: (href: string) => {
      const path = href.replace(/[?#].*$/, "");
      return whole !== null && isAt(path, whole.routes) && !isAt(path, routes);
    },
    settingDefault: <T>(key: string) => settingDefaults[key] as T | undefined,
    get whole() {
      return whole ?? resolved;
    },
    without: (names: readonly string[]) => adjust({ off: names }),
    adjust,
  });
  return resolved;
}

/** Whether a path is one of these pages': "/menu/mains" is "menu/:category"'s. One that starts with a parameter is left out, because any path would be its. */
function isAt(path: string, routes: readonly ResolvedRoute[]): boolean {
  const parts = trimSlashes(path).split("/");
  return routes.some(({ resolvedPath }) => {
    const own = resolvedPath.split("/");
    if (!path.startsWith("/") || /^([:*]|$)/.test(resolvedPath)) return false;
    return own.at(-1) === "*" ? own.slice(0, -1).every((part, index) => part === parts[index]) : own.length === parts.length && own.every((part, index) => part.startsWith(":") || part === parts[index]);
  });
}

/**
 * The keys in a site's own words, addresses and settings that none of its
 * features has, each with the part of the config it's in. They do nothing, so
 * they're most often a typing mistake. It isn't an error, because a feature
 * can stop having a word, and a site shouldn't stop for that.
 */
export function unusedKeys({ modules, vocabulary = {}, paths = {}, settings = {} }: SiteConfig): string[] {
  const names = modules.flatMap((mod) => Object.keys(mod.names ?? {}));
  const known = {
    vocabulary: new Set([CORE_VOCABULARY, RENAMED_WORDS, ...modules.map((mod) => mod.vocabulary ?? {})].flatMap((words) => Object.keys(words)).concat(names, names.map(manyOf))),
    paths: new Set([CORE_ROUTES, ...modules.map((mod) => mod.routes ?? [])].flatMap((routes) => routes.map((route) => route.id))),
    settings: new Set([CORE_SETTINGS, ...modules.map((mod) => mod.settings ?? {})].flatMap((own) => Object.keys(own))),
  };
  return Object.entries({ vocabulary, paths, settings }).flatMap(([part, own]) =>
    Object.keys(own)
      .filter((key) => !known[part as keyof typeof known].has(key))
      .map((key) => `${part}: "${key}"`),
  );
}

/** Checks that each name the site gives is one of its features', and has a word for one and for many. */
function checkNames({ modules, names = {} }: SiteConfig): void {
  const known = new Set(modules.flatMap((mod) => Object.keys(mod.names ?? {})));
  for (const [key, name] of Object.entries(names)) {
    if (!known.has(key)) throw new Error(`Nothing here is called "${key}". What can be named: ${[...known].sort().join(", ") || "nothing, with these features"}.`);
    if (!Array.isArray(name) || name.length !== 2 || !name.every((word) => typeof word === "string" && word.trim() !== "")) {
      throw new Error(`Give "${key}" a word for one and a word for many, like ["dish", "dishes"].`);
    }
  }
}

/** The named modules that are in the config, with every module that requires one of them. */
function withDependents(modules: readonly ModuleDefinition[], names: readonly string[]): Set<string> {
  const gone = new Set(modules.map((mod) => mod.name).filter((name) => names.includes(name)));
  for (let size = -1; size !== gone.size; ) {
    size = gone.size;
    for (const mod of modules) if (mod.requires?.some((required) => gone.has(required))) gone.add(mod.name);
  }
  return gone;
}

/** Checks the config's redirects: each from a path to a path or full URL, and none from a page the site has. */
function resolveRedirects(redirects: Readonly<Record<string, string>>, routes: readonly ResolvedRoute[]): ReadonlyMap<string, string> {
  const resolved = new Map<string, string>();
  const taken = new Set(["/", ...routes.map((route) => `/${route.resolvedPath}`)]);
  for (const [from, to] of Object.entries(redirects)) {
    if (!/^\/[^?#\s]*$/.test(from)) throw new Error(`Redirects go from a path like "/reservations", not "${from}".`);
    if (!/^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/i.test(to)) throw new Error(`The redirect for "${from}" goes to a path like "/book" or a full URL, not "${to}".`);
    const path = from.length > 1 ? from.replace(/\/+$/, "") : from;
    if (taken.has(path)) throw new Error(`The redirect for "${from}" would hide the site's own page there.`);
    if (resolved.has(path)) throw new Error(`"${from}" is redirected twice.`);
    resolved.set(path, to);
  }
  return resolved;
}

function resolveAdmin(admin: SiteConfig["admin"]): ResolvedAdmin | null {
  if (!admin) return null;
  const options: AdminConfig = admin === true ? {} : admin;
  // Sites from before 0.5 chose between ways to sign in.
  for (const gone of ["signIn", "codeRole"]) {
    if (gone in options) throw new Error(`admin.${gone} is gone: everybody signs in with Google now. Take it out of the site config, or write admin: true. See docs/ADMIN.md.`);
  }
  for (const role of options.roles ?? []) {
    if (!ADJUSTABLE_ROLES.includes(role)) throw new Error(`admin.roles takes ${ADJUSTABLE_ROLES.join(", ")}, not "${role}". There's always an owner.`);
  }
  return Object.freeze({ path: ADMIN_PATH, openTestSite: options.openTestSite ?? true, roles: options.roles ? Object.freeze([...options.roles]) : null, layoutFile: ADMIN_LAYOUT_FILE });
}

// Mistakes here would otherwise show up as wrong hours or broken links on
// the live site. tueelyRoutes(config) resolves the config during the build,
// so they stop the build instead.
function checkSiteInfo(site: ResolvedSiteInfo): void {
  try {
    new Intl.DateTimeFormat("en", { timeZone: site.timezone });
  } catch {
    throw new Error(`site.timezone must be an IANA time zone such as "America/Toronto", not "${site.timezone}".`);
  }
  if (site.url !== undefined && !isWebAddress(site.url)) {
    throw new Error(`site.url must be the full address the site is served at, like "https://example.com", not "${site.url}".`);
  }
  if (site.testUrl !== undefined && !isWebAddress(site.testUrl)) {
    throw new Error(`site.testUrl must be the full address of the test site, like "https://test.example.com", not "${site.testUrl}".`);
  }
  if (site.url !== undefined && site.testUrl !== undefined && new URL(site.url).host === new URL(site.testUrl).host) {
    throw new Error(`site.url and site.testUrl are two sites, so they need two addresses, not "${site.url}" for both. A site that's only for testing has testUrl alone.`);
  }
  if (site.secondUrl !== undefined) {
    if (!isWebAddress(site.secondUrl)) throw new Error(`site.secondUrl must be a full address, like "https://example.main.tuee.ly", not "${site.secondUrl}".`);
    if (site.url === undefined) throw new Error("site.secondUrl is a second address for the real site, so it needs the first one too: site.url.");
    const bare = (address: string | undefined) => address && new URL(address).host.replace(/^www\./, "");
    if ([site.url, site.testUrl].some((address) => bare(address) === bare(site.secondUrl))) throw new Error(`site.secondUrl has to be another address than site.url and site.testUrl, not "${site.secondUrl}".`);
  }
  if (site.businessType !== undefined && !/^[A-Z][A-Za-z]+$/.test(site.businessType)) {
    throw new Error(`site.businessType must be a schema.org type such as "Restaurant", "Bakery" or "Store", not "${site.businessType}".`);
  }
  if (site.logoStyle !== undefined && !LOGO_STYLES.includes(site.logoStyle)) {
    throw new Error(`site.logoStyle must be one of ${LOGO_STYLES.map((style) => `"${style}"`).join(", ")}, not "${site.logoStyle}".`);
  }
  if (site.pageTops !== undefined && !PAGE_TOPS.includes(site.pageTops)) {
    throw new Error(`site.pageTops must be "painted" or "plain", not "${site.pageTops}".`);
  }
  if (site.themeColor !== undefined && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(site.themeColor)) {
    throw new Error(`site.themeColor must be a colour like "#1d3f9a", not "${site.themeColor}".`);
  }
}

function isWebAddress(text: string): boolean {
  try {
    const { protocol, hostname } = new URL(text);
    return (protocol === "https:" || protocol === "http:") && hostname !== "";
  } catch {
    return false;
  }
}

/** A path's parameters, sorted: "item/:item" gives ":item". */
function pathParams(path: string): string {
  return [...path.matchAll(/:\w+|\*/g)].map((match) => match[0]).sort().join(", ");
}

function trimSlashes(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

/** A module with another icon, wherever its own would show. */
function withIcon(mod: ModuleDefinition, icon: IconName | undefined): ModuleDefinition {
  return icon ? { ...mod, icon, adminNav: (mod.adminNav ?? []).map((link) => (link.icon === mod.icon ? { ...link, icon } : link)) } : mod;
}

function sortByRequires(byName: ReadonlyMap<string, ModuleDefinition>): ModuleDefinition[] {
  const sorted: ModuleDefinition[] = [];
  const state = new Map<string, "visiting" | "done">();

  const visit = (mod: ModuleDefinition, path: readonly string[]) => {
    const seen = state.get(mod.name);
    if (seen === "done") return;
    if (seen === "visiting") {
      throw new Error(`Modules require each other in a loop: ${[...path, mod.name].join(" → ")}.`);
    }
    state.set(mod.name, "visiting");
    for (const required of mod.requires ?? []) {
      const dependency = byName.get(required);
      if (dependency) visit(dependency, [...path, mod.name]);
    }
    state.set(mod.name, "done");
    sorted.push(mod);
  };

  for (const mod of byName.values()) visit(mod, []);
  return sorted;
}
