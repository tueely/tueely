import { describe, expect, it } from "vitest";
import { pageUrl } from "./address.js";

const page = (address: string) => {
  const { pathname, search } = pageUrl({ url: `https://demo.example${address}` });
  return `${pathname}${search}`;
};

describe("pageUrl", () => {
  it("is the page's address when the browser only asks for its data", () => {
    expect(page("/about.data")).toBe("/about");
    expect(page("/admin/orders/12.data?_routes=ordering.adminOrder")).toBe("/admin/orders/12");
    expect(page("/admin/orders.data?view=all&_routes=root%2Cordering.board&page=2")).toBe("/admin/orders?view=all&page=2");
  });

  it("knows the home page's, and a page with a slash on the end", () => {
    expect(page("/_.data")).toBe("/");
    expect(page("/_.data?tag=vegan")).toBe("/?tag=vegan");
    expect(page("/_root.data")).toBe("/");
    expect(page("/about/_.data")).toBe("/about/");
  });

  it("leaves a page's own address as it is", () => {
    for (const address of ["/", "/about", "/menu?tag=vegan&q=pie%20crust", "/data", "/files/list.data.pdf"]) expect(page(address)).toBe(address);
    expect(pageUrl(new Request("https://demo.example/about.data")).origin).toBe("https://demo.example");
  });
});
