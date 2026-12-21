// What every admin page's frame needs, worked out on the server.
import type { RouterContextProvider } from "react-router";
import { getTueely, requireStaff, type StaffMember } from "../server/index.js";

export interface AdminLink {
  readonly href: string;
  readonly label: string;
  readonly description: string | null;
  readonly count: number | null;
}

/** The links this person may see, with their counts. */
export async function adminLinks(context: Readonly<RouterContextProvider>, staff: StaffMember): Promise<AdminLink[]> {
  const { site, db } = getTueely(context);
  const visible = site.adminNav.filter((link) => staff.permissions.has(link.permission));
  return Promise.all(
    visible.map(async (link) => {
      let count: number | null = null;
      if (link.count) {
        try {
          count = await link.count(db);
        } catch (error) {
          // A count that fails mustn't take the admin down with it.
          console.error(`Admin count for "${link.route}" failed:`, error);
        }
      }
      return { href: link.href, label: site.t(link.label), description: link.description ? site.t(link.description) : null, count };
    }),
  );
}

/** For the admin frame's loader. */
export async function adminFrame(context: Readonly<RouterContextProvider>, request: Request) {
  const staff = await requireStaff(context, request);
  const { site } = getTueely(context);
  return {
    siteName: site.site.name,
    staff: { name: staff.name, role: site.t(`core.role.${staff.role}`) },
    links: await adminLinks(context, staff),
    home: site.href("core.admin"),
    signOut: site.href("core.signOut"),
    words: {
      admin: site.t("core.admin.title"),
      home: site.t("core.admin.home"),
      viewSite: site.t("core.admin.viewSite"),
      signOut: site.t("core.signOut"),
      menu: site.t("core.admin.menu"),
    },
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
