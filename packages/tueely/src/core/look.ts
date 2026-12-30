/**
 * How the site looks, as the owner sets it in the admin: a ready-made look,
 * a brand colour of their own, how round corners are, the top of its pages,
 * and the logo. It's stored in the setting "core.look" and written into every page as values
 * for the tokens in theme.css, so a change shows at once, with no new deploy.
 *
 * Everything here is plain functions of colours, so the admin can show a
 * preview of exactly what the site will use.
 */

/** The colours a look sets. Each is a token in theme.css. */
export interface Palette {
  readonly background: string;
  readonly foreground: string;
  readonly muted: string;
  readonly mutedForeground: string;
  readonly primary: string;
  readonly primaryForeground: string;
  readonly link: string;
  readonly accent: string;
  readonly accentForeground: string;
  readonly ink: string;
  readonly inkForeground: string;
  readonly border: string;
  /** Bars and lines in the admin's charts: the brand's hue, dark enough to see on white. */
  readonly chart: string;
}

export type LookName = "marigold" | "harbour" | "orchard" | "brick" | "plum" | "rose" | "coal";

/** The ready-made looks. themes/<name>.css has the same colours, for a site that picks one in its CSS. */
export const LOOKS: Readonly<Record<LookName, Palette>> = Object.freeze({
  marigold: {
    background: "#ffffff",
    foreground: "#2b1f0b",
    muted: "#f4f1e8",
    mutedForeground: "#6a6255",
    primary: "#f4a52a",
    primaryForeground: "#2b1f0b",
    link: "#8a5203",
    accent: "#fbdca4",
    accentForeground: "#4a3209",
    ink: "#33240c",
    inkForeground: "#fff8ea",
    border: "#e2dccd",
    chart: "#b4690e",
  },
  harbour: {
    background: "#ffffff",
    foreground: "#101d2e",
    muted: "#eef3f7",
    mutedForeground: "#526173",
    primary: "#1f5fd6",
    primaryForeground: "#ffffff",
    link: "#1b54bf",
    accent: "#d3e3fb",
    accentForeground: "#123a80",
    ink: "#0f2138",
    inkForeground: "#eef5ff",
    border: "#d7e0e8",
    chart: "#1f5fd6",
  },
  orchard: {
    background: "#ffffff",
    foreground: "#16241b",
    muted: "#eff4ec",
    mutedForeground: "#55655a",
    primary: "#1f7a4d",
    primaryForeground: "#ffffff",
    link: "#1b6b44",
    accent: "#d6ecd9",
    accentForeground: "#14502f",
    ink: "#14301f",
    inkForeground: "#effaf0",
    border: "#d8e2d5",
    chart: "#1f7a4d",
  },
  brick: {
    background: "#ffffff",
    foreground: "#2a1512",
    muted: "#f8f0ec",
    mutedForeground: "#6f5a54",
    primary: "#d2401f",
    primaryForeground: "#ffffff",
    link: "#b03316",
    accent: "#fbdcd2",
    accentForeground: "#7d2410",
    ink: "#3a1a13",
    inkForeground: "#fff1ec",
    border: "#e9dad3",
    chart: "#d2401f",
  },
  plum: {
    background: "#ffffff",
    foreground: "#22142a",
    muted: "#f5f0f7",
    mutedForeground: "#665a6d",
    primary: "#7a2e8e",
    primaryForeground: "#ffffff",
    link: "#7a2e8e",
    accent: "#ecd9f2",
    accentForeground: "#561f65",
    ink: "#2d1638",
    inkForeground: "#fbf1ff",
    border: "#e3d9e7",
    chart: "#7a2e8e",
  },
  rose: {
    background: "#ffffff",
    foreground: "#2b1720",
    muted: "#fbf1f3",
    mutedForeground: "#70595f",
    primary: "#f2a7b5",
    primaryForeground: "#2b1720",
    link: "#a02c4b",
    accent: "#fbdde3",
    accentForeground: "#7a2239",
    ink: "#3a1c29",
    inkForeground: "#fff0f3",
    border: "#ecdadf",
    chart: "#c2416a",
  },
  coal: {
    background: "#ffffff",
    foreground: "#161616",
    muted: "#f3f3f2",
    mutedForeground: "#5e5e5c",
    primary: "#ffd400",
    primaryForeground: "#161616",
    link: "#161616",
    accent: "#e6e6e3",
    accentForeground: "#161616",
    ink: "#161616",
    inkForeground: "#ffffff",
    border: "#dededb",
    chart: "#b08400",
  },
});

export const LOOK_NAMES = Object.freeze(Object.keys(LOOKS)) as readonly LookName[];

export type Corners = "square" | "soft" | "round";
export const CORNERS: readonly Corners[] = Object.freeze(["square", "soft", "round"]);

/**
 * The top of a page such as the menu or the contact page: "painted" is a
 * board with the page's name on it, like the sign at the top of the home
 * page. It's in the brand colour, or in the one the site's CSS has for signs.
 * "plain" is the name on the page itself.
 */
export type PageTops = "painted" | "plain";
export const PAGE_TOPS: readonly PageTops[] = Object.freeze(["painted", "plain"]);

/**
 * How a logo goes on the brand colour: on a white tile, all in white, or just
 * as it is. A logo is drawn for a white page, so the tile is always right. A
 * drawing in one colour looks better in white.
 */
export type LogoStyle = "tile" | "white" | "plain";
export const LOGO_STYLES: readonly LogoStyle[] = Object.freeze(["tile", "white", "plain"]);

/** What the owner chose. Anything left out stays as the site's own CSS has it. */
export interface Look {
  /** A ready-made look. */
  readonly name?: LookName;
  /** A brand colour of their own, "#1f6feb": the other colours are worked out from it. Wins over `name`. */
  readonly brand?: string;
  readonly corners?: Corners;
  /** Wins over the config's `pageTops`. */
  readonly tops?: PageTops;
  /** The logo's address, such as "/media/abc.png". Wins over the config's. */
  readonly logo?: string;
  readonly logoStyle?: LogoStyle;
  /** The logo has the name in it, so the name isn't written beside it. */
  readonly logoHasName?: boolean;
}

/** The site's logo, and how it's shown. */
export interface Logo {
  readonly src: string;
  readonly style: LogoStyle;
  readonly hasName: boolean;
}

/** The logo the owner uploaded, or else the config's. null for a site without one. */
export function siteLogo(site: { readonly logo?: string; readonly logoStyle?: LogoStyle; readonly logoHasName?: boolean }, look: Look): Logo | null {
  const src = look.logo ?? site.logo;
  if (!src) return null;
  // What the config says of its own logo isn't true of another.
  const { logoStyle, logoHasName } = look.logo ? {} : site;
  return { src, style: look.logoStyle ?? logoStyle ?? "tile", hasName: look.logoHasName ?? logoHasName ?? false };
}

/** What the owner chose for the top of every page, or else the config. */
export function pageTops(site: { readonly pageTops?: PageTops }, look: Look): PageTops {
  return look.tops ?? site.pageTops ?? "painted";
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Reads a stored look, keeping only the parts that make sense. */
export function readLook(value: unknown): Look {
  if (typeof value !== "object" || value === null) return {};
  const { name, brand, corners, tops, logo, logoStyle, logoHasName } = value as Record<string, unknown>;
  return {
    ...(typeof name === "string" && name in LOOKS ? { name: name as LookName } : {}),
    ...(typeof brand === "string" && HEX.test(brand) ? { brand: brand.toLowerCase() } : {}),
    ...(CORNERS.includes(corners as Corners) ? { corners: corners as Corners } : {}),
    ...(PAGE_TOPS.includes(tops as PageTops) ? { tops: tops as PageTops } : {}),
    ...(typeof logo === "string" && /^(\/(?!\/)|https:\/\/)[^\s"'<>]+$/.test(logo) ? { logo } : {}),
    ...(LOGO_STYLES.includes(logoStyle as LogoStyle) ? { logoStyle: logoStyle as LogoStyle } : {}),
    ...(typeof logoHasName === "boolean" ? { logoHasName } : {}),
  };
}

/** The colours a look gives the site, or null when it leaves the site's own CSS alone. */
export function lookPalette(look: Look): Palette | null {
  if (look.brand) return paletteFrom(look.brand);
  return look.name ? LOOKS[look.name] : null;
}

/**
 * A whole palette from one brand colour. The brand colour itself is used as
 * it is. Text on it is white when that can be read, else dark; links are the
 * same hue, darkened until they can be read on the page; the dark blocks, the
 * quiet surfaces and the lines are near-neutrals that lean towards it.
 */
export function paletteFrom(colour: string): Palette {
  // "#1af" is short for "#11aaff".
  const brand = (colour.length === 4 ? colour.replace(/[0-9a-f]/gi, "$&$&") : colour).toLowerCase();
  const white = "#ffffff";
  const foreground = darkenUntil(brand, white, 16);
  const muted = mix(brand, "#f7f7f6", 0.05);
  const accent = mix(brand, white, 0.22);
  return {
    background: white,
    foreground,
    muted,
    mutedForeground: darkenUntil(mix(brand, "#666664", 0.15), muted, 5),
    primary: brand,
    primaryForeground: [white, foreground].find((text) => contrast(text, brand) >= 4.5) ?? "#000000",
    link: darkenUntil(brand, muted, 4.8),
    accent,
    accentForeground: darkenUntil(brand, accent, 6),
    ink: darkenUntil(brand, white, 14),
    inkForeground: mix(brand, white, 0.05),
    border: mix(brand, "#dedddb", 0.08),
    chart: chartFrom(brand),
  };
}

/** The brand colour for drawing with: darker when it's too pale to see on white, lighter when it's nearly black. */
function chartFrom(brand: string): string {
  const drawn = darkenUntil(brand, "#ffffff", 3.4);
  for (let share = 1; share > 0.4; share -= 0.02) {
    const candidate = mix(drawn, "#ffffff", share);
    if (contrast(candidate, "#ffffff") <= 8) return candidate;
  }
  return drawn;
}

/** What a button's colour goes towards under the mouse: darker, or lighter where its dark words would get hard to read. */
function underMouse({ primary, primaryForeground }: Palette): "black" | "white" {
  // 0.7 here comes out as dark as 88% does in CSS.
  return contrast(primaryForeground, mix(primary, "#000000", 0.7)) >= 4.5 ? "black" : "white";
}

const RADII: Readonly<Record<Corners, { card: string; photo: string; control: string }>> = {
  square: { card: "0", photo: "0", control: "0" },
  soft: { card: "0.75rem", photo: "0.5rem", control: "0.5rem" },
  round: { card: "1.5rem", photo: "1.5rem", control: "999px" },
};

/** A look's own tokens and their values. */
function lookTokens(look: Look): Record<string, string> {
  const palette = lookPalette(look);
  const values: Record<string, string> = {};
  if (palette) {
    for (const [name, value] of Object.entries(palette)) values[`--color-${kebab(name)}`] = value;
    values["--color-ring"] = palette.link;
    // A site can give these values of its own in its CSS, which would be left over from another colour.
    values["--color-sign"] = "var(--color-primary)";
    values["--color-sign-foreground"] = "var(--color-primary-foreground)";
    values["--color-primary-hover"] = `color-mix(in oklab, var(--color-primary) 88%, ${underMouse(palette)})`;
    values["--color-primary-soft"] = "color-mix(in oklab, var(--color-primary) 14%, var(--color-background))";
  }
  if (look.corners) {
    const radii = RADII[look.corners];
    Object.assign(values, { "--radius-card": radii.card, "--radius-photo": radii.photo, "--radius-control": radii.control });
  }
  return values;
}

/** The CSS that applies a look: values for the tokens in theme.css. Empty when there's nothing to change. */
export function lookCss(look: Look): string {
  const values = Object.entries(lookTokens(look)).map(([name, value]) => `${name}:${value}`);
  return values.length > 0 ? `:root{${values.join(";")}}` : "";
}

/**
 * The page's own colours, which a block or a card in theme.css goes back to:
 * see on-card there. For a part of a page that's shown in other colours, so
 * that what's in it goes back to those.
 */
export const PAGE_COLOURS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    ["background", "foreground", "card", "muted", "muted-foreground", "border", "primary", "primary-foreground", "primary-hover", "primary-soft", "sign", "sign-foreground", "ink", "ink-foreground", "link", "ring"].map((name) => [`--page-${name}`, `var(--color-${name})`]),
  ),
);

/**
 * The same as a style object, to show a look on part of a page, such as a
 * preview. Inside it, tokens theme.css works out from the brand colour have
 * to be worked out again.
 */
export function lookVariables(look: Look): Readonly<Record<string, string>> {
  const values = lookTokens(look);
  return values["--color-primary"] ? { ...values, ...PAGE_COLOURS, "--color-card": "#ffffff" } : values;
}

/**
 * A picture for the browser's tab when there's no logo: the name's first
 * letter on the brand colour, like the tile a dish without a photo gets.
 * It's an address that holds the whole picture, so there's no file to make.
 */
export function letterIcon(name: string, { primary, primaryForeground }: Pick<Palette, "primary" | "primaryForeground">): string | null {
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0].toUpperCase();
  if (!letter) return null;
  const text = `<text x="32" y="47" text-anchor="middle" font-family="Archivo,Arial,sans-serif" font-weight="800" font-size="44" fill="${primaryForeground}">${letter}</text>`;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${primary}"/>${text}</svg>`)}`;
}

/** WCAG contrast between two colours, from 1 to 21. Text needs 4.5, big text and controls 3. */
export function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function darkenUntil(colour: string, on: string, wanted: number): string {
  for (let share = 1; share > 0; share -= 0.02) {
    const candidate = mix(colour, "#050505", share);
    if (contrast(candidate, on) >= wanted) return candidate;
  }
  return "#050505";
}

/** `share` of `a` with the rest `b`, mixed in light as the eye adds it up. */
function mix(a: string, b: string, share: number): string {
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((value, index) => toHex(Math.sqrt(value ** 2 * share + (y[index] ?? 0) ** 2 * (1 - share)))).join("")}`;
}

function luminance(colour: string): number {
  const [r, g, b] = channels(colour).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function channels(colour: string): number[] {
  const value = Number.parseInt(colour.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(value: number): string {
  return Math.min(255, Math.max(0, Math.round(value))).toString(16).padStart(2, "0");
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
