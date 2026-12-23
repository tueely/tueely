import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, letterIcon, LOOK_NAMES, LOOKS, lookCss, lookPalette, paletteFrom, readLook, type Palette } from "./look.js";

const readable = (palette: Palette) => {
  expect(contrast(palette.foreground, palette.background)).toBeGreaterThanOrEqual(7);
  expect(contrast(palette.mutedForeground, palette.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.mutedForeground, palette.muted)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.primaryForeground, palette.primary)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.link, palette.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.link, palette.muted)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.accentForeground, palette.accent)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.inkForeground, palette.ink)).toBeGreaterThanOrEqual(7);
  expect(contrast(palette.chart, palette.background)).toBeGreaterThanOrEqual(3);
  expect(contrast(palette.chart, palette.background)).toBeLessThanOrEqual(9);
};

describe("ready-made looks", () => {
  it.each(LOOK_NAMES)("%s can be read", (name) => readable(LOOKS[name]));

  it.each(LOOK_NAMES)("%s has the same colours in its CSS file", (name) => {
    const css = readFileSync(new URL(`../../themes/${name}.css`, import.meta.url), "utf8");
    for (const [key, value] of Object.entries(LOOKS[name])) {
      const token = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      expect(css).toContain(`--color-${token}: ${value};`);
    }
  });
});

describe("a look from one brand colour", () => {
  it.each(["#f4a52a", "#ffd400", "#1f6feb", "#0a0a0a", "#ff2d55", "#7fd1ae", "#ffffff", "#6b4f3a", "#808080"])("%s can be read", (brand) => readable(paletteFrom(brand)));

  it("uses the brand colour as it is", () => {
    expect(paletteFrom("#1F6FEB").primary).toBe("#1f6feb");
    expect(paletteFrom("#1AF")).toEqual(paletteFrom("#11aaff"));
  });
});

describe("readLook", () => {
  it("keeps what makes sense and drops the rest", () => {
    expect(readLook({ name: "harbour", brand: "#1F6FEB", corners: "round", logo: "/media/a.png" })).toEqual({ name: "harbour", brand: "#1f6feb", corners: "round", logo: "/media/a.png" });
    expect(readLook({ name: "neon", brand: "red;}body{display:none", corners: "spiky", logo: "javascript:alert(1)" })).toEqual({});
    expect(readLook(null)).toEqual({});
    expect(readLook("marigold")).toEqual({});
  });
});

describe("letterIcon", () => {
  it("is a picture of the first letter or digit, whatever is around it", () => {
    const picture = (name: string) => decodeURIComponent(letterIcon(name, LOOKS.harbour) ?? "");
    expect(picture("'the' Oven")).toContain(">T</text>");
    expect(picture("88 Noodles")).toContain(">8</text>");
    expect(picture("<b>&")).toContain(">B</text>");
    expect(letterIcon("&!", LOOKS.harbour)).toBeNull();
  });
});

describe("lookCss", () => {
  it("is empty when nothing is chosen, so the site's own CSS stands", () => {
    expect(lookCss({})).toBe("");
    expect(lookPalette({ corners: "round" })).toBeNull();
  });

  it("sets the tokens of the look, with the owner's own colour first", () => {
    expect(lookCss({ name: "harbour" })).toContain("--color-primary:#1f5fd6");
    expect(lookCss({ name: "harbour", brand: "#aa0011" })).toContain("--color-primary:#aa0011");
    expect(lookCss({ corners: "square" })).toBe(":root{--radius-card:0;--radius-photo:0;--radius-control:0}");
  });
});
