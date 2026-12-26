import { describe, expect, it } from "vitest";
import { resolveSite, type SiteInfo } from "./config.js";
import { defineModule } from "./module.js";
import { definePreset } from "./preset.js";
import { absoluteUrl, businessStructuredData, pageMetaTags, robotsTxt, siteOrigin, sitemapXml, webManifest } from "./seo.js";

const catalog = defineModule({
  name: "catalog",
  package: "tueely",
  routes: [{ id: "catalog.index", path: "catalog", file: "dist/catalog.js" }],
});
const restaurant = definePreset({ name: "restaurant", businessType: "Restaurant", paths: { "catalog.index": "menu" } });

const site = (info: Partial<SiteInfo> = {}) =>
  resolveSite({
    site: {
      name: "Demo Kitchen",
      description: "North Indian cooking in Toronto.",
      image: "/og.jpg",
      url: "https://demo.example",
      ...info,
    },
    preset: restaurant,
    modules: [catalog],
  });

describe("siteOrigin and absoluteUrl", () => {
  it("prefers the site's url, then the request's address", () => {
    expect(siteOrigin(site({ url: "https://demo.example/some/path" }), "https://other.example/menu")).toBe("https://demo.example");
    expect(siteOrigin(site({ url: undefined }), "http://localhost:5173/menu?tag=vegan")).toBe("http://localhost:5173");
    expect(siteOrigin(site({ url: undefined }))).toBe("");
  });

  it("makes paths absolute and leaves full addresses alone", () => {
    expect(absoluteUrl("https://demo.example", "/og.jpg")).toBe("https://demo.example/og.jpg");
    expect(absoluteUrl("https://demo.example", "og.jpg")).toBe("https://demo.example/og.jpg");
    expect(absoluteUrl("https://demo.example", "https://cdn.example/og.jpg")).toBe("https://cdn.example/og.jpg");
  });
});

describe("pageMetaTags", () => {
  it("gives a page its title, description, address and preview", () => {
    expect(pageMetaTags(site(), "https://demo.example", { title: "Menu", path: "/menu" })).toEqual([
      { title: "Menu · Demo Kitchen" },
      { name: "description", content: "North Indian cooking in Toronto." },
      { tagName: "link", rel: "canonical", href: "https://demo.example/menu" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Demo Kitchen" },
      { property: "og:title", content: "Menu" },
      { property: "og:description", content: "North Indian cooking in Toronto." },
      { property: "og:url", content: "https://demo.example/menu" },
      { property: "og:image", content: "https://demo.example/og.jpg" },
      { property: "og:locale", content: "en_CA" },
      { name: "twitter:card", content: "summary_large_image" },
    ]);
  });

  it("links the app manifest once the admin is on", () => {
    const manifest = { tagName: "link", rel: "manifest", href: "/manifest.webmanifest" };
    expect(pageMetaTags(site(), "https://demo.example", { path: "/" })).not.toContainEqual(manifest);
    const withAdmin = resolveSite({ site: { name: "Demo Kitchen" }, modules: [], admin: true });
    expect(pageMetaTags(withAdmin, "https://demo.example", { path: "/" })).toContainEqual(manifest);
  });

  it("colours the phone's browser bar when the site has a theme colour", () => {
    expect(pageMetaTags(site({ themeColor: "#1d3f9a" }), "https://demo.example", { path: "/" })).toContainEqual({ name: "theme-color", content: "#1d3f9a" });
    expect(pageMetaTags(site(), "https://demo.example", { path: "/" }).some((tag) => tag.name === "theme-color")).toBe(false);
  });

  it("uses the business name alone on the home page", () => {
    const tags = pageMetaTags(site(), "https://demo.example", { path: "/" });
    expect(tags).toContainEqual({ title: "Demo Kitchen" });
    expect(tags).toContainEqual({ property: "og:title", content: "Demo Kitchen" });
  });

  it("lets a page bring its own description and picture", () => {
    const tags = pageMetaTags(site(), "https://demo.example", { title: "Visit", path: "/visit", description: "Find us.", image: "/visit.jpg" });
    expect(tags).toContainEqual({ name: "description", content: "Find us." });
    expect(tags).toContainEqual({ property: "og:image", content: "https://demo.example/visit.jpg" });
  });

  it("falls back to the tagline, then to no description", () => {
    expect(pageMetaTags(site({ description: undefined, tagline: "Since 1999" }), "", { path: "/" })).toContainEqual({
      name: "description",
      content: "Since 1999",
    });
    const bare = pageMetaTags(site({ description: undefined }), "", { path: "/" });
    expect(bare.some((tag) => tag.name === "description")).toBe(false);
  });

  it("leaves out addresses it can't make absolute", () => {
    const tags = pageMetaTags(site({ url: undefined }), "", { title: "Menu", path: "/menu" });
    expect(tags.some((tag) => tag.rel === "canonical" || tag.property === "og:url" || tag.property === "og:image")).toBe(false);
    expect(tags).toContainEqual({ name: "twitter:card", content: "summary" });
  });
});

describe("businessStructuredData", () => {
  it("gives a phone number written the local way its country's code", () => {
    const phone = (written: string) => businessStructuredData(site({ locale: "en-CA", contact: { phone: written } }), "https://demo.example").telephone;
    expect(phone("(416) 555-0123")).toBe("+14165550123");
    expect(phone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
    expect(phone("Ask at the bar")).toBe("Ask at the bar");
  });

  it("describes the business as schema.org sees it", () => {
    const data = businessStructuredData(
      site({
        logo: "/logo.svg",
        contact: {
          phone: "+1 416 555 0123",
          email: "hello@example.com",
          address: { street: "12 Example Street", city: "Toronto", region: "ON", postalCode: "M5V 2T6", country: "CA" },
        },
      }),
      "https://demo.example",
    );
    expect(data).toEqual({
      "@context": "https://schema.org",
      "@type": "Restaurant",
      name: "Demo Kitchen",
      description: "North Indian cooking in Toronto.",
      url: "https://demo.example/",
      logo: "https://demo.example/logo.svg",
      image: "https://demo.example/og.jpg",
      telephone: "+1 416 555 0123",
      email: "hello@example.com",
      address: {
        "@type": "PostalAddress",
        streetAddress: "12 Example Street",
        addressLocality: "Toronto",
        addressRegion: "ON",
        postalCode: "M5V 2T6",
        addressCountry: "CA",
      },
    });
  });

  it("lists opening hours: midnight as 23:59, and late nights closing the next day", () => {
    const data = businessStructuredData(site({ hours: { mon: "closed", tue: "11:30-14:30, 17:00-22:00", fri: "17:00-01:00", sun: "00:00-24:00" } }), "");
    expect(data.openingHoursSpecification).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Tuesday", opens: "11:30", closes: "14:30" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Tuesday", opens: "17:00", closes: "22:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Friday", opens: "17:00", closes: "01:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Sunday", opens: "00:00", closes: "23:59" },
    ]);
  });

  it("leaves out what the config doesn't have", () => {
    const data = businessStructuredData(site({ description: undefined, image: undefined }), "");
    expect(Object.keys(data)).toEqual(["@context", "@type", "name"]);
  });
});

describe("sitemap.xml and robots.txt", () => {
  it("lists each path on the origin, escaped", () => {
    expect(sitemapXml("https://demo.example", ["/", "/menu", "/a&b"])).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "  <url><loc>https://demo.example/</loc></url>\n" +
        "  <url><loc>https://demo.example/menu</loc></url>\n" +
        "  <url><loc>https://demo.example/a&amp;b</loc></url>\n" +
        "</urlset>\n",
    );
  });

  it("lets every crawler in and points to the sitemap", () => {
    expect(robotsTxt("https://demo.example")).toBe("User-agent: *\nAllow: /\n\nSitemap: https://demo.example/sitemap.xml\n");
  });

  it("lets them in, but points them nowhere, on a site they shouldn't show", () => {
    expect(robotsTxt("https://demo.example", false)).toBe("User-agent: *\nAllow: /\n");
  });
});

describe("webManifest", () => {
  it("names the site and opens it full screen from a home screen", () => {
    expect(webManifest(site({ name: "Demo Kitchen", logo: "/logo.svg", themeColor: "#1d3f9a" }))).toEqual({
      name: "Demo Kitchen",
      short_name: "Demo Kitchen",
      description: "North Indian cooking in Toronto.",
      lang: "en-CA",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: "#1d3f9a",
      background_color: "#ffffff",
      icons: [{ src: "/logo.svg", sizes: "any", type: "image/svg+xml" }],
    });
  });

  it("uses the site's icon over a wide logo", () => {
    expect(webManifest(site({ logo: "/logo-wide.png", icon: "/icon.svg" })).icons).toEqual([{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }]);
    expect(webManifest(site({ logo: "/logo-wide.png" })).icons).toEqual([{ src: "/logo-wide.png" }]);
  });

  it("shortens a long name for under the icon, and leaves out what the config doesn't have", () => {
    const manifest = webManifest(site({ name: "Northern Lights Kitchen", description: undefined }));
    expect(manifest.short_name).toBe("Northern");
    expect(manifest).not.toHaveProperty("description");
    expect(manifest).not.toHaveProperty("icons");
    expect(manifest).not.toHaveProperty("theme_color");
  });

  it("gives staff shortcuts to their full-screen pages and the admin", () => {
    const till = defineModule({
      name: "till",
      package: "tueely",
      routes: [{ id: "till.screen", path: "till", file: "dist/till.js", area: "staff" }],
      permissions: { "till.use": { label: "till.use" } },
      adminNav: [{ route: "till.screen", label: "till.title", permission: "till.use" }],
      vocabulary: { "till.title": "Till", "till.use": "Use the till" },
    });
    const withAdmin = resolveSite({ site: { name: "Demo Kitchen" }, modules: [till], admin: true });
    expect(webManifest(withAdmin).shortcuts).toEqual([
      { name: "Till", url: "/till" },
      { name: "Admin", url: "/admin" },
    ]);
    expect(webManifest(site())).not.toHaveProperty("shortcuts");
  });
});
