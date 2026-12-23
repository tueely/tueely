import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import * as icons from "./icons.js";

const all = Object.entries(icons).filter((entry): entry is [string, icons.IconComponent] => entry[0].startsWith("Icon") && typeof entry[1] === "function");

describe("icons", () => {
  it("each draw something", () => {
    expect(all.length).toBeGreaterThan(70);
    for (const [name, Icon] of all) {
      const shape = renderToStaticMarkup(createElement(Icon, {})).replace(/^<svg[^>]*>|<\/svg>$/g, "");
      expect(shape, name).toMatch(/<(path|circle|rect|line|polyline|ellipse|polygon) /);
    }
  });

  it("are hidden from screen readers unless they mean something", () => {
    expect(renderToStaticMarkup(<icons.IconStar />)).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(<icons.IconStar label="Favourite" />)).toContain('role="img" aria-label="Favourite"');
  });
});
