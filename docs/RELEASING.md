# Releasing to npm

How a change gets from a pull request into the `tueely` package on npm, and what to know when your change will be in a release.

## The short version

1. Every PR that changes `packages/` includes a changeset (`pnpm changeset`).
2. When it merges, CI opens or updates a pull request called **Release**. It shows the next version and the changelog.
3. When a maintainer merges **Release**, CI **stages** the new version on npm. A staged version exists on npm but nobody can install it.
4. A maintainer approves it with npm two-factor authentication, and the version goes public.

Once it's public, raise `tueely-released` in `packages/tueely/package.json` to it and empty the lists at the top of `src/features/upgrade.test.ts`. That's the version the next changes are compared with, so an upgrade doesn't surprise a site. Leaving it a while does no harm: it then holds the code to the older release.

Nothing reaches npm without a person approving it with 2FA. A leaked CI token or a compromised dependency can stage a version, but can't make it installable. Every version carries npm provenance, so anyone can check it was built by this repository's CI (`npm audit signatures`).

---

## 1. Words

| Word | Meaning here |
| --- | --- |
| **package** | One installable thing. Tueely is one package, `tueely` (unscoped), at `packages/tueely`. Its parts are entry points inside it (`tueely/server`, `tueely/catalog`), not separate packages. |
| **npm organization** | `tueely` on npmjs.com. It owns the `tueely` package and reserves the `@tueely/` scope for anything that has to be separate later, such as an integration with a heavy dependency (`@tueely/stripe`). |
| **version** | `0.4.2`. Once published, a version can never change or be reused, even after it's deleted. |
| **dist-tag** | A label pointing at a version. `latest` is what `pnpm add tueely` installs. `next` holds test builds. |
| **changeset** | A small markdown file in `.changeset/` saying how much a PR changes the package (patch, minor, major), plus its changelog line. |
| **staged version** | Uploaded to npm, waiting for approval. Not installable until a maintainer approves it with 2FA. |
| **trusted publishing** | npm accepts uploads from one named GitHub workflow (`release.yml`, environment `npm`, repo `tueely/tueely`) with no stored npm token. |
| **provenance** | A signed record, shown on npmjs.com, that a version was built by this repo's CI from a specific commit. Added automatically under trusted publishing. |

## 2. Version numbers

One package means one version number: a site is "on 0.4.2", and the catalog, server and UI in it were built and tested together.

### We're on 0.x until a real site runs on it

In semver, `0.x` means "the API isn't settled". We stay there until a live site has run on the package cleanly for a few weeks, then release `1.0.0` deliberately.

| Your change | Choose (on 0.x) | Example | Choose (from 1.0) |
| --- | --- | --- | --- |
| Bug fix | **patch** | 0.4.1 → 0.4.2 | patch |
| New feature, setting, module, entry point, or a migration that only adds | **patch** or **minor** | 0.4.2 → 0.5.0 | minor |
| Breaking: removed or renamed option, setting, wording key, route id, export or table; a changed default; a migration that drops something | **minor** | 0.4.2 → 0.5.0 | major |

The version covers every module, so the biggest change decides it: a catalog fix and a new ordering feature go out together as a minor. A change to existing behaviour also [ships switched off](ARCHITECTURE.md#changing-a-module-clients-already-run).

**Never choose `major` on 0.x.** Changesets turns a major on 0.x into `1.0.0`.

Sites pin an exact version (`"tueely": "0.4.2"`, no `^`), so nothing changes under a site until someone bumps it.

### What counts as breaking

Anything a site can touch:
- config options (`catalog({ stock: true })`)
- setting, wording, permission and route-id keys
- entry points (`tueely/catalog/server`), exported functions, types and components
- theme token names
- CLI commands and flags
- table and column names

Anything not exported can change freely: `exports` in `package.json` is the public surface.

## 3. Making a change

```bash
git switch -c fix-tax-rounding
# ...edit packages/tueely...
pnpm check                 # boundaries, build, typecheck, tests, publint, arethetypeswrong
pnpm changeset             # pick the bump and write one line
git add . && git commit
```

Write the changeset line for the people running Tueely sites, and start it with the module: "ordering: fix tax rounding on orders with modifiers", not "fix bug". If upgrading takes any work, such as a new setting to turn on, a migration or a version to stop at first, say so there. CI fails a PR that changes `packages/` without a changeset. Docs-only and tooling-only PRs don't need one (`pnpm changeset --empty` if CI insists), and neither do Dependabot's updates to development tools.

Several changesets can pile up between releases. The Release PR combines them: one patch plus one minor gives a minor.

## 4. Trying a change in a site before it's released

From quickest to most realistic:

1. **Link the site to your checkout.** In the site's `pnpm-workspace.yaml`:

   ```yaml
   overrides:
     tueely: link:../tueely/packages/tueely   # the path to packages/tueely in your checkout
   ```

   Run `pnpm install` in the site, then `pnpm build` in the package after each change, and start `pnpm tueely dev` again. Remove the override (and `pnpm install` again) before committing or deploying the site.
2. **Check what npm would get.** `pnpm release:plan` shows the version that would go out. `cd packages/tueely && pnpm pack` builds the exact tarball (`tar -tzf` it). Install it in a copy of a site to test it exactly as it would be published: `pnpm add ./tueely-0.1.0.tgz`. `pnpm check` runs publint and arethetypeswrong on it.
3. **A snapshot on `next`.** Maintainers can stage a snapshot of `main`, such as `0.5.0-next-20261216120000`, under the `next` tag. Once approved, `pnpm add tueely@next` installs it. `latest` never moves.

Once a release is out, it goes on a client's [test site](DEV-AND-PROD.md) before its real one: [upgrading a client](MIGRATIONS.md#upgrading-a-client).

## 5. Adding a module

```bash
pnpm new-module gift-cards --title "Gift cards"
# write it, test it, add a "minor" changeset
```

This creates `src/modules/gift-cards/`, `migrations/gift-cards/0001_init.sql`, and a `tueely/gift-cards` entry point in `package.json`. It's part of the same package and version, so npm needs no new name and no extra setup.

Before starting one, check it against [Where module lines go](ARCHITECTURE.md#where-module-lines-go).

A new separate package (`@tueely/<name>`) is only worth it for code that runs somewhere other than a site's Worker and browser, or pulls in a large dependency most sites don't want. [ARCHITECTURE.md](ARCHITECTURE.md#when-a-part-becomes-its-own-package) has the full rule. Talk to a maintainer first: a new package name needs its own npm setup before CI can publish it.

## 6. Things that will bite you

- **Don't rename `release.yml`** or publish from another workflow. npm trusts exactly that file, in the `npm` environment, in `tueely/tueely`, and allows one trusted publisher per package. That's why snapshots run as a second job inside `release.yml`.
- **Forks never release.** Both release jobs check `github.repository == 'tueely/tueely'`, so a push to your fork does nothing. Work happens on a fork or branch, and a PR into `tueely/tueely` brings it in.
- **Don't run `changeset version` on your laptop.** CI does it. Locally it fails without a `GITHUB_TOKEN`, because the changelog links PRs on GitHub.
- **Migrations are forever.** Once a version with `migrations/<module>/0003_x.sql` is out, that file is copied into sites and applied to real databases. Never edit, rename or renumber it: add `0004`. [MIGRATIONS.md](MIGRATIONS.md) has every case, including changes that need several releases.
- **A client's folder has no app in it.** What `tueely dev` and `tueely deploy` run is written by the package, in `src/cli/shell.ts`. A change there reaches every client with the next version, so try it with `tueely dev`, `preview` and `wrangler deploy --dry-run` on a real one.
- **Route files are referenced by path.** A module's `routes[].file` points into `dist/`. Moving a page file is fine if the module's definition moves with it. `tueelyRoutes` errors at build time if a file is missing.

## 7. Where things live

| File | Role |
| --- | --- |
| `.changeset/config.json` | Public access, staged publishing, snapshot format, GitHub changelog |
| `.github/workflows/ci.yml` | Pull requests: `pnpm check` and the changeset requirement |
| `.github/workflows/release.yml` | Release PR, staged releases, and snapshot staging. The only workflow npm trusts. |
| `scripts/approve-staged.mjs` | Lists and approves staged versions with 2FA (maintainers) |
| `scripts/new-module/` | Create a new module inside the package from the files in its `template/` folder |
| `scripts/check-boundaries.mjs` | Which folders may import which, and whose tables are whose, so the one package stays layered |
| `packages/tueely/src/features/upgrade.test.ts` | What a site from the last release may see change: nothing, unless it's listed there with why |
| `packages/tueely/src/cli/shell.ts` | The app, the Worker and the Cloudflare config that the `tueely` command writes for each site |
| `packages/tueely/package.json` | `exports` decides what can be imported; `files` decides what's in the tarball |
