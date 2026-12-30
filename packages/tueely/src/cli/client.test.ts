import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inTurn } from "./client.js";
import { LOCAL_STATE } from "./shell.js";

let root: string;
let note: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tueely-client-"));
  note = join(root, LOCAL_STATE, "starting");
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true });
});

const leave = (text: string) => {
  mkdirSync(join(root, LOCAL_STATE), { recursive: true });
  writeFileSync(note, text);
};

describe("inTurn", () => {
  it("lets the second site start once the first one answers, while the first goes on", async () => {
    const said: string[] = [];
    const first = inTurn(root, async (done) => {
      said.push("first starts");
      await sleep(60);
      said.push("first answers");
      done();
      await sleep(400);
      said.push("first ends");
    });
    const second = inTurn(root, async () => void said.push("second starts"));
    await Promise.all([first, second]);
    expect(said).toEqual(["first starts", "first answers", "second starts", "first ends"]);
    expect(console.log).toHaveBeenCalledExactlyOnceWith("The client's other site is starting. This one is next.");
    expect(existsSync(note)).toBe(false);
  });

  it("goes on after one that didn't start", async () => {
    await expect(inTurn(root, () => Promise.reject(new Error("The port is taken.")))).rejects.toThrow("The port is taken.");
    expect(await inTurn(root, () => Promise.resolve("started"))).toBe("started");
  });

  it("doesn't wait for a command that was stopped halfway", async () => {
    // No program has a number this high.
    leave("99999999");
    expect(await inTurn(root, () => Promise.resolve("started"))).toBe("started");
    // Or it has been far too long, whoever has that number now.
    leave(String(process.pid));
    utimesSync(note, new Date(0), new Date(0));
    expect(await inTurn(root, () => Promise.resolve("started"))).toBe("started");
  });
});
