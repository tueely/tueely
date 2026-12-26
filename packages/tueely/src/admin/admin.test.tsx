import { Outlet } from "react-router";
import { describe, expect, it } from "vitest";
import type { SiteConfig } from "../core/index.js";
import { renderPage, rows, signedIn, testContext, testDatabase } from "../testing/index.js";
import { fullRows } from "./charts.js";
import { listPages, type AdminLink } from "./data.js";
import { findPages } from "./finder.js";
import { readDayTimes, writeDayTimes } from "./hours-field.js";
import { LockedProvider } from "./locked.js";
import { ADMIN_LAYOUT_ID } from "./parts.js";
import { RowsEditor } from "./rows-editor.js";
import * as homePage from "./routes/home.js";
import * as layout from "./routes/layout.js";
import * as lookPage from "./routes/look.js";

describe("fullRows", () => {
  it("fills every row of the grid, on a phone and on a computer", () => {
    for (let count = 1; count <= 12; count++) {
      const boxes = fullRows(count);
      expect(boxes).toHaveLength(count);
      const total = (pattern: RegExp) => boxes.reduce((sum, look) => sum + Number(pattern.exec(look)?.[1]), 0);
      expect(total(/^col-span-(\d+)/) % 12, `${count} on a phone`).toBe(0);
      expect(total(/lg:col-span-(\d+)/) % 12, `${count} on a computer`).toBe(0);
    }
  });
});

describe("the page finder", () => {
  const link = (label: string, groupLabel: string, description = "") => ({ label, groupLabel, description, href: `/${label}` }) as unknown as AdminLink & { groupLabel: string };
  const links = [link("Orders", "Sell", "New orders as they come in"), link("Order history", "Sell"), link("Opening hours", "Settings", "When you take orders"), link("Reorder photos", "Website")];
  const found = (typed: string) => findPages(links, typed).map((entry) => entry.label);

  it("puts pages that start with what was typed first, then those that have it, then what they're about", () => {
    expect(found("order")).toEqual(["Orders", "Order history", "Reorder photos", "Opening hours"]);
  });
  it("needs every word, in any order and in the group's name too", () => {
    expect(found("history sell")).toEqual(["Order history"]);
    expect(found("history website")).toEqual([]);
    expect(found("  ")).toHaveLength(4);
  });
  it("doesn't mind which apostrophe, or a missing accent", () => {
    const pages = [link("What’s on", "Website"), link("Café", "Website")];
    expect(findPages(pages, "what's").map((entry) => entry.label)).toEqual(["What’s on"]);
    expect(findPages(pages, "cafe").map((entry) => entry.label)).toEqual(["Café"]);
  });
});

describe("a long list, a page at a time", () => {
  const { context } = testContext({ site: { name: "Demo" }, modules: [], admin: true });
  const at = (query: string) => listPages(context, new Request(`https://demo.example/admin/things${query}`), 2);

  it("asks for one more than it shows, to know there's another page", () => {
    const { offset, limit, take } = at("?q=ada&page=3");
    expect({ offset, limit }).toEqual({ offset: 4, limit: 3 });
    const { rows, pager } = take(["e", "f", "g"]);
    expect(rows).toEqual(["e", "f"]);
    // A search stays a search.
    expect(pager.previous?.href).toBe("?q=ada&page=2");
    expect(pager.next?.href).toBe("?q=ada&page=4");
  });
  it("has no links around a list that fits, and shrugs off a page that isn't one", () => {
    for (const query of ["", "?page=0", "?page=-2", "?page=lots"]) {
      const { offset, take } = at(query);
      expect(offset).toBe(0);
      expect(take(["a", "b"]).pager).toMatchObject({ previous: null, next: null });
    }
    expect(at("?page=2").take(["c"]).pager.previous?.href).toBe("?");
  });
});

describe("a page someone else has open", () => {
  const rows = [{ id: "one", title: "PayPal" }];
  const drawn = async (locked: boolean) => {
    const Component = () => (
      <LockedProvider value={locked}>
        <RowsEditor rows={rows} onChange={() => {}} name={(row) => row.title} opens>
          {() => null}
        </RowsEditor>
      </LockedProvider>
    );
    const page = await renderPage(testContext({ site: { name: "Demo" }, modules: [], admin: true }).context, [{ id: "page", path: "/page", Component }], "https://demo.example/page");
    if (page instanceof Response) throw new Error("expected a page");
    return page.html;
  };

  it("can still be read: a real button would be off, so what opens a row is something else", async () => {
    expect(await drawn(false)).toMatch(/<button type="button" aria-expanded="false"/);
    expect(await drawn(true)).toMatch(/<div role="button" tabindex="0" aria-expanded="false"/i);
  });
  it("can't be put in another order", async () => {
    expect(await drawn(false)).toContain('draggable="true"');
    expect(await drawn(true)).toContain('draggable="false"');
  });
});

describe("a day's opening hours", () => {
  it("goes into boxes and back the same", () => {
    for (const text of ["11:30-14:30, 17:00-22:00", "09:00-24:00", "closed"]) expect(writeDayTimes(readDayTimes(text))).toBe(text);
    expect(readDayTimes("9:00-17:00")).toEqual({ open: true, ranges: [{ from: "09:00", to: "17:00" }] });
    // Midnight in a time box is 00:00.
    expect(readDayTimes("18:00-24:00").ranges).toEqual([{ from: "18:00", to: "00:00" }]);
  });
  it("suggests times for a closed day, without opening it", () => {
    expect(readDayTimes("closed")).toEqual({ open: false, ranges: [{ from: "09:00", to: "17:00" }] });
    expect(writeDayTimes({ open: true, ranges: [{ from: "09:00", to: "" }] })).toBe("closed");
  });
});

describe("the admin's frame", () => {
  const { db } = testDatabase();
  /** The admin's home page, inside a site's own root layout. */
  async function open(rootData: object, more: Partial<SiteConfig> = {}) {
    const owner = await signedIn({ site: { name: "Demo Kitchen", timezone: "America/Toronto" }, modules: [], ...more }, db, { id: "ada", name: "Ada Bell", role: "owner" });
    const routes = [
      {
        id: "root",
        loader: () => rootData,
        Component: () => <Outlet />,
        children: [{ id: ADMIN_LAYOUT_ID, path: "/admin", loader: layout.loader, Component: layout.default, children: [{ id: "core.admin", index: true, loader: homePage.loader, Component: homePage.default }] }],
      },
    ];
    const page = await owner.open(routes as never, "/admin");
    if (page instanceof Response) throw new Error("expected a page");
    return page.html;
  }

  it("greets whoever is signed in, with every page they can open", async () => {
    const html = await open({ look: "" });
    expect(html).toMatch(/Good (morning|afternoon|evening), Ada/);
    for (const path of ["/admin/look", "/admin/features", "/admin/team", "/admin/settings"]) expect(html).toContain(`href="${path}"`);
    expect(html).toContain("1 of 4 done");
  });

  it("leaves out the Look page on a site with a layout of its own, which wouldn't show the look", async () => {
    const html = await open({ announcement: "" });
    expect(html).not.toContain('href="/admin/look"');
    expect(html).toContain('href="/admin/features"');
    expect(html).toContain("1 of 3 done");
  });

  it("keeps on its list that search engines don't show the site yet, and says nothing of it on one they do", async () => {
    const step = "Let search engines show the site";
    expect(await open({ look: "" })).not.toContain(step);
    const html = await open({ look: "" }, { settings: { "core.showInSearch": false } });
    expect(html).toContain(step);
    expect(html).toContain("1 of 5 done");
  });
});

describe("the Look page", () => {
  const routes = [{ id: "core.look", path: "/admin/look", loader: lookPage.loader, action: lookPage.action, Component: lookPage.default }] as never;
  const at = async (site: { logo?: string; logoStyle?: "white"; logoHasName?: boolean; pageTops?: "plain" }) => {
    const { db, sqlite } = testDatabase();
    const owner = await signedIn({ site: { name: "Demo Kitchen", ...site }, modules: [] }, db, { id: "ada", name: "Ada Bell", role: "owner" });
    return {
      owner,
      saved: () => JSON.parse(rows<{ value: string }>(sqlite, "SELECT value FROM core_settings WHERE key = 'core.look'")[0]!.value) as unknown,
      html: async () => {
        const page = await owner.open(routes, "/admin/look");
        if (page instanceof Response) throw new Error("expected a page");
        return page.html;
      },
    };
  };

  it("keeps how the logo is shown on the brand colour, and whether it has the name in it", async () => {
    const { owner, saved, html } = await at({ logo: "/logo.svg", logoStyle: "white", logoHasName: true });
    // It starts as the site has it.
    expect(await html()).toMatch(/<input[^>]*name="logoStyle"[^>]*checked=""[^>]*value="white"/);
    await owner.send(routes, "/admin/look", { look: "harbour", corners: "round", logoStyle: "plain" });
    expect(saved()).toEqual({ name: "harbour", corners: "round", logoStyle: "plain", logoHasName: false });
    expect(await html()).toMatch(/<input[^>]*name="logoStyle"[^>]*checked=""[^>]*value="plain"/);
    await owner.send(routes, "/admin/look", { look: "harbour", corners: "round", logoStyle: "upside down", logoHasName: "on" });
    expect(saved()).toEqual({ name: "harbour", corners: "round", logoHasName: true });
  });

  it("doesn't ask about a logo there isn't", async () => {
    const { html } = await at({});
    expect(await html()).not.toContain('name="logoStyle"');
  });

  it("asks how the pages start, and keeps the answer", async () => {
    const chosen = (html: string) => /<input[^>]*name="tops"[^>]*checked=""[^>]*value="(\w+)"/.exec(html)?.[1];
    const { owner, saved, html } = await at({ pageTops: "plain" });
    expect(chosen(await html())).toBe("plain");
    await owner.send(routes, "/admin/look", { look: "site", tops: "painted" });
    expect(saved()).toEqual({ tops: "painted" });
    expect(chosen(await html())).toBe("painted");
    // One there isn't leaves it to the site again.
    await owner.send(routes, "/admin/look", { look: "site", tops: "striped" });
    expect(chosen(await html())).toBe("plain");
  });
});
