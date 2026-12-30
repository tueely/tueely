/**
 * Where a page of the site is changed in the admin. Each module says it for
 * its own pages, in `editors`. Someone signed in who looks at a page goes
 * from it straight to its editor.
 */
import { matchRoutes } from "react-router";
import type { PageEditor, ResolvedSite } from "../core/index.js";
import type { TueelyServerContext } from "./context.js";

/** The editor of the page at an address, such as "/services/winter-camp", for someone with these permissions. Null when there's nothing to change there, and when they may not. */
export async function editorOf({ site, db }: Pick<TueelyServerContext, "site" | "db">, path: string, permissions: ReadonlySet<string>): Promise<string | null> {
  const pages = site.routes.filter((route) => route.area === "site").map((route) => ({ id: route.id, path: `/${route.resolvedPath}` }));
  const match = matchRoutes(pages, path)?.at(-1);
  const editor = match && editors(site).get(match.route.id);
  if (!match || !editor || !permissions.has(editor.permission) || !site.hasRoute(editor.route)) return null;
  if (!editor.find) return site.href(editor.route);
  const id = await editor.find(db, match.params as Readonly<Record<string, string>>);
  return id === null ? null : site.href(editor.route, { id });
}

/** Every page's editor, by the page's route ID. */
export function editors(site: ResolvedSite): ReadonlyMap<string, PageEditor> {
  return new Map(site.modules.flatMap((mod) => Object.entries(mod.editors ?? {})));
}
