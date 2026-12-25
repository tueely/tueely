import { describe, expect, it } from "vitest";
import type { SiteInfo } from "../../../core/index.js";
import { renderPage, testContext, testDatabase } from "../../../testing/index.js";
import { gallery } from "../../gallery/index.js";
import { website } from "../index.js";
import VisitPage, { loader } from "./visit.js";

async function open(site: Partial<SiteInfo>) {
  const { db, sqlite } = testDatabase("gallery", "website");
  sqlite.exec("INSERT INTO gallery_photos (id, image_url, alt, is_featured) VALUES ('a', '/room-800x600.webp', 'The room', 1)");
  const { context } = testContext({ site: { name: "Demo Kitchen", ...site }, modules: [gallery(), website()] }, { db });
  const page = await renderPage(context, [{ id: "visit", path: "/visit", loader, Component: VisitPage }], "https://demo.example/visit");
  if (page instanceof Response) throw new Error("expected a page");
  return page.html;
}

describe("the page about where the business is", () => {
  it("says the address big, with a button for directions, the phone and email", async () => {
    const html = await open({
      contact: { phone: "(416) 555-0123", email: "hello@example.com", address: { street: "12 Example Street", city: "Toronto", region: "ON", country: "CA" } },
      hours: { mon: "09:00-17:00" },
    });
    expect(html).toMatch(/<p class="display-lg[^"]*">12 Example Street, Toronto, ON<\/p>/);
    expect([...html.matchAll(/<a href="([^"]+)"/g)].map((match) => match[1]).filter((href) => /^(https:|tel:|mailto:)/.test(href!))).toEqual([
      expect.stringMatching(/^https:\/\/www\.google\.com\/maps/),
      "tel:+14165550123",
      "mailto:hello@example.com",
    ]);
    // On a phone the hours come before the photos, so they do in the page too.
    expect(html.indexOf("Monday")).toBeLessThan(html.indexOf("/room-800x600.webp"));
  });

  it("does without an address, for a business that has none to visit", async () => {
    const html = await open({ contact: { email: "hello@example.com" } });
    expect(html).toContain("mailto:hello@example.com");
    expect(html).not.toContain('<p class="display-lg');
    expect(await open({})).toContain("<h1");
  });
});
