import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveSite } from "../core/index.js";
import { SiteFooter } from "./site-footer.js";

describe("SiteFooter", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the year in the site's timezone around New Year", () => {
    // 2027-01-01 01:00 UTC is still 2026 in Toronto, already 2027 in Tokyo.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T01:00:00Z"));

    const { site: toronto } = resolveSite({ site: { name: "Demo", timezone: "America/Toronto" }, modules: [] });
    expect(renderToStaticMarkup(<SiteFooter site={toronto} />)).toContain("© 2026 Demo");

    const { site: tokyo } = resolveSite({ site: { name: "Demo", timezone: "Asia/Tokyo" }, modules: [] });
    expect(renderToStaticMarkup(<SiteFooter site={tokyo} />)).toContain("© 2027 Demo");
  });
});
