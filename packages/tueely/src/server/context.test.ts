import { RouterContextProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteConfig } from "../core/index.js";
import { testContext } from "../testing/index.js";
import { getPageMeta, getSiteData, getTueely } from "./context.js";

function contextFor(config: SiteConfig): RouterContextProvider {
  return testContext(config).context;
}

const config: SiteConfig = {
  site: {
    name: "Demo Kitchen",
    description: "North Indian cooking in Toronto.",
    timezone: "America/Toronto",
    hours: { mon: "closed", tue: "11:30-14:30, 17:00-22:00" },
    contact: { phone: "+1 416 555 0123", address: { street: "12 Example Street", city: "Toronto", region: "ON" } },
  },
  modules: [],
};

afterEach(() => {
  vi.useRealTimers();
});

describe("getTueely", () => {
  it("explains what's missing when the handler isn't set up", () => {
    expect(() => getTueely(new RouterContextProvider())).toThrow("workers/app.ts must export createTueelyHandler");
  });
});

describe("getSiteData", () => {
  it("gives the root layout the site, its navigation, hours and contact details", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00-05:00") }); // a Tuesday, at lunch
    const data = await getSiteData(contextFor(config), new Request("https://demo.example/"));
    expect(data.site.name).toBe("Demo Kitchen");
    expect(data.nav).toEqual([]);
    expect(data.hours?.status).toEqual({ open: true, label: "Open now", detail: "until 2:30\u00a0p.m." });
    expect(data.hours?.week[1]).toMatchObject({ name: "Tuesday", isToday: true });
    expect(data.contact?.phone).toEqual({ label: "Phone", text: "+1 416 555 0123", href: "tel:+14165550123" });
    expect(data.structuredData).toMatchObject({ "@type": "LocalBusiness", url: "https://demo.example/", telephone: "+1 416 555 0123" });
  });

  it("works out whether the business is open when the page is served", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00-05:00") }); // Monday: closed
    expect((await getSiteData(contextFor(config))).hours?.status).toEqual({
      open: false,
      label: "Closed now",
      detail: "opens tomorrow at 11:30\u00a0a.m.",
    });
  });

  it("gives null for hours and contact the config doesn't have", async () => {
    const data = await getSiteData(contextFor({ site: { name: "Plain" }, modules: [] }));
    expect(data.hours).toBeNull();
    expect(data.contact).toBeNull();
    expect(data.structuredData).toEqual({ "@context": "https://schema.org", "@type": "LocalBusiness", name: "Plain" });
  });
});

describe("getPageMeta", () => {
  it("uses the request's address and path, without the query string", () => {
    const tags = getPageMeta(contextFor(config), new Request("https://demo.example/menu?tag=vegan"), { title: "Menu" });
    expect(tags).toContainEqual({ title: "Menu · Demo Kitchen" });
    expect(tags).toContainEqual({ tagName: "link", rel: "canonical", href: "https://demo.example/menu" });
  });

  it("is the page's address, not its data's, for someone who came from another page of the site", () => {
    const canonical = (path: string) => getPageMeta(contextFor(config), new Request(`https://demo.example${path}`), { title: "Menu" }).find((tag) => "rel" in tag && tag.rel === "canonical");
    expect(canonical("/menu.data?_routes=catalog.index")).toMatchObject({ href: "https://demo.example/menu" });
    expect(canonical("/_.data")).toMatchObject({ href: "https://demo.example/" });
  });

  it("prefers the site's url to the address the request came in on", () => {
    const context = contextFor({ ...config, site: { ...config.site, url: "https://demo.example" } });
    const tags = getPageMeta(context, new Request("https://tueely-demo.workers.dev/visit"), { title: "Visit" });
    expect(tags).toContainEqual({ property: "og:url", content: "https://demo.example/visit" });
  });
});

describe("getSiteData: the owner's changes", () => {
  it("uses the hours and holidays the owner set in the admin, and their announcement", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00-05:00") }); // a Tuesday, at lunch
    const { context, tueely } = testContext(config);
    await tueely.settings.set("core.hours", { tue: "09:00-11:00", wed: "09:00-11:00" });
    await tueely.settings.set("core.specialHours", [{ date: "2026-12-31", hours: "closed", note: "Staff training" }]);
    await tueely.settings.set("core.announcement", "  Closed next Thursday.  ");
    const data = await getSiteData(context);
    expect(data.hours?.status).toMatchObject({ open: false, detail: "opens tomorrow at 9:00\u00a0a.m." });
    expect(data.hours?.changes.map((day) => day.note)).toEqual(["Staff training"]);
    expect(data.announcement).toBe("Closed next Thursday.");
    expect(data.structuredData).toMatchObject({
      openingHoursSpecification: [
        { dayOfWeek: "Tuesday", opens: "09:00" },
        { dayOfWeek: "Wednesday", opens: "09:00" },
      ],
    });
  });

  it("falls back to the config's hours when the saved ones can't be read", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00-05:00") });
    const { context, tueely } = testContext(config);
    await tueely.db.prepare("INSERT INTO core_settings (key, value) VALUES ('core.hours', ?)").bind(JSON.stringify({ tue: "nonsense" })).run();
    expect((await getSiteData(context)).hours?.status.open).toBe(true);
  });
});
