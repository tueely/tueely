import { describe, expect, it } from "vitest";
import { helpText, parseCommand } from "./commands.js";

describe("parseCommand", () => {
  it("is about the test site, unless it's asked for the real one", () => {
    expect(parseCommand(["deploy"])).toMatchObject({ command: "deploy", env: "dev" });
    expect(parseCommand(["deploy", "--prod"])).toMatchObject({ command: "deploy", env: "prod" });
    expect(parseCommand(["deploy", "--prod", "--no-address"])).toMatchObject({ env: "prod", options: { "no-address": true } });
    expect(parseCommand(["dev", "--prod", "--port", "5180"])).toMatchObject({ env: "prod", options: { port: "5180" } });
    expect(parseCommand(["dev", "--sample"])).toMatchObject({ env: "dev", options: { sample: true } });
  });

  it("rejects a typo, so nothing goes to the wrong site", () => {
    expect(() => parseCommand(["deploy", "--pord"])).toThrow(/--pord.*tueely deploy \[--prod\]/);
    expect(() => parseCommand(["deploy", "prod"])).toThrow(/prod/);
    expect(() => parseCommand(["migrations", "--chek"])).toThrow(/--chek.*migrations.*--check/);
  });

  it("only checks migrations, and empties a database, when that's asked for", () => {
    expect(parseCommand(["migrations"]).options["check"]).toBeUndefined();
    expect(parseCommand(["migrations", "--check"]).options["check"]).toBe(true);
    expect(parseCommand(["sample", "--out", "seed/sample.sql", "--replace"]).options).toMatchObject({ out: "seed/sample.sql", replace: true });
    expect(() => parseCommand(["migrations", "--replace"])).toThrow(/--replace/);
  });

  it("leaves what's for wrangler to wrangler", () => {
    expect(parseCommand(["wrangler", "secret", "put", "ADMIN_EMAILS", "--prod"])).toMatchObject({ command: "wrangler", env: "prod", words: ["secret", "put", "ADMIN_EMAILS"] });
    expect(parseCommand(["wrangler", "d1", "execute", "DB", "--local", "--file", "content.sql"])).toMatchObject({ env: "dev", words: ["d1", "execute", "DB", "--local", "--file", "content.sql"] });
  });

  it("takes a client's name and what it starts with", () => {
    expect(parseCommand(["new", "acme", "--name", "Acme", "--preset", "retail"])).toMatchObject({ command: "new", words: ["acme"], options: { name: "Acme", preset: "retail" } });
  });

  it("leaves unknown commands for the caller to report", () => {
    expect(parseCommand(["migration", "--check"])).toMatchObject({ command: "migration", words: [] });
    expect(parseCommand(["--check", "migrations"])).toMatchObject({ command: "--check" });
    expect(parseCommand([])).toMatchObject({ command: "help" });
  });
});

describe("helpText", () => {
  it("lists every command, and says which site they're about", () => {
    const text = helpText("1.2.3");
    expect(text).toContain("tueely 1.2.3");
    expect(text).toMatch(/^ {2}migrations \[--check\] +Copy/m);
    expect(text).toMatch(/^ {2}deploy \[--prod\] \[--no-address\] +Put the test site online/m);
    expect(text).toContain("unless you add --prod");
  });
});
