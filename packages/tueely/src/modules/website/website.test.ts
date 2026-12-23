import { describe, expect, it } from "vitest";
import { address, HOME_SECTIONS, readHome } from "./home.js";
import { arrangeMenu, siteMenu } from "./menu.js";

describe("readHome", () => {
  it("gives a whole home page from nothing", () => {
    const home = readHome(undefined);
    expect(home.hero).toEqual({ layout: "photo", sign: "", text: "", photo: "", photoAlt: "" });
    expect(home.story.link).toBeNull();
    expect(home.sections.map((section) => section.id)).toEqual([...HOME_SECTIONS]);
    expect(home.sections.every((section) => section.on)).toBe(true);
  });

  it("keeps the owner's order, and puts a section added later where a new site has it", () => {
    const home = readHome({ sections: [{ id: "visit" }, { id: "featured", on: false, title: "What's good" }, { id: "nonsense" }, { id: "visit" }] });
    expect(home.sections[0]).toEqual({ id: "today", on: true, title: "" });
    expect(home.sections.findIndex((section) => section.id === "visit")).toBeLessThan(home.sections.findIndex((section) => section.id === "featured"));
    expect(home.sections.find((section) => section.id === "featured")).toEqual({ id: "featured", on: false, title: "What's good" });
    expect(home.sections.map((section) => section.id).indexOf("services")).toBe(home.sections.map((section) => section.id).indexOf("featured") + 1);
    expect(new Set(home.sections.map((section) => section.id)).size).toBe(HOME_SECTIONS.length);
  });

  it("drops photos and links that could run something", () => {
    const home = readHome({ hero: { photo: "javascript:alert(1)", layout: "spinning" }, story: { photos: [{ src: "/a.webp", alt: "A" }, { src: "//evil.example" }, "x"], link: { label: "Go", href: "data:text/html,hi" } } });
    expect(home.hero).toMatchObject({ photo: "", layout: "photo" });
    expect(home.story.photos).toEqual([{ src: "/a.webp", alt: "A" }]);
    expect(home.story.link).toBeNull();
  });
});

describe("address", () => {
  it("takes a path on the site or an https address", () => {
    expect(address(" /photos/a.webp ")).toBe("/photos/a.webp");
    expect(address("https://example.com/a.webp")).toBe("https://example.com/a.webp");
    for (const bad of ["http://example.com", "//example.com", "a.webp", '/a"onload', 5]) expect(address(bad)).toBe("");
  });
});

describe("the menu", () => {
  const links = [
    { href: "/menu", label: "Menu" },
    { href: "/events", label: "Events" },
    { href: "/privacy", label: "Privacy", place: "footer" as const },
  ];

  it("is as the modules have it until the owner arranges it", () => {
    expect(siteMenu(links, undefined)).toEqual(links);
  });

  it("follows the owner, and adds links they haven't placed yet after theirs", () => {
    const stored = [{ href: "/events", place: "header" }, { href: "/gone", place: "header" }, { href: "/privacy", place: "hidden" }];
    expect(siteMenu(links, stored)).toEqual([{ href: "/events", label: "Events" }, { href: "/menu", label: "Menu" }]);
    expect(arrangeMenu(links, stored).map((entry) => entry.place)).toEqual(["header", "hidden", "header"]);
  });
});
