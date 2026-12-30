// tueely new: a client's folder, with only what's the client's own in it.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { FEATURE_NAMES, isFeature, type FeatureName } from "../features/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { addressesOf, cloudflareName } from "./shell.js";

/** What each kind of business starts with, in the order of its menu. The rest waits on the Features page. */
const STARTS_WITH: Readonly<Record<string, readonly FeatureName[]>> = {
  restaurant: ["catalog", "ordering", "bookings", "gallery", "reviews", "enquiries", "insights", "website"],
  retail: ["catalog", "ordering", "gallery", "reviews", "enquiries", "insights", "website"],
  appointments: ["services", "bookings", "gallery", "reviews", "enquiries", "insights", "website"],
  school: ["services", "channels", "blog", "forms", "giving", "enquiries", "newsletter", "insights", "website"],
};

export interface NewClient {
  readonly id: string;
  /** How its package.json names it: "@fleet/lantern", or only "lantern". */
  readonly packageName: string;
  readonly name: string;
  readonly url: string | null;
  readonly testUrl: string | null;
  readonly secondUrl: string | null;
  readonly preset: string;
  readonly look: string;
  readonly features: readonly FeatureName[];
}

const looks = () =>
  readdirSync(join(PACKAGE_ROOT, "themes"))
    .filter((file) => file.endsWith(".css"))
    .map((file) => file.slice(0, -4));

/** Checks what was typed. Everything's looked at before anything is written, so a mistake leaves no half-made folder. */
export function readNewClient(id: string | undefined, options: Readonly<Record<string, unknown>>, packageName = id ?? ""): NewClient {
  const text = (name: string) => (typeof options[name] === "string" ? (options[name] as string).trim() : "");
  const name = text("name");
  if (!id || !/^[a-z][a-z0-9-]{0,40}$/.test(id) || !name) {
    throw new Error('Usage: tueely new lantern --name "Lantern" [--url https://lantern.example] [--test-url https://lantern.tuee.ly] [--preset restaurant]\nThe first word names the folder, the Workers and the databases: small letters, digits and hyphens.');
  }
  const oneOf = (what: string, value: string, known: readonly string[]) => {
    if (!known.includes(value)) throw new Error(`There's no ${what} called "${value}". There's: ${known.join(", ")}.`);
    return value;
  };
  const address = (option: string) => {
    const typed = text(option);
    if (!typed) return null;
    const url = URL.parse(/^https?:\/\//.test(typed) ? typed : `https://${typed}`);
    if (!url || !url.host.includes(".")) throw new Error(`--${option} "${typed}" isn't an address, like https://lantern.example.`);
    return url.origin;
  };
  const preset = oneOf("preset", text("preset") || "restaurant", Object.keys(STARTS_WITH));
  const features = text("features")
    .split(",")
    .map((feature) => feature.trim())
    .filter(Boolean);
  for (const feature of features) oneOf("feature", feature, FEATURE_NAMES);
  return { id, packageName, name, url: address("url"), testUrl: address("test-url"), secondUrl: address("second-url"), preset, look: oneOf("look", text("look") || "marigold", looks()), features: features.length > 0 ? features.filter(isFeature) : STARTS_WITH[preset]! };
}

/** The files of a client's folder, by path. */
export function clientFiles(client: NewClient, { version, packages }: { readonly version: string; readonly packages: Readonly<Record<string, string>> }): Readonly<Record<string, string>> {
  const { id, name, url, testUrl, secondUrl, preset, look, features } = client;
  const quoted = (value: string) => JSON.stringify(value);
  const colour = /--color-primary: (#[0-9a-f]{6});/i.exec(readFileSync(join(PACKAGE_ROOT, "themes", `${look}.css`), "utf8"))?.[1] ?? "";
  const site = (address: string | null, missing: string) => (address ? `${address} (Worker, database and storage: \`${missing}\`)` : "no address yet");
  return {
    "package.json": `${JSON.stringify(
      {
        name: client.packageName,
        private: true,
        type: "module",
        scripts: { dev: "tueely dev" },
        // The package takes any later version of some. A new site starts within the ones it was tested with.
        dependencies: Object.fromEntries(
          Object.entries({ ...packages, tueely: version })
            .map(([name, range]) => [name, range.replace(/^>=/, "^")] as const)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        ),
      },
      null,
      2,
    )}\n`,
    "tueely.config.ts": `/*
 * tueely.config.ts: what this business is, and what things are called on its
 * site. With theme.css (how it looks), it's all there is to change here:
 * every page and the admin come from the tueely package.
 *
 * What the owner writes (pages, posts, photos, opening hours) isn't here
 * either. It's in the database, and changes in the admin.
 */
import { defineConfig } from "tueely";
import { everyFeature } from "tueely/features";
import { ${preset} } from "tueely/presets";

export default defineConfig({
  // The business. What the owner saves in the admin wins over this.
  site: {
    name: ${quoted(name)},
    // tagline: "A few words about it",
    // description: "One or two sentences, for the foot of the page and search results.",

    // Its two sites. The real one is for everybody. The test one is to try things on, with a database of its own.
    ${url ? `url: ${quoted(url)},` : '// url: "https://their-domain.example",'}
    ${testUrl ? `testUrl: ${quoted(testUrl)},` : '// testUrl: "https://test.their-domain.example",'}
    // Another address of the real one: to get it ready before theirs leads to it.
    ${secondUrl ? `secondUrl: ${quoted(secondUrl)},` : '// secondUrl: "https://their-name.main.example",'}

    // In public/. Until there is one, the name is set in the site's own type.
    // logo: "/logo.svg",
    // Shown when a link to the site is shared: 1200 × 630.
    // image: "/og.jpg",
    // The browser's bar on phones. Their brand colour suits it.
    themeColor: ${quoted(colour)},
    locale: "en-CA",
    currency: "CAD",
    timezone: "America/Toronto",
    // contact: {
    //   phone: "+1 416 555 0100",
    //   email: "hello@their-domain.example",
    //   address: { street: "", city: "", region: "ON", postalCode: "", country: "CA" },
    // },
    // links: [{ label: "Instagram", href: "https://..." }],
    // hours: { mon: "closed", tue: "11:30-14:30, 17:00-22:00" }, // a day left out is closed
  },

  // The words and addresses for a kind of business: restaurant(), retail(), appointments() or school().
  preset: ${preset}(),

  // Every feature is there for the owner to switch on, on the Features page of
  // the admin. These are on to begin with, in the order of the site's menu.
  modules: everyFeature({
    on: [${features.map(quoted).join(", ")}],
  }),

  admin: true,

  // Email, from an address on a domain that's set up for it: docs/EMAIL.md in tueely/tueely.
  // mail: { from: "noreply@their-domain.example" },

  // What the settings start as, until the owner changes them.
  // settings: { "core.announcement": "Closed on Monday." },

  // What its things are called, one and many. Every page, message and part of the admin that names one follows.
  // names: { "catalog.item": ["book", "books"], "events.event": ["open day", "open days"] },
  // Any other of the site's words, by its key: docs/FEATURES.md in tueely/tueely says where they are.
  // vocabulary: { "catalog.title": "Our books" },

  // Old addresses that take people to new ones.
  // redirects: { "/old-page.html": "/new-page" },
});
`,
    "theme.css": `/*
 * theme.css: how this site looks. Change colours, corners and type here.
 *
 * The design itself (every page, component and layout) comes from the tueely
 * package. The owner can change most of this without a developer: in the
 * admin, on the Look page. What's chosen there wins over this file.
 */

@import "tailwindcss";
@import "tueely/theme.css";

/* 1. A look: ${looks().join(", ")}. */
@import "tueely/themes/${look}.css";

/* 2. Or any part of it. Take a line out of the comment to use it. Every name is explained in the package's theme.css. */
@theme {
  /* The brand colour: the sign, buttons, highlights. And the text on it. */
  /* --color-primary: #1f5fd6; */
  /* --color-primary-foreground: #ffffff; */

  /* The sign alone, when it should be another colour than the buttons. */
  /* --color-sign: #cfe4f7; */
  /* --color-sign-foreground: #101d2e; */

  /* Links in text. Darker than the brand colour if that one is pale. */
  /* --color-link: #1b54bf; */

  /* The dark blocks: the foot of the page, the admin's sidebar. */
  /* --color-ink: #0f2138; */
  /* --color-ink-foreground: #eef5ff; */

  /* Corners: 0 for square ones, 1.5rem for very round. */
  /* --radius-card: 0.75rem; */
  /* --radius-photo: 0.75rem; */
  /* --radius-control: 0.5rem; */

  /* Another typeface for headings. Add the font first, and import it above. */
  /* --font-display: "Your Font", sans-serif; */
}
`,
    "README.md": `# ${name}

- The test site: ${site(testUrl, cloudflareName(id, "dev"))}
- The real site: ${site(url, cloudflareName(id, "prod"))}

\`tueely.config.ts\` says what the business is, \`theme.css\` how its site looks, and \`public/\` holds its logo and photos. Everything else comes from the \`tueely\` package.

\`\`\`bash
pnpm tueely dev            # the test site on your computer
pnpm tueely dev --prod     # the real one, next to it
pnpm tueely deploy         # puts the test site online
pnpm tueely deploy --prod  # puts the real one online
\`\`\`
`,
  };
}

/** What a client's folder also needs when it isn't in a repository of several, which has these for all of them. */
const ALONE: Readonly<Record<string, string>> = {
  "pnpm-workspace.yaml": `# esbuild and workerd, which build the site and run it on your computer, fetch
# a part of theirs when they're installed. pnpm only lets the ones listed here.
allowBuilds:
  esbuild: true
  workerd: true
`,
  ".gitignore": `node_modules/
.tueely/
.wrangler/
.dev.vars*
`,
  // For your editor, so that it knows what the config may say.
  "tsconfig.json": `${JSON.stringify(
    { compilerOptions: { target: "es2023", module: "esnext", moduleResolution: "bundler", strict: true, noEmit: true, skipLibCheck: true, types: [] }, include: ["tueely.config.ts"] },
    null,
    2,
  )}\n`,
};

/** Whether a folder is in a repository of several packages, such as one with every client. */
function isShared(folder: string): boolean {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, "pnpm-workspace.yaml"))) return true;
    if (dirname(at) === at) return false;
  }
}

/** Makes the folder, beside whatever is there already. */
export function newClient(cwd: string, words: readonly string[], options: Readonly<Record<string, unknown>>, version: string): void {
  const id = words[0];
  const parent = existsSync(join(cwd, "clients")) ? join(cwd, "clients") : cwd;
  // Clients in one repository share a scope: @fleet/lantern.
  const scope = readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(parent, entry.name, "tueely.config.ts")))
    .map((entry) => /^(@[^/]+)\//.exec((JSON.parse(readFileSync(join(parent, entry.name, "package.json"), "utf8")) as { name?: string }).name ?? "")?.[1])
    .find((found) => found !== undefined);
  const client = readNewClient(id, options, scope && id ? `${scope}/${id}` : id);
  const root = join(parent, client.id);
  if (existsSync(root)) throw new Error(`${root} is there already.`);

  const { peerDependencies } = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")) as { peerDependencies: Record<string, string> };
  for (const [path, text] of Object.entries({ ...clientFiles(client, { version, packages: peerDependencies }), ...(isShared(parent) ? {} : ALONE) })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  mkdirSync(join(root, "public"), { recursive: true });

  const online = [...addressesOf(client.testUrl ?? undefined), ...addressesOf(client.url ?? undefined), ...addressesOf(client.secondUrl ?? undefined)];
  console.log(`Made ${root} for ${client.name}.

  1. In that folder: pnpm install, then pnpm tueely dev
  2. Make it theirs: tueely.config.ts, theme.css, and their logo in public/.
     Everything else goes in through the admin, which says what's left to do.
  3. pnpm tueely deploy puts the test site online, and pnpm tueely deploy --prod the real one.${online.length > 0 ? `\n     Their addresses' domains have to be on the same Cloudflare account: ${online.join(", ")}.` : "\n     Give each its address in tueely.config.ts first."}`);
}
