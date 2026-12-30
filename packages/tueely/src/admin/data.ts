// What the admin's frame and home page need, worked out on the server.
import type { RouterContextProvider } from "react-router";
import {
  ADMIN_GROUPS,
  CORE_VOCABULARY,
  formatDate,
  localDate,
  localMinutes,
  readLook,
  siteLogo,
  TEST_SITE_ROUTE,
  type AdminGroup,
  type DashboardChart,
  type DashboardFigure,
  type DashboardList,
  type IconName,
} from "../core/index.js";
import { getTueely, isOpenSite, lastCopied, listTeam, publicName, requireStaff, testSide, type StaffMember } from "../server/index.js";
import { wordsFor, wordsUnder } from "./parts.js";

export interface AdminLink {
  readonly href: string;
  readonly label: string;
  readonly description: string | null;
  readonly group: AdminGroup;
  readonly icon: IconName | null;
  readonly count: number | null;
  /** What the count is of: "New orders". */
  readonly countLabel: string;
}

/** The links this person may see, with their counts. */
export async function adminLinks(context: Readonly<RouterContextProvider>, staff: StaffMember): Promise<AdminLink[]> {
  const { site, db } = getTueely(context);
  // In the order the day goes, which is also how the sidebar and the home page list them.
  const place = (group: AdminGroup | undefined) => ADMIN_GROUPS.indexOf(group ?? "sell");
  const visible = site.adminNav.filter((link) => staff.permissions.has(link.permission)).sort((a, b) => place(a.group) - place(b.group));
  return Promise.all(
    visible.map(async (link) => {
      let count: number | null = null;
      if (link.count && (!link.countPermission || staff.permissions.has(link.countPermission))) {
        try {
          count = await link.count(db);
        } catch (error) {
          // A count that fails mustn't take the admin down with it.
          console.error(`Admin count for "${link.route}" failed:`, error);
        }
      }
      const label = site.t(link.label);
      return {
        href: link.href,
        label,
        description: link.description ? site.t(link.description) : null,
        group: link.group ?? "sell",
        icon: link.icon ?? null,
        count,
        countLabel: link.countLabel ? site.t(link.countLabel) : label,
      };
    }),
  );
}

/** Words every admin page's parts use: the save button, the photo field, the editor. See useAdminWords. */
const SHARED = ["core.admin.backTo", "core.admin.save", "core.admin.saved", "core.admin.none", "core.admin.optional", "core.admin.leave", "core.admin.up", "core.admin.down", "core.admin.drag", "core.admin.show", "core.admin.remove", "core.admin.noAccessTitle", "core.admin.backHome", "core.notFound.title", "core.error.title", "core.error.text"] as const;

/** For the admin frame's loader. */
export async function adminFrame(context: Readonly<RouterContextProvider>, request: Request) {
  const staff = await requireStaff(context, request);
  const { site, settings } = getTueely(context);
  const [links, look] = await Promise.all([adminLinks(context, staff), settings.get<unknown>("core.look")]);
  return {
    siteName: site.site.name,
    logo: siteLogo(site.site, readLook(look)),
    // One's own address is always whole, also on a test site where others' are shortened.
    staff: { name: staff.name.includes("@") ? staff.email : staff.name, role: site.t(`core.role.${staff.role}`), href: site.href("core.you") },
    links,
    /** The same links, under headings, in the order the day goes. */
    groups: ADMIN_GROUPS.map((group) => ({ group, label: site.t(`core.group.${group}`), links: links.filter((link) => link.group === group) })).filter((group) => group.links.length > 0),
    home: site.href("core.admin"),
    /** On the test site: what says so beside the business's name. null on the real one. */
    testSite: site.env === "dev" ? site.t("core.testSite.badge") : null,
    signOut: site.href("core.signOut"),
    upload: site.href("core.upload"),
    uploadFile: site.href("core.uploadFile"),
    /** Where "Find a page" looks. */
    find: site.href("core.find"),
    /** Where <EditingLock> says a page is open. */
    editing: site.href("core.editing"),
    /** The Look page: left out of the menu on a site that doesn't draw the look. See useDrawsLook. */
    look: site.href("core.look"),
    shared: { ...wordsFor(site.t, SHARED), ...wordsUnder(site.t, CORE_VOCABULARY, "core.photo.", "core.file.", "core.editor.", "core.editing.") } as Readonly<Record<string, string>>,
    words: {
      admin: site.t("core.admin.title"),
      home: site.t("core.admin.home"),
      viewSite: site.t("core.admin.viewSite"),
      signOut: site.t("core.signOut"),
      menu: site.t("core.admin.menu"),
      close: site.t("core.nav.close"),
      skip: site.t("core.nav.skip"),
      find: site.t("core.admin.find"),
      findNone: site.t("core.admin.findNone"),
    },
  };
}

export type AdminFrameData = Awaited<ReturnType<typeof adminFrame>>;

export interface AdminHomeData {
  readonly figures: readonly DashboardFigure[];
  readonly charts: readonly DashboardChart[];
  readonly lists: readonly DashboardList[];
  /** What's left to do before the site is ready. Empty once it's all done. */
  readonly setup: readonly { readonly label: string; readonly href: string; readonly done: boolean }[];
}

/** What the features that are on have to show this person, for the admin's home page. */
export async function adminHome(context: Readonly<RouterContextProvider>, staff: StaffMember): Promise<AdminHomeData> {
  const tueely = getTueely(context);
  const { site, db } = tueely;
  const reader = { db, site, now: Date.now() };
  const parts = await Promise.all(
    site.modules.flatMap((mod) =>
      (mod.dashboard ?? [])
        .filter((source) => staff.permissions.has(source.permission))
        .map((source) =>
          source.load(reader).catch((error: unknown) => {
            // One feature's figures going missing mustn't take the page with them.
            console.error(`The ${mod.name} module's figures couldn't be read:`, error);
            return {};
          }),
        ),
    ),
  );
  const setup = await setupSteps(context, staff);
  return {
    figures: parts.flatMap((part) => ("figures" in part ? (part.figures ?? []) : [])),
    charts: parts.flatMap((part) => ("chart" in part && part.chart ? [part.chart] : [])),
    lists: parts.flatMap((part) => ("lists" in part ? (part.lists ?? []) : [])),
    setup: setup.every((step) => step.done) ? [] : setup,
  };
}

async function setupSteps(context: Readonly<RouterContextProvider>, staff: StaffMember): Promise<AdminHomeData["setup"]> {
  const tueely = getTueely(context);
  const { site, db, settings } = tueely;
  const reader = { db, site, now: Date.now() };
  const own = [
    { label: "core.setup.business", route: "core.business", permission: "core.business", done: async () => Boolean(site.site.contact?.phone || site.site.contact?.address || site.site.contact?.email) },
    { label: "core.setup.hours", route: "core.hours", permission: "core.hours", done: async () => site.openingHours !== null || Boolean(await settings.get("core.hours")) },
    { label: "core.setup.look", route: "core.look", permission: "core.look", done: async () => Boolean(site.site.logo) || Object.keys(readLook(await settings.get("core.look"))).length > 0 },
    // Anyone is an owner on an open test site.
    ...(isOpenSite(tueely) ? [] : [{ label: "core.setup.team", route: "core.team", permission: "core.team", done: async () => (await listTeam(tueely)).length > 1 }]),
  ];
  const ofModules = site.modules.flatMap((mod) => mod.setup ?? []);
  // On a new real site, the test site has most of the rest: that's the first thing to do, until something was taken over or written here.
  const isWritten = async () => (await lastCopied(tueely)).toReal !== null || (await Promise.all(ofModules.map((step) => step.done(reader)))).some(Boolean);
  const first = testSide(tueely) ? [{ label: "core.setup.testSite", route: TEST_SITE_ROUTE, permission: "core.testSite", done: isWritten }] : [];
  // The last thing before a site is there for everyone, on one that began out of sight. It's gone once it's done.
  const isHidden = site.env === "prod" && (await settings.get("core.showInSearch")) === false;
  const last = isHidden ? [{ label: "core.setup.showInSearch", route: "core.settings", permission: "core.settings", done: async () => false }] : [];
  const steps = [...first, ...own, ...ofModules, ...last].filter((step) => staff.permissions.has(step.permission));
  return Promise.all(
    steps.map(async (step) => ({
      label: site.t(step.label),
      href: site.href(step.route),
      done: await step.done(reader).catch((error: unknown) => {
        console.error(`Whether "${step.label}" is done couldn't be read:`, error);
        return true;
      }),
    })),
  );
}

/** "Good morning, Sam", by the business's clock, and today's date. */
export function adminGreeting(context: Readonly<RouterContextProvider>, staff: StaffMember): { readonly title: string; readonly date: string } {
  const { site } = getTueely(context);
  const now = new Date();
  const hour = Math.floor(localMinutes(now, site.site.timezone) / 60);
  const greeting = site.t(hour < 5 || hour >= 17 ? "core.dashboard.evening" : hour < 12 ? "core.dashboard.morning" : "core.dashboard.afternoon");
  // An address isn't a name.
  const name = publicName(staff.name).split(" ")[0];
  return { title: name ? site.t("core.dashboard.greeting", { greeting, name }) : greeting, date: formatDate(localDate(now, site.site.timezone), site.site.locale) };
}

/**
 * A long list in the admin, a page at a time: what to ask the database for,
 * and the links to the pages around it. They keep the rest of the address,
 * so a search stays a search.
 */
export function listPages(context: Readonly<RouterContextProvider>, request: Request, size: number) {
  const { site } = getTueely(context);
  const { searchParams } = new URL(request.url);
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(searchParams.get("page"))) || 1));
  const link = (to: number, label: string) => {
    const params = new URLSearchParams(searchParams);
    params.delete("page");
    if (to > 1) params.set("page", String(to));
    return { href: `?${params}`, label };
  };
  return {
    offset: (page - 1) * size,
    /** One more than a page holds, to know whether there's another. */
    limit: size + 1,
    /** The rows this page shows, with what Pager needs. */
    take: <T,>(rows: readonly T[]) => ({
      rows: rows.slice(0, size),
      pager: {
        previous: page > 1 ? link(page - 1, site.t("core.admin.newer")) : null,
        next: rows.length > size ? link(page + 1, site.t("core.admin.older")) : null,
        label: site.t("core.admin.page", { page }),
      },
    }),
  };
}

/** What a full-screen staff page's frame needs: the till, the driver's list. */
export function staffScreen(context: Readonly<RouterContextProvider>, staff: StaffMember) {
  const { site } = getTueely(context);
  return {
    siteName: site.site.name,
    staffName: staff.name,
    admin: site.href("core.admin"),
    signOut: site.href("core.signOut"),
    words: { admin: site.t("core.admin.title"), signOut: site.t("core.signOut") },
  };
}

export type StaffScreenData = ReturnType<typeof staffScreen>;
