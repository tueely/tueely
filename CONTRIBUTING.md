# Contributing to Tueely

Thanks for helping. This page covers finding something to work on, setting up, and opening a pull request.

## Finding something to work on

Issues labelled [good first issue](https://github.com/tueely/tueely/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) are small, and each one says which files to change and when it's done. Comment on one before you start, so two people don't take the same issue. If an issue says it builds on an open pull request, start once that's merged.

For something bigger, or something without an issue yet, open an issue first so the approach can be agreed before you write it.

## Setting up

You need Node 24 (the version in `.nvmrc`) and pnpm. The repository pins its pnpm version in `package.json`, and recent versions of pnpm switch to it on their own.

```sh
pnpm install
pnpm check
```

`pnpm check` is what CI runs: the boundary check, then the build, type-checking, the tests, and a check of what npm would get. To run one test file while you work:

```sh
pnpm --filter tueely test src/core/config.test.ts
```

## How the code is laid out

The package is in `packages/tueely`. Its `src` folder has one folder per part:

| Folder | What it holds |
| --- | --- |
| `core` | The site config, and how modules, presets, words, roles and the look are defined. Everything else builds on it. No React and no Node. |
| `server` | The Worker side: the request handler, the database, settings and staff sign-in. |
| `ui` | The React components every page is made of. Sites use them in their own pages too. |
| `site` | The default root layout: the header, footer, cart and error pages around every page. |
| `admin` | The admin's frame, sign-in and its own pages: home, look, business details, features, team, hours, settings, activity. |
| `modules` | Features such as the catalog, ordering and the blog, each with its pages. |
| `presets` | Words, paths and defaults for a kind of business. |
| `features` | The list of every feature, for choosing them by name. |
| `samples` | The made-up businesses `tueely sample` writes. |
| `cli`, `routes`, `vite`, `node` | Build-time and command-line code. |
| `testing` | Helpers for tests: a database with every migration, a request context, a rendered page. Not published. |

The design's tokens are in `theme.css`, the ready-made looks in `themes` and the typefaces in `fonts`. Pages are styled only with the tokens, so every site's colours reach every page. Each module's SQL migrations are in `packages/tueely/migrations`. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) explains how the parts fit together and the rules behind them.

## Rules a change follows

- **Imports stay within bounds.** Each folder may import only what [`scripts/check-boundaries.mjs`](scripts/check-boundaries.mjs) allows, and other folders only through their entry files: `index.ts`, and for a module also `server.ts` and `ui.ts`, for the admin `server.ts`. `pnpm check` reports an import that breaks this. A module also keeps to its own tables: others ask its server functions.
- **Changes to existing behaviour ship switched off.** After upgrading, a site works as it did before until someone turns the change on. A test compares each change with the last release. See [Changing a module clients already run](docs/ARCHITECTURE.md#changing-a-module-clients-already-run).
- **Migrations are new files only.** A released migration is never edited, renamed or deleted. See [`docs/MIGRATIONS.md`](docs/MIGRATIONS.md).
- **Words are in the vocabulary.** No page has text written into it: a module lists its words, and presets and sites change them.
- **New behaviour comes with tests.**
- **No real business names, customer data or secrets** in code, tests or docs. Use made-up examples such as `example.com` and 555 phone numbers.
- **Samples and examples suit every customer.** They have no alcohol or pork, no music, no holidays or birthdays, no gambling, and no photos or drawings of people or animals. A room, a table or a tool shows as much. A test reads the whole sample for these. A photo is one a business may use for nothing, with its source written down.

## Changesets

A pull request that changes `packages/` includes a changeset, which becomes its line in the release notes. Run `pnpm changeset`, pick the size of the change, and write the line for the people running Tueely sites. The "Making a change" section of [`docs/RELEASING.md`](docs/RELEASING.md) says which size to pick and how to word the line. A change with nothing to tell them, such as one that only adds tests, uses `pnpm changeset --empty`.

## Pull requests

Fork the repository, branch from `main`, and keep each pull request to one change. Fill in the checklist in the pull request template. CI has to pass before a maintainer reviews it.

## Security problems

Please don't open a public issue. [SECURITY.md](SECURITY.md) says how to report one privately.

## Licence

Tueely is under the [Mozilla Public License 2.0](LICENSE). Contributions are under the same licence.
