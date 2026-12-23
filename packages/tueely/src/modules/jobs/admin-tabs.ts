// The two halves of the jobs admin: the jobs, and who applied.
import type { ResolvedSite } from "../../core/index.js";

export function jobsTabs(site: ResolvedSite, active: "openings" | "applications", waiting: number, permissions: { has(permission: string): boolean }) {
  return [
    ...(permissions.has("jobs.edit") ? [{ label: site.t("jobs.admin.openings"), href: site.href("jobs.admin"), active: active === "openings" }] : []),
    ...(permissions.has("jobs.applications") ? [{ label: site.t("jobs.admin.applications"), href: site.href("jobs.applications"), active: active === "applications", count: waiting }] : []),
  ];
}
