import { Outlet } from "react-router";
import { describe, expect, it } from "vitest";
import { signedIn, testContext, testDatabase } from "../testing/index.js";
import { fullRows } from "./charts.js";
import { listPages, type AdminLink } from "./data.js";
import { findPages } from "./finder.js";
import { readDayTimes, writeDayTimes } from "./hours-field.js";
import { ADMIN_LAYOUT_ID } from "./parts.js";
import * as homePage from "./routes/home.js";
import * as layout from "./routes/layout.js";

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
  async function open(rootData: object) {
    const owner = await signedIn({ site: { name: "Demo Kitchen", timezone: "America/Toronto" }, modules: [] }, db, { id: "ada", name: "Ada Bell", role: "owner" });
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
});
