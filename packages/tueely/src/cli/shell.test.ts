// What the command writes for a client, and what it runs in which order. The
// programs it runs are pretend ones here, that only note what they were asked.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineConfig, type SiteConfig } from "../core/index.js";
import { everyFeature } from "../features/index.js";
import { clientName, prepare, VERSION, wrangler, type Client } from "./client.js";
import { addressesOf, placeFor, shellFiles, workerConfig } from "./shell.js";
import { deploy, dev } from "./site.js";

const both = { url: "https://lantern.example", testUrl: "https://test.lantern.example" };
const configFor = (site: Partial<SiteConfig["site"]> = both, more: Partial<SiteConfig> = {}) => defineConfig({ site: { name: "Lantern", ...site }, modules: everyFeature({ on: ["website"] }), admin: true, ...more });

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tueely-client-"));
  put("package.json", JSON.stringify({ name: "@fleet/lantern", type: "module" }));
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true });
});

const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const client = (config = configFor()): Client => ({ name: clientName(root), root, config, configFile: "tueely.config.ts" });
const read = (path: string) => readFileSync(join(root, path), "utf8");

/** Pretend programs in the client's node_modules. Each writes down what it was asked, and answers what's in answers.json. */
function programs(answers: Readonly<Record<string, string>> = {}) {
  put("answers.json", JSON.stringify(answers));
  const code = `
const { appendFileSync, readFileSync } = require("node:fs");
const asked = [NAME, ...process.argv.slice(2)].join(" ");
const root = ${JSON.stringify(root)};
appendFileSync(root + "/asked.txt", asked + "\\n");
const answers = JSON.parse(readFileSync(root + "/answers.json", "utf8"));
const answer = Object.entries(answers).find(([about]) => asked.startsWith(about));
if (answer && answer[1].startsWith("fails: ")) { console.error(answer[1].slice(7)); process.exit(1); }
if (answer) console.log(answer[1]);
`;
  for (const [name, bin] of [["wrangler", "wrangler"], ["@react-router/dev", "react-router"], ["vite", "vite"]] as const) {
    put(`node_modules/${name}/package.json`, JSON.stringify({ name, bin: { [bin]: "bin.cjs" } }));
    put(`node_modules/${name}/bin.cjs`, code.replace("NAME", JSON.stringify(bin)));
  }
  return () => (existsSync(join(root, "asked.txt")) ? read("asked.txt").trim().split("\n") : []);
}

describe("where a client's two sites run", () => {
  const of = (env: "dev" | "prod", config = configFor()) => workerConfig({ client: "lantern", config, env }) as { name: string; vars: object; routes?: { pattern: string }[]; d1_databases: Record<string, string>[]; r2_buckets: Record<string, string>[]; send_email?: unknown };

  it("is a Worker, a database and a storage for each", () => {
    const [test, real] = [of("dev"), of("prod")];
    expect([test.name, real.name]).toEqual(["tueely-lantern", "tueely-lantern-prod"]);
    expect([test.vars, real.vars]).toEqual([{ SITE_ENV: "dev" }, { SITE_ENV: "prod" }]);
    const main = (site: typeof test) => [site.d1_databases[0]!["database_name"], site.r2_buckets[0]!["bucket_name"]];
    expect(main(test)).toEqual(["tueely-lantern", "tueely-lantern"]);
    expect(main(real)).toEqual(["tueely-lantern-prod", "tueely-lantern-prod"]);
  });

  it("lets only the real one reach the other's", () => {
    const names = (env: "dev" | "prod", config?: SiteConfig) => [...of(env, config).d1_databases, ...of(env, config).r2_buckets].map((entry) => `${entry["binding"]} ${entry["database_name"] ?? entry["bucket_name"]}`);
    expect(names("prod")).toEqual(["DB tueely-lantern-prod", "TEST_DB tueely-lantern", "MEDIA tueely-lantern-prod", "TEST_MEDIA tueely-lantern"]);
    expect(names("dev")).toEqual(["DB tueely-lantern", "MEDIA tueely-lantern"]);
    // There's nothing to reach without a test site.
    expect(names("prod", configFor({ url: both.url }))).toEqual(["DB tueely-lantern-prod", "MEDIA tueely-lantern-prod"]);
  });

  it("keeps both databases apart on one computer, where they'd be named after their binding", () => {
    const local = (env: "dev" | "prod") => Object.fromEntries(of(env).d1_databases.map((entry) => [entry["binding"], entry["preview_database_id"]]));
    expect(local("dev")).toEqual({ DB: "tueely-lantern" });
    expect(local("prod")).toEqual({ DB: "tueely-lantern-prod", TEST_DB: "tueely-lantern" });
  });

  it("is at the addresses in its config, with www when that's a domain of its own", () => {
    const at = (env: "dev" | "prod", config?: SiteConfig) => of(env, config).routes?.map(({ pattern }) => pattern);
    expect(at("prod")).toEqual(["lantern.example", "www.lantern.example"]);
    expect(at("dev")).toEqual(["test.lantern.example"]);
    expect(at("dev", configFor({}))).toBeUndefined();
    expect(workerConfig({ client: "lantern", config: configFor(), env: "prod", hasAddress: false })).not.toHaveProperty("routes");
    expect(addressesOf("https://www.lantern.example")).toEqual(["www.lantern.example", "lantern.example"]);
  });

  it("is at its second address too, and there alone while its own is another site's", () => {
    const config = configFor({ ...both, secondUrl: "https://lantern.main.example" });
    const at = (env: "dev" | "prod", hasAddress = true) => (workerConfig({ client: "lantern", config, env, hasAddress }) as ReturnType<typeof of>).routes?.map(({ pattern }) => pattern);
    expect(at("prod")).toEqual(["lantern.example", "www.lantern.example", "lantern.main.example"]);
    expect(at("prod", false)).toEqual(["lantern.main.example"]);
    expect(at("dev")).toEqual(["test.lantern.example"]);
  });

  it("keeps what's in it near the people it's for", () => {
    const places = { "America/Toronto": "enam", "America/Vancouver": "wnam", "Pacific/Honolulu": "wnam", "America/Sao_Paulo": "enam", "Europe/London": "weur", "Africa/Lagos": "weur", "Asia/Riyadh": "eeur", "Asia/Kolkata": "apac", "Australia/Perth": "oc", "Pacific/Auckland": "oc", UTC: "weur" };
    expect(Object.fromEntries(Object.keys(places).map((zone) => [zone, placeFor(zone)]))).toEqual(places);
  });

  it("sends email only when the config says from where", () => {
    expect(of("prod").send_email).toBeUndefined();
    expect(of("prod", configFor(both, { mail: { from: "noreply@lantern.example" } })).send_email).toEqual([{ name: "EMAIL" }]);
  });
});

describe("the folder it's run from", () => {
  it("has everything that isn't the client's own, and keeps itself out of git", () => {
    put("theme.css", "/* theirs */");
    prepare(client(), "dev");
    expect(read(".tueely/.gitignore")).toBe("*\n");
    expect(read(".tueely/dev/app/root.tsx")).toContain('import "../../../theme.css";');
    expect(read(".tueely/dev/app/routes.ts")).toContain('from "../../../tueely.config.ts"');
    expect(JSON.parse(read(".tueely/dev/wrangler.json"))).toMatchObject({ name: "tueely-lantern" });
    // The other one is beside it, not over it.
    prepare(client(), "prod");
    expect(JSON.parse(read(".tueely/prod/wrangler.json"))).toMatchObject({ name: "tueely-lantern-prod" });
    expect(JSON.parse(read(".tueely/dev/wrangler.json"))).toMatchObject({ name: "tueely-lantern" });
  });

  it("has a look of its own when the client has none", () => {
    const files = shellFiles({ client: "lantern", config: configFor(), env: "dev", root, configFile: "tueely.config.ts", hasTheme: false, devVars: "" });
    expect(files["app/root.tsx"]).toContain('import "./theme.css";');
    expect(files["app/theme.css"]).toContain('@import "tueely/themes/marigold.css";');
  });

  it("signs in without Google on this computer, unless its secrets say otherwise", () => {
    const vars = (env: "dev" | "prod") => {
      prepare(client(), env);
      return read(`.tueely/${env}/.dev.vars`);
    };
    expect(vars("dev")).toBe("LOCAL_SIGN_IN=yes\n");
    put(".dev.vars", "GOOGLE_CLIENT_ID=one\n");
    put(".dev.vars.prod", "ADMIN_EMAILS=ana@example.com\nLOCAL_SIGN_IN=no\n");
    expect(vars("dev")).toBe("GOOGLE_CLIENT_ID=one\nLOCAL_SIGN_IN=yes\n");
    expect(vars("prod")).toBe("ADMIN_EMAILS=ana@example.com\nLOCAL_SIGN_IN=no\n");
  });

  it("isn't written again when nothing changed, or a running site would start over", () => {
    prepare(client(), "dev");
    const before = statSync(join(root, ".tueely/dev/vite.config.ts")).mtimeMs;
    prepare(client(), "dev");
    expect(statSync(join(root, ".tueely/dev/vite.config.ts")).mtimeMs).toBe(before);
  });

  it("isn't made for a site with code of its own, or for a real site that isn't there yet", () => {
    expect(() => prepare(client(configFor({ testUrl: both.testUrl })), "prod")).toThrow("site.url");
    put("vite.config.ts", "");
    expect(() => prepare(client(), "dev")).toThrow("vite.config.ts of its own");
  });

  it("needs a name that Cloudflare takes", () => {
    expect(clientName(root)).toBe("lantern");
    put("package.json", JSON.stringify({ name: "@fleet/Lantern Ltd" }));
    expect(() => clientName(root)).toThrow("Lantern Ltd");
  });
});

describe("running a site on this computer", () => {
  it("makes its tables, fills a new test site with what the client has for it, and does that once", async () => {
    const asked = programs();
    put("content.sql", "SELECT 1;");
    await dev(client(), { env: "dev" });
    const [first, second, third, ...rest] = asked();
    expect(first).toBe("wrangler d1 migrations apply DB --local --config .tueely/dev/wrangler.json --persist-to .tueely/state");
    expect(second).toMatch(/^wrangler d1 execute DB --local --yes --file content\.sql/);
    expect(third).toBe("react-router dev --port 5173 --strictPort");
    expect(rest).toEqual([]);
    await dev(client(), { env: "dev", port: 5200 });
    expect(asked().slice(3)).toEqual(["react-router dev --port 5200 --strictPort"]);
  });

  it("leaves the real one empty, with the test site's database there to take over from", async () => {
    const asked = programs();
    put("content.sql", "SELECT 1;");
    await dev(client(), { env: "prod" });
    expect(asked().map((line) => line.replace(/ --persist-to.*/, ""))).toEqual([
      "wrangler d1 migrations apply DB --local --config .tueely/dev/wrangler.json",
      "wrangler d1 execute DB --local --yes --file content.sql --config .tueely/dev/wrangler.json",
      "wrangler d1 migrations apply DB --local --config .tueely/prod/wrangler.json",
      "react-router dev --port 5174 --strictPort",
    ]);
  });

  it("starts a demo with the package's sample when that's asked for", async () => {
    const asked = programs();
    await dev(client(), { env: "dev", content: () => "SELECT 'made up';" });
    expect(asked()[1]).toContain("--file .tueely/sample.sql");
    expect(read(".tueely/sample.sql")).toBe("SELECT 'made up';");
  });

  it("stops at the first thing that goes wrong, with what the program said", async () => {
    const asked = programs({ "wrangler d1 migrations": "fails: no such column: colour" });
    await expect(dev(client(), { env: "dev" })).rejects.toThrow("no such column: colour");
    expect(asked()).toHaveLength(1);
  });
});

describe("putting a site online", () => {
  const steps = (asked: () => string[]) => asked().map((line) => line.replace(/ --config \S+.*/, ""));
  /** What wrangler lists, when these are there. */
  const there = (databases: readonly string[], storages = databases) => ({ "wrangler d1 list": JSON.stringify(databases.map((name) => ({ name }))), "wrangler r2 bucket list": `Listing buckets...\n${storages.map((name) => `name:           ${name}\ncreation_date:  2026-12-01T00:00:00.000Z\n`).join("\n")}` });
  const copied = async (which: () => string[]) => {
    // As it is after trying it on one's own computer.
    await dev(client(), { env: "dev" });
    rmSync(join(root, "asked.txt"));
    return which;
  };

  it("gives the database its new tables before the new code is there", async () => {
    const asked = await copied(programs({ ...there(["tueely-lantern"]), "wrangler secret list": '[{"name":"GOOGLE_CLIENT_ID"},{"name":"GOOGLE_CLIENT_SECRET"}]' }));
    await deploy(client(), "dev");
    expect(steps(asked)).toEqual(["react-router build", "wrangler d1 list --json", "wrangler r2 bucket list", "wrangler d1 migrations apply DB --remote", `wrangler deploy --message tueely ${VERSION}`, "wrangler secret list --format json"]);
  });

  it("makes the database and the storage first, near the business, the first time", async () => {
    const asked = await copied(programs({ ...there(["tueely-lantern"]), "wrangler secret list": "[]" }));
    const said = vi.mocked(console.log);
    await deploy(client(), "prod");
    expect(steps(asked)).toEqual([
      "react-router build",
      "wrangler d1 list --json",
      "wrangler r2 bucket list",
      "wrangler d1 create tueely-lantern-prod --location enam --update-config=false",
      "wrangler r2 bucket create tueely-lantern-prod --location enam --update-config=false",
      "wrangler d1 migrations apply DB --remote",
      `wrangler deploy --message tueely ${VERSION}`,
      "wrangler secret list --format json",
    ]);
    // Whoever puts it online is told what's still missing.
    const all = said.mock.calls.flat().join("\n");
    for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "ADMIN_EMAILS"]) expect(all).toContain(`tueely wrangler secret put ${name} --prod`);
  });

  it("makes only what isn't there: a storage for a site from before it had one, and the test site's when the real one is first", async () => {
    const made = (asked: () => string[]) => steps(asked).filter((step) => step.includes(" create ")).map((step) => step.replace(/ --location.*/, ""));
    const older = await copied(programs({ ...there(["tueely-lantern"], []), "wrangler secret list": "[]" }));
    await deploy(client(), "dev");
    expect(made(older)).toEqual(["wrangler r2 bucket create tueely-lantern"]);
    const none = await copied(programs({ ...there([]), "wrangler secret list": "[]" }));
    await deploy(client(), "prod");
    expect(made(none)).toEqual(["wrangler d1 create tueely-lantern-prod", "wrangler r2 bucket create tueely-lantern-prod", "wrangler d1 create tueely-lantern", "wrangler r2 bucket create tueely-lantern"]);
  });

  it("goes no further on an account without storage", async () => {
    const asked = await copied(programs({ "wrangler d1 list": "[]", "wrangler r2 bucket list": "fails: Please enable R2 through the Cloudflare Dashboard." }));
    await expect(deploy(client(), "dev")).rejects.toThrow("enable R2");
    expect(steps(asked)).toHaveLength(3);
  });

  it("leaves an address that's in use alone until it's asked to take it", async () => {
    await copied(programs({ ...there(["tueely-lantern", "tueely-lantern-prod"]), "wrangler secret list": "[]" }));
    const routes = () => (JSON.parse(read(".tueely/prod/wrangler.json")) as { routes?: object[] }).routes;
    await deploy(client(), "prod", { hasAddress: false });
    expect(routes()).toBeUndefined();
    expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain("workers.dev address above for now");
    await deploy(client(configFor({ ...both, secondUrl: "https://lantern.main.example" })), "prod", { hasAddress: false });
    expect(routes()).toEqual([{ pattern: "lantern.main.example", custom_domain: true }]);
    expect(vi.mocked(console.log).mock.calls.flat().join("\n")).toContain("It's at https://lantern.main.example for now");
    await deploy(client(), "prod");
    expect(routes()).toEqual([{ pattern: "lantern.example", custom_domain: true }, { pattern: "www.lantern.example", custom_domain: true }]);
  });

  it("puts nothing online that wasn't tried on this computer first", async () => {
    const asked = programs();
    await expect(deploy(client(), "dev")).rejects.toThrow("aren't in this folder yet");
    expect(asked()).toEqual([]);
  });

  it("goes no further when the tables can't be made", async () => {
    const asked = await copied(programs({ ...there(["tueely-lantern"]), "wrangler d1 migrations apply DB --remote": "fails: not signed in" }));
    await expect(deploy(client(), "dev")).rejects.toThrow();
    expect(steps(asked)).not.toContain("wrangler deploy");
  });
});

describe("asking Cloudflare about a site", () => {
  it("is about that site, from the client's own folder", async () => {
    const asked = programs({ "wrangler secret": "done" });
    prepare(client(), "prod");
    expect(await wrangler(client(), "prod", ["secret", "put", "ADMIN_EMAILS"], { quiet: true })).toEqual({ code: 0, out: "done\n" });
    expect(asked()).toEqual(["wrangler secret put ADMIN_EMAILS --config .tueely/prod/wrangler.json"]);
  });

  it("says what's missing when wrangler isn't installed", () => {
    expect(() => wrangler(client(), "dev", ["whoami"])).toThrow("wrangler isn't installed here");
  });
});
