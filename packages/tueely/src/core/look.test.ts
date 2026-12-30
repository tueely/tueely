import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, letterIcon, LOOK_NAMES, LOOKS, lookCss, lookPalette, lookVariables, pageTops, paletteFrom, readLook, siteLogo, type Palette } from "./look.js";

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

describe("blocks of a colour in theme.css", () => {
  const css = readFileSync(new URL("../../theme.css", import.meta.url), "utf8");
  const tokens = (text: string, sign: "color" | "page") => new Set([...text.matchAll(new RegExp(`--${sign}-([a-z-]+):`, "g"))].map((match) => match[1]!));
  /** What's in a utility: up to the brace on a line of its own. */
  const utility = (name: string) => css.split(`@utility ${name} {`)[1]!.split("\n}")[0]!;
  const page = tokens(css.slice(css.indexOf("@layer base"), css.indexOf("html {")), "page");

  it("has a card go back from every colour a block changes", () => {
    const card = utility("on-card");
    for (const block of ["on-block", "on-paint", "tone-ink", "tone-brand", "tone-sign", "tone-pale", "tone-middle", "tone-deep"]) {
      for (const token of tokens(utility(block), "color")) {
        expect(card, `${block} changes ${token}`).toContain(`--color-${token}: var(--page-${token});`);
        expect(page, `the page's own ${token}`).toContain(token);
      }
    }
  });

  it("shows a look on part of a page with that look's colours in its blocks and cards", () => {
    const shown = lookVariables({ name: "plum" });
    for (const token of tokens(utility("on-card"), "color")) {
      // Red and green are the same in every look.
      if (/^(danger|success)/.test(token)) continue;
      expect(shown[`--page-${token}`]).toBe(`var(--color-${token})`);
    }
    expect(lookVariables({ corners: "round" })).not.toHaveProperty("--page-ink");
  });

  it("is how every card and band of a page gets its colour, or the quiet words, links and buttons in it couldn't be read", () => {
    const src = new URL("../", import.meta.url).pathname;
    const painted = globSync("**/*.tsx", { cwd: src }).flatMap((file) =>
      (readFileSync(`${src}${file}`, "utf8").match(/["'`][^"'`\n]*["'`]/g) ?? [])
        .filter((classes) => /\b(rounded-card|section-pad)\b/.test(classes) && /(^|[\s"'`])bg-(primary|sign|ink)(?=[\s"'`])/.test(classes))
        .map((classes) => `${file}: ${classes}`),
    );
    expect(painted).toEqual([]);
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

  it("puts the sign back in the brand colour, for a site whose own CSS has another for it", () => {
    for (const look of [{ name: "orchard" }, { brand: "#aa0011" }] as const) expect(lookCss(look)).toContain("--color-sign:var(--color-primary);--color-sign-foreground:var(--color-primary-foreground)");
    expect(lookCss({ corners: "round" })).not.toContain("--color-sign");
  });

  it("makes the brand's soft and pressed colours again, or a site's own would be left beside the new one", () => {
    for (const token of ["--color-primary-soft", "--color-primary-hover"]) {
      expect(lookCss({ brand: "#aa0011" })).toContain(`${token}:color-mix(in oklab, var(--color-primary)`);
      expect(lookCss({ corners: "round" })).not.toContain(token);
    }
  });

  it("has a button go lighter under the mouse only where darker would hide the dark words on it", () => {
    const towards = (brand: string) => /88%, (\w+)/.exec(lookCss({ brand }))![1];
    expect(["#8f1628", "#f5a52a", "#f3e3c3", "#1a1a2e"].map(towards)).toEqual(["black", "black", "black", "black"]);
    expect(["#7a7a7a", "#e8622c", "#3aa655"].map(towards)).toEqual(["white", "white", "white"]);
  });
});

describe("the top of the pages", () => {
  it("is painted, unless the site or the owner has it plain", () => {
    expect(pageTops({}, {})).toBe("painted");
    expect(pageTops({ pageTops: "plain" }, {})).toBe("plain");
    expect(pageTops({ pageTops: "plain" }, readLook({ tops: "painted" }))).toBe("painted");
    expect(pageTops({}, readLook({ tops: "plain" }))).toBe("plain");
    expect(readLook({ tops: "striped" })).toEqual({});
  });
});

describe("the logo", () => {
  const site = { logo: "/logo.svg", logoStyle: "white", logoHasName: true } as const;

  it("is on a white tile, with the name beside it, until someone says otherwise", () => {
    expect(siteLogo({}, {})).toBeNull();
    expect(siteLogo({ logo: "/logo.svg" }, {})).toEqual({ src: "/logo.svg", style: "tile", hasName: false });
    expect(siteLogo(site, {})).toEqual({ src: "/logo.svg", style: "white", hasName: true });
  });

  it("is the owner's before the site's, and what the site says of its own isn't said of theirs", () => {
    expect(siteLogo(site, { logo: "/media/new.png" })).toEqual({ src: "/media/new.png", style: "tile", hasName: false });
    expect(siteLogo(site, { logo: "/media/new.png", logoStyle: "plain" })).toEqual({ src: "/media/new.png", style: "plain", hasName: false });
    expect(siteLogo(site, { logoStyle: "tile", logoHasName: false })).toEqual({ src: "/logo.svg", style: "tile", hasName: false });
  });

  it("is only shown in ways there are", () => {
    expect(readLook({ logoStyle: "white", logoHasName: true })).toEqual({ logoStyle: "white", logoHasName: true });
    expect(readLook({ logoStyle: "neon", logoHasName: "yes" })).toEqual({});
  });
});
