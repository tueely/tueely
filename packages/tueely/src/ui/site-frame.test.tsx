import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { resolveSite } from "../core/index.js";
import { SiteFooter } from "./site-footer.js";
import { SiteHeader, type SiteHeaderProps } from "./site-header.js";
import { SiteLogo } from "./site-logo.js";

const { site } = resolveSite({ site: { name: "Demo Kitchen", tagline: "Since 1999", logo: "/logo.svg" }, modules: [] });
const nav = [
  { href: "/", label: "Home" },
  { href: "/menu", label: "Menu" },
];

describe("SiteHeader", () => {
  const render = (at: string, props: Partial<SiteHeaderProps> = {}) =>
    renderToStaticMarkup(
      <MemoryRouter initialEntries={[at]}>
        <SiteHeader site={site} nav={nav} {...props}>
          <span>Open now</span>
        </SiteHeader>
      </MemoryRouter>,
    );
  /** The bar itself, without the menu phones open. */
  const bar = (html: string) => html.slice(0, html.indexOf('id="site-menu"'));

  it("links the logo and name home, and shows the tagline, navigation and children", () => {
    const html = bar(render("/menu"));
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*><img src="\/logo.svg" alt=""[^>]*\/><span[^>]*><span[^>]*>Demo Kitchen<\/span><span[^>]*>Since 1999<\/span><\/span><\/a>/);
    expect(html).toContain('<nav aria-label="Main"');
    expect(html).toContain("<span>Open now</span>");
  });

  it("scrolls away with the page, and has its tagline, unless a site says otherwise", () => {
    expect(render("/")).not.toMatch(/<header[^>]*(sticky|data-sticky-header)/);
    const html = render("/", { sticky: true, tagline: false });
    expect(html).toMatch(/<header data-sticky-header=""[^>]* class="[^"]*sticky top-0/);
    expect(html).not.toContain("Since 1999");
  });

  it("names the site in the logo when the logo stands alone", () => {
    expect(bar(render("/menu", { logoOnly: true }))).toMatch(/<img src="\/logo.svg" alt="Demo Kitchen"/);
  });

  it("shows the logo over the brand colour the way the site says", () => {
    /** The logo, with its tile when it has one. */
    const logo = (html: string) => /<a [^>]*href="\/"[^>]*>(.*?\/logo\.svg"[^>]*>)/.exec(bar(html))![1];
    const at = (logoStyle?: "tile" | "white" | "plain") => logo(render("/", { tone: "brand", site: { ...site, ...(logoStyle ? { logoStyle } : {}) } }));
    expect(at()).toContain("bg-white");
    expect(at("tile")).toBe(at());
    expect(at("white")).toContain("invert");
    expect(at("plain")).not.toMatch(/bg-white|invert/);
    // On the page's own colour it's as it was drawn.
    expect(logo(render("/", { site: { ...site, logoStyle: "white" } }))).not.toMatch(/bg-white|invert/);
  });

  it("puts a logo that's shown as it is on a piece of the sign where it's dark, or a black one couldn't be seen", () => {
    const at = (style: "tile" | "white" | "plain") => renderToStaticMarkup(<SiteLogo src="/logo.svg" on="dark" style={style} className="h-10" />);
    expect(at("plain")).toContain("bg-(--page-sign)");
    expect(at("tile")).toContain("bg-white");
    expect(at("white")).toContain("invert");
  });

  it("leaves the name to a logo that has it", () => {
    const html = bar(render("/menu", { site: { ...site, logoHasName: true } }));
    expect(html).toContain('<img src="/logo.svg" alt="Demo Kitchen"');
    expect(html).not.toContain(">Demo Kitchen<");
  });

  it("marks the page you're on, and Home only on the home page", () => {
    const onMenu = render("/menu");
    expect(onMenu).toMatch(/aria-current="page"[^>]*href="\/menu"/);
    expect(onMenu).not.toMatch(/aria-current="page"[^>]*href="\/"/);
    expect(render("/")).toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("keeps the first links in the bar and the rest under More, with every one in the phone menu", () => {
    const links = ["One", "Two", "Three", "Four"].map((label) => ({ label, href: `/${label.toLowerCase()}` }));
    const html = render("/", { nav: links, shown: 2 });
    const more = bar(html).split("<details")[1] ?? "";
    expect(more).toContain("Three");
    expect(more).toContain("Four");
    expect(more).not.toContain("One");
    const phone = html.slice(html.indexOf('id="site-menu"'));
    for (const { label } of links) expect(phone).toContain(label);
  });

  it("never leaves one link alone under More because of how many there are", () => {
    const links = ["One", "Two", "Three"].map((label) => ({ label, href: `/${label.toLowerCase()}` }));
    expect(bar(render("/", { nav: links, shown: 2 }))).not.toContain("<details");
  });

  it("puts what people come to do at the end of the bar", () => {
    const html = bar(render("/", { actions: [{ href: "/order", label: "Order online" }, { href: "/book", label: "Book a table" }] }));
    expect(html).toContain('href="/order"');
    expect(html).toContain('href="/book"');
  });

  it("says a thing once: a link that's a button already isn't in the menus too", () => {
    const links = [...nav, { href: "/book", label: "Book a table" }, { href: "/shop", label: "Shop" }];
    const html = render("/", { nav: links, actions: [{ href: "/order", label: "Order online" }, { href: "/book", label: "Book a table" }] });
    const [inBar, onPhone] = html.split('id="site-menu"') as [string, string];
    for (const part of [inBar, onPhone]) expect(part.match(/Book a table/g)).toHaveLength(1);
    // One with other words says something else.
    expect(bar(render("/", { nav: links, actions: [{ href: "/shop", label: "Buy a gift card" }] }))).toContain(">Shop<");
  });
});

describe("SiteFooter", () => {
  it("shows its children above the copyright line", () => {
    const html = renderToStaticMarkup(
      <SiteFooter site={site}>
        <p>12 Example Street</p>
      </SiteFooter>,
    );
    expect(html).toContain("<p>12 Example Street</p>");
    expect(html).toMatch(/© \d{4} Demo Kitchen/);
  });

  it("stays light around a site's own children, and is dark with its own columns", () => {
    const own = renderToStaticMarkup(
      <SiteFooter site={site}>
        <h2 className="text-foreground">Opening hours</h2>
      </SiteFooter>,
    );
    expect(own).toContain("bg-muted");
    expect(own).not.toContain("on-ink");
    const full = renderToStaticMarkup(
      <MemoryRouter>
        <SiteFooter site={site} nav={[]} />
      </MemoryRouter>,
    );
    expect(full).toContain("on-ink");
  });
});
