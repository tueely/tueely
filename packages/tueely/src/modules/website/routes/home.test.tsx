import { describe, expect, it } from "vitest";
import { renderPage, testContext, testDatabase } from "../../../testing/index.js";
import { gallery } from "../../gallery/index.js";
import { website } from "../index.js";
import HomePage, { loader } from "./home.js";

/** The home page of a site with so many photos to show off. */
async function open(photos: number) {
  const { db, sqlite } = testDatabase("gallery", "website");
  for (let index = 1; index <= photos; index += 1) sqlite.prepare("INSERT INTO gallery_photos (id, image_url, alt, is_featured) VALUES (?, ?, ?, 1)").run(`p${index}`, `/room-${index}.webp`, `Room ${index}`);
  const { context } = testContext({ site: { name: "Demo Kitchen" }, modules: [gallery(), website()] }, { db });
  const page = await renderPage(context, [{ id: "home", path: "/", loader, Component: HomePage }], "https://demo.example/");
  if (page instanceof Response) throw new Error("expected a page");
  return page.html;
}

describe("the home page's photos", () => {
  /** Whether the row of photos comes after the box with the page's margins, not at the end of what's in it. */
  const isWide = (html: string) => /<\/a><\/div><\/div><ul class="[^"]*snap-mandatory/.test(html);

  it("go from edge to edge of the window when there are enough to fill it", async () => {
    expect(isWide(await open(4))).toBe(true);
    const few = await open(3);
    expect(few).toContain("/room-3.webp");
    expect(isWide(few)).toBe(false);
  });

  it("are six at most, and none leaves no heading without photos", async () => {
    const many = await open(8);
    expect(many.match(/\/room-\d\.webp/g)).toHaveLength(6);
    expect(await open(0)).not.toContain("snap-mandatory");
  });
});
