// import { tueely } from "tueely/vite"
// Build time only: add tueely() to the plugins in a client's vite.config.ts.
import { sep } from "node:path";
import { searchForWorkspaceRoot, type Plugin } from "vite";
import { PACKAGE_ROOT } from "../node/package-root.js";

const SHARED = ["react", "react-dom", "react-router"];
const PACKAGE_FILES = `${PACKAGE_ROOT}dist${sep}`;

/**
 * Makes the package's pages and components build as part of the client site:
 *
 *   * one copy of React and React Router, even when tueely is linked to a
 *     local checkout that has its own node_modules;
 *   * tueely is never pre-bundled, so the Worker entry and the package's
 *     pages share one copy of tueely/server (two copies would lose the
 *     request context between them);
 *   * the package's pages keep the plain file path React Router knows them
 *     by, so their server code is stripped from the browser in dev too;
 *   * the dev server may read package files that sit outside the client folder.
 */
export function tueely(): Plugin[] {
  return [
    {
      name: "tueely",
      config(config) {
        return {
          resolve: { dedupe: SHARED },
          server: { fs: { allow: [searchForWorkspaceRoot(config.root ?? process.cwd()), PACKAGE_ROOT] } },
        };
      },
      configEnvironment() {
        return {
          resolve: { dedupe: SHARED },
          optimizeDeps: { exclude: ["tueely"] },
        };
      },
    },
    {
      // In dev, Vite adds ?v=<hash> to files it finds in node_modules. React
      // Router matches route modules by exact file path, so with the hash it
      // no longer sees an installed package page as a route and skips removing
      // its loader from the browser copy. Dropping the hash for route files
      // fixes that; nothing else is touched.
      name: "tueely:route-ids",
      enforce: "pre",
      async resolveId(source, importer, options) {
        const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
        if (!resolved || resolved.external || !resolved.id.startsWith(PACKAGE_FILES)) return resolved;
        if (!/[/\\]routes[/\\]/.test(resolved.id) || !resolved.id.includes("v=")) return resolved;
        const [file, query = ""] = resolved.id.split("?");
        const rest = query
          .split("&")
          .filter((part) => part && !part.startsWith("v="))
          .join("&");
        return { ...resolved, id: rest ? `${file}?${rest}` : `${file}` };
      },
    },
  ];
}
