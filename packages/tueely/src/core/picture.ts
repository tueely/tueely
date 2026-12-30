/**
 * Pictures of what's on the site, to post where a link can't be: a post, an
 * event or a program with its words, in the site's own typefaces and
 * colours, with the business's name and an address on it. The browser draws
 * them: see ui/picture. What's here is what they're usually like, which the
 * owner sets while making one.
 */
import type { ResolvedSite } from "./config.js";
import type { Logo } from "./look.js";
import { isRecord } from "./rows.js";

/** "long" is one picture as tall as the words need. The others are cut into several. */
export const PICTURE_SHAPES = Object.freeze(["portrait", "square", "story", "wide", "long"] as const);
export type PictureShape = (typeof PICTURE_SHAPES)[number];

/** The brand's colour behind the words, the page's, or the dark one. */
export const PICTURE_COLOURS = Object.freeze(["brand", "paper", "dark"] as const);
export type PictureColours = (typeof PICTURE_COLOURS)[number];

/** Which address is on it: the page's own, the page it's listed on, the site's, whatever the owner typed, or none. */
export const PICTURE_ADDRESSES = Object.freeze(["page", "list", "site", "own", "none"] as const);
export type PictureAddress = (typeof PICTURE_ADDRESSES)[number];

/** How much of the words is on it: all of them, over several when they need it, or what one has room for, or only the name. */
export const PICTURE_WORDS = Object.freeze(["all", "first", "title"] as const);
export type PictureWords = (typeof PICTURE_WORDS)[number];

export interface PictureLook {
  readonly shape: PictureShape;
  readonly colours: PictureColours;
  readonly words: PictureWords;
  readonly address: PictureAddress;
  /** What's printed for "own", such as "www.example.com". */
  readonly own: string;
  /** Whether there's a code to scan beside the address. */
  readonly code: boolean;
  /** Whether visitors get the button too, for a picture that looks like this. */
  readonly visitors: boolean;
}

export const USUAL_PICTURE: PictureLook = Object.freeze({ shape: "portrait", colours: "brand", words: "all", address: "page", own: "", code: false, visitors: true });

/** Reads a stored look, with the usual for whatever's missing or doesn't make sense. */
export function readPictureLook(value: unknown): PictureLook {
  const saved = isRecord(value) ? value : {};
  const one = <T extends string>(of: readonly T[], said: unknown, usual: T): T => (of.includes(said as T) ? (said as T) : usual);
  return {
    shape: one(PICTURE_SHAPES, saved.shape, USUAL_PICTURE.shape),
    colours: one(PICTURE_COLOURS, saved.colours, USUAL_PICTURE.colours),
    words: one(PICTURE_WORDS, saved.words, USUAL_PICTURE.words),
    address: one(PICTURE_ADDRESSES, saved.address, USUAL_PICTURE.address),
    own: typeof saved.own === "string" ? saved.own.trim().slice(0, 120) : USUAL_PICTURE.own,
    code: saved.code === true,
    visitors: saved.visitors !== false,
  };
}

/** What a page has to say on a picture of it. Its loader gives this to visitorPicture() or staffPicture(). */
export interface PicturePage {
  /** The page's own path. */
  readonly path: string;
  /** The page it's listed on, such as "/blog". */
  readonly list?: string | null;
  readonly title: string;
  /** When and where it is, or who wrote it. */
  readonly line?: string | null;
  /** In markdown. */
  readonly text?: string | null;
  /** The first is on the front. */
  readonly photos?: readonly (string | null | undefined)[];
  /** There's something to watch or listen to on the page. */
  readonly plays?: boolean;
  /**
   * For a saying: who said it and where it's written, or "" when it doesn't
   * say. That stands under its words, which are as big as they fit. Its photo
   * is shown whole, since there may be words in that.
   */
  readonly by?: string | null;
}

/** What <PictureButton> from "tueely/ui" takes. */
export interface PictureView {
  readonly title: string;
  readonly line: string;
  readonly text: string;
  readonly photos: readonly string[];
  readonly plays: boolean;
  /** Who said it, for a saying. null for anything else. */
  readonly by: string | null;
  /** The business's name and logo, for the foot. */
  readonly name: string;
  readonly logo: Logo | null;
  /** The full addresses there are to choose from: the page's, the one it's listed on, and the site's. */
  readonly page: string;
  readonly list: string | null;
  readonly home: string;
  readonly look: PictureLook;
  /** By the part of their key after "core.picture.". */
  readonly words: Readonly<Record<string, string>>;
  /** What someone on the team can do besides. null for visitors, who choose the shape and nothing else. */
  readonly desk: {
    /** Where the usual look and short addresses are saved. */
    readonly href: string;
    readonly setsLook: boolean;
    readonly shortens: boolean;
  } | null;
}

/** An address the way people write it down: "www.example.com/menu". */
export function printedAddress(url: string): string {
  const address = url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  try {
    return decodeURI(address);
  } catch {
    return address;
  }
}

/** The words of the sheet a picture is made on. The team's has more to choose, so more of them. */
export function pictureWords(site: ResolvedSite, isStaff: boolean): Readonly<Record<string, string>> {
  const words = [...SHEET_WORDS, ...(isStaff ? DESK_WORDS : [])].map((key) => [key, site.t(`core.picture.${key}`)] as const);
  return Object.fromEntries([...words, ["close", site.t("core.nav.close")]]);
}

const SHEET_WORDS = ["button", "heading", "shape", ...PICTURE_SHAPES.flatMap((shape) => [`shape.${shape}`, `use.${shape}`]), "words", ...PICTURE_WORDS.map((words) => `words.${words}`), "scan", "scanOnly", "drawing", "failed", "previous", "next", "of", "count", "save", "saveAll", "send", "copy", "copied"];
const DESK_WORDS = [
  "make",
  "makeHeading",
  "colours",
  ...PICTURE_COLOURS.map((colours) => `colours.${colours}`),
  "title",
  "line",
  "text",
  "by",
  "photo",
  "photoOf",
  "photoNone",
  "photoAdd",
  "address",
  ...PICTURE_ADDRESSES.map((address) => `address.${address}`),
  "own",
  "code",
  "codeHint",
  "short",
  "shortHint",
  "shortMake",
  "usual",
  "usualDone",
  "visitors",
  "notSaved",
];
