import { describe, expect, it } from "vitest";
import { helpText, parseCommand } from "./commands.js";

describe("parseCommand", () => {
  it("only checks migrations when requested", () => {
    expect(parseCommand(["migrations"])).toMatchObject({ command: "migrations", checkOnly: false });
    expect(parseCommand(["migrations", "--check"])).toMatchObject({ command: "migrations", checkOnly: true });
  });

  it("empties a database only when asked to", () => {
    expect(parseCommand(["sample"])).toMatchObject({ command: "sample", out: null, replace: false });
    expect(parseCommand(["sample", "--out", "seed/sample.sql", "--replace"])).toMatchObject({ out: "seed/sample.sql", replace: true });
    expect(() => parseCommand(["sample", "--repalce"])).toThrow(/--repalce.*sample/);
    expect(() => parseCommand(["migrations", "--replace"])).toThrow(/--replace/);
  });

  it("rejects a typo instead of silently switching to copy mode", () => {
    expect(() => parseCommand(["migrations", "--chek"])).toThrow(/--chek.*migrations.*--check/);
  });

  it("rejects extra words and options for the wrong command", () => {
    expect(() => parseCommand(["migrations", "extra"])).toThrow(/extra/);
    expect(() => parseCommand(["help", "--check"])).toThrow(/--check/);
  });

  it("leaves unknown commands for the caller to report", () => {
    expect(parseCommand(["migration", "--check"])).toMatchObject({ command: "migration", checkOnly: false });
    expect(parseCommand(["--check", "migrations"])).toMatchObject({ command: "--check", checkOnly: false });
  });

  it("leaves unbuilt commands for the caller to report", () => {
    expect(parseCommand(["new", "acme"])).toMatchObject({ command: "new", checkOnly: false });
    expect(parseCommand(["doctor", "--fix"])).toMatchObject({ command: "doctor", checkOnly: false });
  });
});

describe("helpText", () => {
  it("lists every command and marks unbuilt ones", () => {
    const text = helpText("1.2.3");
    expect(text).toContain("tueely 1.2.3");
    expect(text).toMatch(/^ {2}migrations \[--check\] +Copy/m);
    expect(text).toMatch(/^ {2}new <client> .*\(not yet\)/m);
  });
});
