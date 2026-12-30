// Where the other of a business's two sites is, and whether the real one is
// there yet.
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineConfig, resolveSite, type SiteEnv } from "../core/index.js";
import { createModules } from "../features/index.js";
import { isRealSiteOpen, openRealSite, otherSiteAddress } from "./other-site.js";

const config = defineConfig({ site: { name: "Demo", url: "https://demo.example", testUrl: "https://test.demo.example" }, modules: createModules(["website"]), admin: true });
const on = (env: SiteEnv, own = false, given = config) => ({ site: resolveSite(given, { env }), mode: "production", env: own ? { LOCAL_SIGN_IN: "yes" } : {} });

describe("where the other site opens", () => {
  it("is its address online", () => {
    expect(otherSiteAddress(on("dev"), new Request("https://test.demo.example/admin"))).toBe("https://demo.example");
    expect(otherSiteAddress(on("prod"), new Request("https://demo.example/admin"))).toBe("https://test.demo.example");
    // Also from an address that isn't the site's own.
    expect(otherSiteAddress(on("prod"), new Request("https://tueely-demo-prod.somebody.workers.dev/admin"))).toBe("https://test.demo.example");
  });

  it("is the port beside this one's on somebody's own computer", () => {
    expect(otherSiteAddress(on("dev", true), new Request("http://localhost:5173/admin?a=1"))).toBe("http://localhost:5174");
    expect(otherSiteAddress(on("prod", true), new Request("http://127.0.0.1:5314/"))).toBe("http://127.0.0.1:5313");
    expect(otherSiteAddress({ ...on("dev"), mode: "development" }, new Request("http://localhost:5173/"))).toBe("http://localhost:5174");
    // What's said on that computer means nothing at another address.
    expect(otherSiteAddress(on("dev", true), new Request("https://test.demo.example/"))).toBe("https://demo.example");
  });

  it("is nowhere for a business with one site", () => {
    const alone = defineConfig({ ...config, site: { name: "Demo", testUrl: "https://test.demo.example" } });
    for (const own of [true, false]) expect(otherSiteAddress(on("dev", own, alone), new Request("http://localhost:5173/"))).toBeNull();
  });
});

describe("whether the real site is there yet", () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = async (answer: () => Response) => {
    const asked = vi.fn(async (_address: string, _init: RequestInit) => answer());
    vi.stubGlobal("fetch", asked);
    const isOpen = await isRealSiteOpen(on("dev"), "https://demo.example");
    expect(asked.mock.calls[0]).toMatchObject(["https://demo.example/admin", { redirect: "manual" }]);
    return isOpen;
  };
  const leadsTo = (Location: string) => () => new Response(null, { status: 302, headers: { Location } });
  const says = (status: number) => () => new Response("", { status });
  const fails = (name: string) => () => {
    throw Object.assign(new Error("no answer"), { name });
  };

  it("is once its admin asks people to sign in", async () => {
    expect(await answers(leadsTo("/admin/sign-in?next=%2Fadmin"))).toBe(true);
    expect(await answers(leadsTo("https://demo.example/admin/sign-in"))).toBe(true);
  });

  it("isn't while the address leads nowhere, or to what was there before", async () => {
    for (const answer of [says(200), says(404), says(530), leadsTo("/login"), leadsTo("https://www.demo.example/admin"), fails("TypeError")]) expect(await answers(answer)).toBe(false);
  });

  it("can be at its second address first, until its own leads to it", async () => {
    const two = defineConfig({ ...config, site: { ...config.site, secondUrl: "https://demo.main.example" } });
    const here = new Request("https://test.demo.example/admin");
    const at = (...open: string[]) => vi.stubGlobal("fetch", async (address: string) => (open.includes(new URL(address).origin) ? leadsTo("/admin/sign-in")() : says(200)()));
    at("https://demo.main.example");
    expect(await openRealSite(on("dev", false, two), here)).toBe("https://demo.main.example");
    expect(await openRealSite(on("dev"), here)).toBeNull();
    at("https://demo.example", "https://demo.main.example");
    expect(await openRealSite(on("dev", false, two), here)).toBe("https://demo.example");
    // On somebody's own computer the real site is on that computer, or nowhere.
    at("https://demo.main.example");
    expect(await openRealSite(on("dev", true, two), new Request("http://localhost:5173/admin"))).toBeNull();
  });

  it("is taken to be when that can't be told", async () => {
    for (const answer of [says(403), says(429), says(503), fails("TimeoutError")]) expect(await answers(answer)).toBe(true);
  });
});
