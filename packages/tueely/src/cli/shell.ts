// The part of a client's site that's the same for every client: the app that
// passes on the package's pages, how it's built, and where it runs on
// Cloudflare. The `tueely` command writes it before it runs anything, so a
// client's folder holds only what's its own: its settings, its look, its
// photos and its migrations.
//
// Each of the client's two sites gets a folder of its own under .tueely/,
// so both can be built, and run on one computer, side by side.
import { dateFormat, type SiteConfig, type SiteEnv } from "../core/index.js";

/** Everything the command writes or keeps for a client, in its folder. Git ignores it by itself. */
export const SHELL_FOLDER = ".tueely";
/** The databases and files of both sites on this computer. Deleting it starts them over. */
export const LOCAL_STATE = `${SHELL_FOLDER}/state`;
export const shellFolder = (env: SiteEnv): string => `${SHELL_FOLDER}/${env}`;

/** What the Workers runtime does as of this day. Raised with the package, once its tests pass on a newer one. */
const COMPATIBILITY_DATE = "2026-12-01";

/** What a client's Workers, databases and storage are called on Cloudflare: "tueely-lantern" for the test site, "tueely-lantern-prod" for the real one. */
export const cloudflareName = (client: string, env: SiteEnv): string => `tueely-${client}${env === "prod" ? "-prod" : ""}`;

/** The addresses of a site: example.com comes with www.example.com, which leads to it. */
export function addressesOf(url: string | undefined): string[] {
  if (!url) return [];
  const { host } = new URL(url);
  if (host.startsWith("www.")) return [host, host.slice(4)];
  return host.split(".").length === 2 ? [host, `www.${host}`] : [host];
}

/** Cloudflare's names for parts of the world, by how far their usual time is from UTC, in hours. */
const PLACES: readonly (readonly [upTo: number, place: string])[] = [[-7, "wnam"], [-2, "enam"], [1, "weur"], [4.5, "eeur"], [9.5, "apac"], [Infinity, "oc"]];

/**
 * The part of the world to keep a business's database and files in, from
 * its time zone: near the people it's for. Cloudflare's own choice is near
 * whoever happens to put it online, and it can't be moved afterwards.
 */
export function placeFor(timezone: string): string {
  if (timezone.startsWith("Australia/")) return "oc";
  const hours = [0, 6].map((month) => {
    const name = dateFormat("en", { timeZone: timezone, timeZoneName: "longOffset" }).formatToParts(Date.UTC(2026, month, 1)).find(({ type }) => type === "timeZoneName")?.value;
    const [, sign, hour, minute] = /([+-])(\d\d):(\d\d)/.exec(name ?? "") ?? [];
    return hour ? (sign === "-" ? -1 : 1) * (Number(hour) + Number(minute) / 60) : 0;
  });
  // The lower one is without summer time, north and south.
  return PLACES.find(([upTo]) => Math.min(...hours) <= upTo)![1];
}

export interface ShellInput {
  /** The client's short name: "lantern". */
  readonly client: string;
  readonly config: SiteConfig;
  readonly env: SiteEnv;
  /** Whether the site goes to the address in its config. Otherwise it's at its second one or, without that, at one that Cloudflare gives it. Default true. */
  readonly hasAddress?: boolean;
  /** The client's folder, with forward slashes. */
  readonly root: string;
  /** Its config's file name, such as "tueely.config.ts". */
  readonly configFile: string;
  /** Whether it has a theme.css of its own. */
  readonly hasTheme: boolean;
  /** What's in its .dev.vars, or .dev.vars.prod for the real site: its secrets on this computer. */
  readonly devVars: string;
}

/** Where a site runs, as wrangler and Cloudflare's Vite plugin read it. The database and the storage are found by name, or made by the first deploy. */
export function workerConfig({ client, config, env, hasAddress = true }: Pick<ShellInput, "client" | "config" | "env" | "hasAddress">): Record<string, unknown> {
  const name = cloudflareName(client, env);
  const addresses = [...(hasAddress ? addressesOf(env === "prod" ? config.site.url : config.site.testUrl) : []), ...(env === "prod" ? addressesOf(config.site.secondUrl) : [])];
  // The real site can reach the test site, to copy between them. The test site can't reach the real one.
  const reachesTest = env === "prod" && config.site.testUrl !== undefined;
  const test = cloudflareName(client, "dev");
  // Without an id, a database on this computer would be named after its binding, and both sites have a "DB".
  const database = (binding: string, database_name: string) => ({ binding, database_name, preview_database_id: database_name, migrations_dir: "../../migrations" });
  return {
    name,
    main: "worker.ts",
    compatibility_date: COMPATIBILITY_DATE,
    compatibility_flags: ["nodejs_compat"],
    observability: { enabled: true },
    // Near the database when that's quicker: a page asks it a few things one after another.
    placement: { mode: "smart" },
    upload_source_maps: true,
    vars: { SITE_ENV: env },
    ...(addresses.length > 0 ? { routes: addresses.map((pattern) => ({ pattern, custom_domain: true })) } : {}),
    d1_databases: [database("DB", name), ...(reachesTest ? [database("TEST_DB", test)] : [])],
    r2_buckets: [{ binding: "MEDIA", bucket_name: name }, ...(reachesTest ? [{ binding: "TEST_MEDIA", bucket_name: test }] : [])],
    ...(config.mail ? { send_email: [{ name: "EMAIL" }] } : {}),
  };
}

const NOTE = "Written by the tueely command each time it runs: a change here is lost.";

/** The files of one site's folder, by path. */
export function shellFiles(input: ShellInput): Readonly<Record<string, string>> {
  const { root, configFile, hasTheme, devVars } = input;
  const config = JSON.stringify(`../../${configFile}`);
  const fromApp = JSON.stringify(`../../../${configFile}`);
  const theme = JSON.stringify(hasTheme ? "../../../theme.css" : "./theme.css");
  const app = JSON.stringify(`${root}/${shellFolder(input.env)}/app`);
  return {
    "wrangler.json": `${JSON.stringify(workerConfig(input), null, 2)}\n`,
    "worker.ts": `// ${NOTE}
import { createTueelyHandler } from "tueely/server";
import config from ${config};

export default createTueelyHandler({
  config,
  build: () => import("virtual:react-router/server-build"),
  mode: import.meta.env.MODE,
});
`,
    "app/root.tsx": `// ${NOTE}
import ${theme};

export { default, ErrorBoundary, Layout, meta } from "tueely/site";
export { loader } from "tueely/site/server";
`,
    "app/theme.css": `/* ${NOTE} A theme.css in the client's folder is used in its place. */
@import "tailwindcss";
@import "tueely/theme.css";
@import "tueely/themes/marigold.css";
`,
    "app/entry.server.tsx": `// ${NOTE}
export { default } from "tueely/site/entry-server";
`,
    "app/routes.ts": `// ${NOTE}
import { tueelyRoutes } from "tueely/routes";
import config from ${fromApp};

export default tueelyRoutes(config, { root: ${JSON.stringify(root)}, app: ${app} });
`,
    "react-router.config.ts": `// ${NOTE}
export default { ssr: true };
`,
    "vite.config.ts": `// ${NOTE}
import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { tueely } from "tueely/vite";
// The server starts again when it changes, because it decides which pages there are.
import ${config};

export default {
  publicDir: "../../public",
  plugins: [
    // No port for a debugger: the test site and the real one, started together, would ask for the same one.
    cloudflare({ viteEnvironment: { name: "ssr" }, persistState: { path: "../state" }, inspectorPort: false }),
    tailwindcss(),
    tueely(),
    reactRouter(),
  ],
};
`,
    // Without Google's secrets, something stands in for it on this computer.
    ".dev.vars": /^\s*LOCAL_SIGN_IN\s*=/m.test(devVars) ? devVars : `${[devVars.trimEnd(), "LOCAL_SIGN_IN=yes"].filter(Boolean).join("\n")}\n`,
  };
}
