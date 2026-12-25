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
} from "./core-module.js";
import { parseOpeningHours, type OpeningHours, type WeeklyHours } from "./hours.js";
import { LOGO_STYLES, PAGE_TOPS, type LogoStyle, type PageTops } from "./look.js";
import { isEmailAddress, type MailConfig, type ModuleMail } from "./mail.js";
import type { IconName } from "./icon-names.js";
import type { AdminNavLink, ModuleDefinition, ModuleRoute, NavPlace, RouteArea, SettingDefinition } from "./module.js";
import { ADJUSTABLE_ROLES, type AdjustableRole, type PermissionDefinition } from "./permissions.js";
import type { PresetDefinition } from "./preset.js";
import { createTranslator, mergeVocabulary, type Translate, type Vocabulary } from "./vocabulary.js";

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
  /** The address the site is served at, e.g. "https://example.com". Links in the sitemap and in link previews use it. */
  readonly url?: string;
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

/** Ways staff sign in to the admin. See docs/ADMIN.md in tueely/tueely for the secrets each one needs. */
export type SignInMethod = "google" | "code" | "pin";

export const SIGN_IN_METHODS: readonly SignInMethod[] = Object.freeze(["google", "code", "pin"]);

/** The admin: staff sign-in, the team, settings and every module's admin pages. */
export interface AdminConfig {
  /**
   * How staff sign in. Default ["google", "code"].
   *   google  with the Google account the owner added them by;
   *   code    with one shared access code, for quick access without accounts;
   *   pin     with a personal PIN, for a till where people take turns.
   */
  readonly signIn?: readonly SignInMethod[];
  /** The role someone signed in with the access code gets. Default "manager". */
  readonly codeRole?: AdjustableRole;
}

/** What a client's `tueely.config.ts` exports. */
export interface SiteConfig {
  readonly site: SiteInfo;
  readonly preset?: PresetDefinition;
  readonly modules: readonly ModuleDefinition[];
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
  /** Turns on the admin at /admin, with staff sign-in. Off by default: a site without it has no staff pages. */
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
  readonly signIn: readonly SignInMethod[];
  readonly codeRole: AdjustableRole;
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
  readonly site: ResolvedSiteInfo;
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

/** Checks a site config and works out everything the package needs from it. */
export function resolveSite(config: SiteConfig): ResolvedSite {
  return resolve(config, new Set(), null);
}

function resolve(config: SiteConfig, off: ReadonlySet<string>, whole: ResolvedSite | null): ResolvedSite {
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

  const t = createTranslator(
    mergeVocabulary(CORE_VOCABULARY, ...modules.map((mod) => mod.vocabulary), config.preset?.vocabulary, config.vocabulary),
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

  const given = { locale: "en-CA", currency: "CAD", timezone: "America/Toronto", ...config.site };
  checkSiteInfo(given);
  // Its name stays as it's typed, because it may be registered like that.
  const { tagline, description } = given;
  const site = { ...given, ...(tagline ? { tagline: curlyApostrophes(tagline) } : {}), ...(description ? { description: curlyApostrophes(description) } : {}) };

  const defaultSitemap = [
    "/",
    ...routes
      .filter((route) => route.area === "site" && !route.private && !/[:*]/.test(route.resolvedPath))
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
      variant = resolve(info === config.site ? config : { ...config, site: info }, gone, resolved);
      const [oldest] = variants.keys();
      if (variants.size >= 8 && oldest !== undefined) variants.delete(oldest);
      variants.set(key, variant);
    }
    return variant;
  };

  const resolved: ResolvedSite = Object.freeze({
    site,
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
  const signIn: SignInMethod[] = [...new Set<SignInMethod>(options.signIn ?? ["google", "code"])];
  if (signIn.length === 0) throw new Error("admin.signIn needs at least one way to sign in: google, code or pin.");
  for (const method of signIn) {
    if (!SIGN_IN_METHODS.includes(method)) throw new Error(`admin.signIn takes ${SIGN_IN_METHODS.join(", ")}, not "${method}".`);
  }
  const codeRole = options.codeRole ?? "manager";
  if (!ADJUSTABLE_ROLES.includes(codeRole)) {
    throw new Error(`admin.codeRole must be ${ADJUSTABLE_ROLES.join(", ")}, not "${codeRole}". The access code never signs in as the owner.`);
  }
  return Object.freeze({ path: ADMIN_PATH, signIn: Object.freeze(signIn), codeRole, layoutFile: ADMIN_LAYOUT_FILE });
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
