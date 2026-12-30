# A site with an app folder of its own

Hardly any site needs this. A page the owner can write, a word, a colour, a feature or a setting doesn't, and neither does a page every business could use: that belongs in the package. What's left is a page that needs code of its own, or [another header or footer](WEBSITE.md#a-frame-of-a-sites-own).

For those, a site can keep the files that the [`tueely` command](GETTING-STARTED.md) otherwise writes: a small React Router app, a Worker and how they're built. From then on they're yours to keep up to date, and you run it with `react-router` and `wrangler`. The command's `migrations` and `sample` still work. Its `dev`, `preview`, `build`, `deploy` and `wrangler` step aside when they see a `vite.config.ts` or an `app/root.tsx`.

Start with a folder from `tueely new`, then add the files below. All they do is import from the package, until you change one.

```text
example/
├── tueely.config.ts, theme.css, public/, migrations/   as they were
├── app/
│   ├── root.tsx              the frame around every page
│   ├── routes.ts             every page of the site's features, and your own
│   └── entry.server.tsx      sends each page
├── workers/
│   └── app.ts                the Worker
├── wrangler.jsonc            where both sites run: their names, databases, storage and addresses
├── package.json
├── vite.config.ts            the build
├── react-router.config.ts
├── tsconfig.json             TypeScript, with the two below
├── tsconfig.cloudflare.json
└── tsconfig.node.json
```

## The files

**`app/root.tsx`**

```tsx
// The frame around every page: the header, the footer and the cart, from the package.
import "../theme.css";

export { default, ErrorBoundary, Layout, meta } from "tueely/site";
export { loader } from "tueely/site/server";
```

**`app/routes.ts`**

```ts
// Every page of the features in tueely.config.ts. A page of your own goes before them.
import type { RouteConfig } from "@react-router/dev/routes";
import { tueelyRoutes } from "tueely/routes";
import config from "../tueely.config";

export default tueelyRoutes(config) satisfies RouteConfig;
```

**`app/entry.server.tsx`**

```tsx
// Sends each page from the Worker.
export { default } from "tueely/site/entry-server";
```

**`workers/app.ts`**

```ts
// The Worker. It reads tueely.config.ts, connects the D1 database and serves
// every page, /robots.txt, /sitemap.xml and the redirects.
import { createTueelyHandler } from "tueely/server";
import config from "../tueely.config";

export default createTueelyHandler({
  config,
  build: () => import("virtual:react-router/server-build"),
  mode: import.meta.env.MODE,
}) satisfies ExportedHandler<Env>;
```

**`wrangler.jsonc`**

The test site is at the top, and the real one is the environment `prod`. An environment takes over only the first few lines, so it says everything else again.

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "example",
  "main": "./workers/app.ts",
  "compatibility_date": "2026-12-01",
  "compatibility_flags": ["nodejs_compat"],
  "observability": { "enabled": true },

  // The test site.
  "vars": { "SITE_ENV": "dev" },
  "routes": [{ "pattern": "example.tuee.ly", "custom_domain": true }],
  "d1_databases": [{ "binding": "DB", "database_name": "example", "database_id": "…", "migrations_dir": "migrations" }],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "example" }],

  "env": {
    // The real site. It can reach the test site's database and files, to copy between the two.
    "prod": {
      "vars": { "SITE_ENV": "prod" },
      "routes": [
        { "pattern": "example.com", "custom_domain": true },
        { "pattern": "www.example.com", "custom_domain": true }
      ],
      "d1_databases": [
        { "binding": "DB", "database_name": "example-prod", "database_id": "…", "migrations_dir": "migrations" },
        { "binding": "TEST_DB", "database_name": "example", "database_id": "…", "migrations_dir": "migrations" }
      ],
      "r2_buckets": [
        { "binding": "MEDIA", "bucket_name": "example-prod" },
        { "binding": "TEST_MEDIA", "bucket_name": "example" }
      ]
    }
  }
}
```

`pnpm wrangler d1 create example` makes a database and prints its id, and `pnpm wrangler r2 bucket create example` makes a bucket. A site that [sends email](EMAIL.md) also has `"send_email": [{ "name": "EMAIL" }]` in both places.

**`package.json`**

```json
{
  "name": "example",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "react-router dev",
    "deploy": "react-router build && wrangler deploy",
    "deploy:prod": "CLOUDFLARE_ENV=prod react-router build && wrangler deploy",
    "typegen": "wrangler types && react-router typegen",
    "typecheck": "pnpm typegen && tsc -b",
    "migrations": "tueely migrations",
    "db:migrate": "wrangler d1 migrations apply DB --local",
    "db:migrate:remote": "wrangler d1 migrations apply DB --remote",
    "db:migrate:prod": "wrangler d1 migrations apply DB --remote --env prod",
    "db:sample": "tueely sample --out .wrangler/sample.sql && wrangler d1 execute DB --local --file .wrangler/sample.sql"
  }
}
```

**`pnpm-workspace.yaml`**

```yaml
# esbuild (the bundler Vite uses) and workerd (Cloudflare's local runtime)
# download a native binary when they're installed. pnpm only runs the
# install scripts listed here.
allowBuilds:
  esbuild: true
  workerd: true
```

**`.gitignore`**

```text
node_modules/
build/
.react-router/
.wrangler/
.dev.vars
worker-configuration.d.ts
*.tsbuildinfo
```

**`vite.config.ts`**

```ts
import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { tueely } from "tueely/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    // Lets the package's pages build as part of the site.
    tueely(),
    reactRouter(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
```

**`react-router.config.ts`**

```ts
import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
} satisfies Config;
```

**`tsconfig.json`**

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.node.json" }, { "path": "./tsconfig.cloudflare.json" }],
  "compilerOptions": {
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true
  }
}
```

**`tsconfig.cloudflare.json`**

```json
{
  "extends": "./tsconfig.json",
  "include": [".react-router/types/**/*", "app/**/*", "workers/**/*", "tueely.config.ts", "worker-configuration.d.ts"],
  "compilerOptions": {
    "composite": true,
    "lib": ["DOM", "DOM.Iterable", "ES2023"],
    "types": ["vite/client"],
    "target": "ES2023",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "rootDirs": [".", "./.react-router/types"],
    "paths": { "~/*": ["./app/*"] },
    "resolveJsonModule": true
  }
}
```

**`tsconfig.node.json`**

```json
{
  "extends": "./tsconfig.json",
  "include": ["vite.config.ts", "react-router.config.ts"],
  "compilerOptions": {
    "composite": true,
    "types": ["node"],
    "lib": ["ES2023"],
    "target": "ES2023",
    "module": "ES2022",
    "moduleResolution": "bundler"
  }
}
```

Then the package, and the tools a site is built with:

```bash
pnpm add tueely react react-dom react-router@8
pnpm add -D @react-router/dev@8 @cloudflare/vite-plugin@1 vite@8 wrangler@4 tailwindcss@4 @tailwindcss/vite@4 typescript @types/react @types/react-dom @types/node@24
```

Keep `@cloudflare/vite-plugin` on version 1: version 2 no longer reads `wrangler.jsonc`.

## Running it

```bash
pnpm migrations          # copies the package's SQL into migrations/
pnpm db:migrate          # gives it to the database on your computer
pnpm dev                 # http://localhost:5173

pnpm db:migrate:remote   # always before deploying, never after
pnpm run deploy          # the test site
pnpm db:migrate:prod
pnpm run deploy:prod     # the real one
```

Secrets go in with `pnpm wrangler secret put GOOGLE_CLIENT_ID`, and `--env prod` for the real site's. On your computer they're in `.dev.vars`, and until Google's are there, any address signs in to `pnpm dev`. For a built site at localhost, `LOCAL_SIGN_IN=yes` in `.dev.vars` does the same. It works nowhere else.

A site without a `MEDIA` bucket keeps its photos and files in its database, up to 1.5 MB each.

A page of your own: [WEBSITE.md](WEBSITE.md#pages-of-a-sites-own). A header of your own: [WEBSITE.md](WEBSITE.md#a-frame-of-a-sites-own).

## Going back

When the reason for the folder is gone, take out `app/`, `workers/`, `vite.config.ts`, `react-router.config.ts`, `wrangler.jsonc` and the three `tsconfig` files. The command takes over from there. It looks for a Worker, a database and a bucket called `tueely-<name>`, and `tueely-<name>-prod` for the real site, after the name in `package.json`. If yours are called something else, copy what's in them over first: [Cloudflare's guide](https://developers.cloudflare.com/d1/best-practices/import-export-data/) says how for a database.
