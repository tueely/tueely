// Test helpers. Used by the package's own tests only: never built or published.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, RouterContextProvider, StaticRouterProvider } from "react-router";
import { featuresOff, resolveSite, siteEnv, storedRole, type Database, type QueryResult, type RunResult, type SiteConfig, type StaffRole, type Statement } from "../core/index.js";
import { PACKAGE_ROOT } from "../node/package-root.js";
import { createSettings, signInWithGoogleAccount, tueelyContext, type MediaBucket, type TueelyServerContext } from "../server/index.js";

export interface TestDatabase {
  /** The Database interface, as the package sees D1. */
  readonly db: Database;
  /** The SQLite database underneath, to set up rows and look at them. */
  readonly sqlite: DatabaseSync;
}

/**
 * What D1 refuses and SQLite on its own doesn't, such as a LIKE of more than
 * 50 bytes or a list of more than 100 values. They're in
 * https://developers.cloudflare.com/d1/platform/limits/, except the last,
 * which its copy for a computer has. Older versions of Node leave them out.
 */
const D1_LIMITS = { length: 2_000_000, sqlLength: 100_000, column: 100, variableNumber: 100, functionArg: 127, likePatternLength: 50, compoundSelect: 5, exprDepth: 100 };

/**
 * A real SQLite database in memory (D1 is SQLite), with core's migrations
 * and then each named module's, in order, behind the same Database
 * interface the package uses for D1. Like D1, batch() runs as one
 * transaction, run() reports the rows changed, true and false are stored
 * as 1 and 0, binding undefined is an error, and so is going over a limit.
 */
export function testDatabase(...modules: string[]): TestDatabase {
  const sqlite = new DatabaseSync(":memory:", { limits: D1_LIMITS });
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const name of ["core", ...modules]) {
    const folder = join(PACKAGE_ROOT, "migrations", name);
    for (const file of readdirSync(folder).filter((entry) => entry.endsWith(".sql")).sort()) {
      sqlite.exec(readFileSync(join(folder, file), "utf8"));
    }
  }

  const values = (list: unknown[]): SQLInputValue[] =>
    list.map((value, i) => {
      if (value === undefined) throw new Error(`D1_TYPE_ERROR: Type 'undefined' not supported for value at ${i + 1}`);
      if (typeof value === "boolean") return value ? 1 : 0;
      return value as SQLInputValue;
    });

  const execute = (sql: string, bound: unknown[]) => {
    const prepared = sqlite.prepare(sql);
    // SELECT and RETURNING give rows; anything else gives what changed.
    if (prepared.columns().length > 0) {
      return { rows: prepared.all(...values(bound)) as Record<string, unknown>[], changes: undefined };
    }
    const result = prepared.run(...values(bound));
    return { rows: [] as Record<string, unknown>[], changes: Number(result.changes), lastId: Number(result.lastInsertRowid) };
  };

  interface TestStatement extends Statement {
    readonly sql: string;
    readonly bound: unknown[];
  }

  const statement = (sql: string, bound: unknown[] = []): TestStatement => ({
    sql,
    bound,
    bind: (...next) => statement(sql, next),
    all: async <T,>() => {
      const { rows, changes } = execute(sql, bound);
      return { results: rows as T[], meta: { changes: changes ?? 0 } } satisfies QueryResult<T>;
    },
    first: async <T,>() => {
      const { rows } = execute(sql, bound);
      return (rows[0] as T | undefined) ?? null;
    },
    run: async () => {
      const result = execute(sql, bound);
      return { meta: { changes: result.changes ?? result.rows.length, last_row_id: "lastId" in result ? result.lastId : 0 } } satisfies RunResult;
    },
  });

  const db: Database = {
    prepare: (sql) => statement(sql),
    batch: async <T,>(statements: Statement[]) => {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((entry) => {
          const { sql, bound } = entry as TestStatement;
          const { rows, changes } = execute(sql, bound);
          return { results: rows as T[], meta: { changes: changes ?? rows.length } };
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { db, sqlite };
}

/** Rows from the test database, for checking what a function wrote. */
export function rows<T = Record<string, unknown>>(sqlite: DatabaseSync, sql: string, ...bound: SQLInputValue[]): T[] {
  return sqlite.prepare(sql).all(...bound) as T[];
}

/** An R2 bucket kept in memory, for photos and files, with uploads in parts. */
export function testBucket() {
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  const types = new Map<string, string | undefined>();
  const uploads = new Map<string, Map<number, Uint8Array>>();
  const media: MediaBucket = {
    async put(key, value, options) {
      objects.set(key, new Uint8Array(await new Response(value).arrayBuffer()));
      types.set(key, options?.httpMetadata?.contentType);
    },
    async get(key, options) {
      const bytes = objects.get(key);
      const { offset, length } = options?.range ?? { offset: 0, length: bytes?.length ?? 0 };
      const contentType = types.get(key);
      return bytes ? { body: new Response(bytes.slice(offset, offset + length)).body as ReadableStream, httpMetadata: contentType ? { contentType } : {} } : null;
    },
    async delete(key) {
      for (const one of [key].flat()) objects.delete(one);
    },
    async createMultipartUpload() {
      const uploadId = `upload-${uploads.size + 1}`;
      uploads.set(uploadId, new Map());
      return { uploadId };
    },
    resumeMultipartUpload(key, uploadId) {
      const parts = uploads.get(uploadId)!;
      return {
        async uploadPart(partNumber, value) {
          parts.set(partNumber, new Uint8Array(value));
          return { partNumber, etag: `etag-${partNumber}` };
        },
        async complete(list) {
          objects.set(key, Uint8Array.from(list.flatMap((part) => [...parts.get(part.partNumber)!])));
        },
        async abort() {
          uploads.delete(uploadId);
        },
      };
    },
  };
  return { media, objects, uploads };
}

/** A request context with Tueely set up, as the Worker makes for each request. */
export function testContext(
  config: SiteConfig,
  { db, env = {}, mode = "production" }: { db?: Database; env?: Record<string, unknown>; mode?: string } = {},
): { context: RouterContextProvider; tueely: TueelyServerContext; waited: Promise<unknown>[] } {
  // As on a new site: what starts off is off. See everyFeature().
  const site = resolveSite(config, { env: siteEnv(env) }).without(featuresOff(config.modules, null));
  const database = db ?? testDatabase().db;
  const waited: Promise<unknown>[] = [];
  const tueely: TueelyServerContext = {
    site,
    db: database,
    settings: createSettings(database, site),
    env,
    waitUntil: (promise) => void waited.push(promise),
    mode,
    origin: "https://demo.example",
  };
  const context = new RouterContextProvider();
  context.set(tueelyContext, tueely);
  return { context, tueely, waited };
}

/** Someone on the team, for signedIn. */
export interface TestPerson {
  readonly id: string;
  readonly name: string;
  readonly role: StaffRole;
}

/**
 * The admin as someone on the team uses it: adds them to the team, signs
 * them in, and gives a way to open a page or send its form as them.
 */
export async function signedIn(config: SiteConfig, db: Database, person: TestPerson, env: Readonly<Record<string, unknown>> = {}) {
  const { context, tueely } = testContext({ admin: true, ...config }, { db, env });
  const { role, level } = storedRole(person.role);
  const email = `${person.id}@example.com`;
  await db.prepare("INSERT INTO core_staff (id, name, email, role, level) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING").bind(person.id, person.name, email, role, level).run();
  const result = await signInWithGoogleAccount(tueely, new Request("https://demo.example/admin"), { id: `google-${person.id}`, email });
  if (!result.ok) throw new Error(`Couldn't sign ${person.name} in: ${result.problem}`);
  const cookie = result.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
  const headers = { Cookie: cookie, Origin: "https://demo.example" };
  return {
    context,
    tueely,
    /** For a loader called on its own, such as one that gives a file. */
    cookie,
    open: (routes: AgnosticDataRouteObjectish[], path: string) => renderPage(context, routes, `https://demo.example${path}`, { headers }),
    send: (routes: AgnosticDataRouteObjectish[], path: string, fields: Record<string, string>) =>
      renderPage(context, routes, `https://demo.example${path}`, { method: "POST", headers, body: new URLSearchParams(fields) }),
  };
}

/**
 * A page as the Worker renders it: its loader runs with the context, then
 * React Router renders it on the server. Gives the HTML and the loader's data,
 * or the Response when the loader answered with one (a redirect, a 403).
 */
export async function renderPage(
  context: RouterContextProvider,
  routes: AgnosticDataRouteObjectish[],
  url: string,
  init?: RequestInit,
): Promise<{ html: string; data: Record<string, unknown>; actionData: unknown; status: number } | Response> {
  const handler = createStaticHandler(routes);
  const result = await handler.query(new Request(url, init), { requestContext: context });
  if (result instanceof Response) return result;
  const html = renderToString(createElement(StaticRouterProvider, { router: createStaticRouter(handler.dataRoutes, result), context: result, hydrate: false }));
  const actionData = result.actionData ? Object.values(result.actionData)[0] : undefined;
  return { html, data: result.loaderData as Record<string, unknown>, actionData, status: result.statusCode };
}

/** A route for renderPage: id, path, and the page module's loader, action and component. */
export type AgnosticDataRouteObjectish = Parameters<typeof createStaticHandler>[0][number];
