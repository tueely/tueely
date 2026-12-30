/**
 * Draws pictures of what's on the site, in the visitor's or the owner's own
 * browser: nothing is sent anywhere. The typefaces and colours are read from
 * the page, so a picture looks like the site whatever its theme.
 */
import { contrast, scanCode, slugify, type Logo, type PictureColours, type PictureShape, type PictureWords } from "../../core/index.js";
import { layPictures, type Picture } from "./layout.js";
import type { Colour, Extent, Face, Measure, Part } from "./words.js";

export interface PictureOrder {
  readonly title: string;
  readonly line: string;
  /** In markdown. */
  readonly text: string;
  /** Who said it, for a saying. */
  readonly by: string | null;
  readonly photos: readonly string[];
  readonly plays: boolean;
  readonly name: string;
  readonly logo: Logo | null;
  /** As it's printed. Empty for none. */
  readonly address: string;
  /** The full address the code leads to, or null for no code. */
  readonly leadsTo: string | null;
  /** The words beside the code. */
  readonly scan: string;
  readonly shape: PictureShape;
  readonly colours: PictureColours;
  readonly words: PictureWords;
}

export interface PaintedPicture {
  readonly file: File;
  /** The same, for an <img>. Let go of it with URL.revokeObjectURL. */
  readonly url: string;
  readonly width: number;
  readonly height: number;
}

/** Makes the pictures. Photos that can't be had are left out. null when they weren't wanted any more. */
export async function paintPictures(order: PictureOrder, signal?: AbortSignal): Promise<PaintedPicture[] | null> {
  const type = readType();
  const display = (text: string) => (type.isCapitals ? text.toLocaleUpperCase(document.documentElement.lang || undefined) : text);
  const inText = [...order.text.matchAll(/!\[[^\]]*\]\(([^\s)]+)/g)].map((found) => found[1]!);
  const everything = `${order.title} ${order.line} ${order.text} ${order.by ?? ""} ${order.name} ${order.address} ${order.scan} 0123456789/…•`;
  const [images] = await Promise.all([
    loadImages([...order.photos, ...(order.words === "all" ? inText : []), ...(order.logo ? [order.logo.src] : [])]),
    // Asked for by the letters there are: a typeface comes in several files.
    ...FACES.map((face) => document.fonts.load(type.font(face, 40), face === "display" ? display(everything) : everything).catch(() => [])),
  ]);
  const shapeOf = (src: string) => {
    const image = images.get(src);
    return image ? image.naturalWidth / image.naturalHeight : null;
  };
  const shaped = (sources: readonly string[]) => sources.flatMap((src) => (shapeOf(src) ? [{ src, shape: shapeOf(src)! }] : []));

  const pictures = layPictures(
    { title: order.title, line: order.line, text: order.text, by: order.by, photos: shaped(order.photos), plays: order.plays },
    { name: order.name, logo: order.logo && shapeOf(order.logo.src) ? { ...order.logo, shape: shapeOf(order.logo.src)! } : null, address: order.address, code: order.leadsTo ? scanCode(order.leadsTo) : null, scan: order.scan },
    { shape: order.shape, words: order.words, display, shapeOf },
    measurer(type),
  );
  const palette = readPalette(order.colours);
  const name = slugify(order.title || order.text.slice(0, 60)) || "picture";
  const painted: PaintedPicture[] = [];
  // One after the other: a phone has room for one or two of these at a time.
  for (const [index, picture] of pictures.entries()) {
    const blob = signal?.aborted ? null : await paint(picture, palette, type, images);
    if (!blob || signal?.aborted) {
      for (const { url } of painted) URL.revokeObjectURL(url);
      return null;
    }
    const file = new File([blob], `${name}${pictures.length > 1 ? `-${index + 1}` : ""}.${blob.type === "image/jpeg" ? "jpg" : "png"}`, { type: blob.type });
    painted.push({ file, url: URL.createObjectURL(file), width: picture.width, height: picture.height });
  }
  return painted;
}

const FACES: readonly Face[] = ["display", "text", "strong", "em"];

interface Type {
  readonly isCapitals: boolean;
  readonly font: (face: Face, size: number) => string;
  readonly set: (context: CanvasRenderingContext2D, face: Face, size: number) => void;
}

/** How the page sets its headings and its text. */
function readType(): Type {
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.style.cssText = "position:absolute;visibility:hidden;inset:0 auto auto 0";
  box.innerHTML = '<span class="type-display">A</span><span>A</span>';
  document.body.append(box);
  const [display, text] = [...box.children].map((element) => {
    const { fontFamily, fontWeight, fontStretch, letterSpacing, fontSize, textTransform } = getComputedStyle(element);
    return { fontFamily, fontWeight, stretch: STRETCHES.find(([percent]) => Number.parseFloat(fontStretch) <= percent)?.[1] ?? "normal", spacing: (Number.parseFloat(letterSpacing) || 0) / Number.parseFloat(fontSize), textTransform };
  }) as [{ fontFamily: string; fontWeight: string; stretch: string; spacing: number; textTransform: string }, { fontFamily: string; fontWeight: string; stretch: string; spacing: number; textTransform: string }];
  box.remove();
  const font = (face: Face, size: number) => (face === "display" ? `${display.fontWeight} ${size}px ${display.fontFamily}` : `${face === "em" ? "italic " : ""}${face === "strong" ? 700 : 450} ${size}px ${text.fontFamily}`);
  return {
    isCapitals: display.textTransform === "uppercase",
    font,
    set(context, face, size) {
      const from = face === "display" ? display : text;
      context.font = font(face, size);
      // Not every browser has these for a canvas. Without them it's a little wider or narrower, and measured the same.
      if ("fontStretch" in context) context.fontStretch = from.stretch as CanvasFontStretch;
      if ("letterSpacing" in context) context.letterSpacing = `${from.spacing * size}px`;
    },
  };
}

const STRETCHES: readonly (readonly [percent: number, name: string])[] = [
  [56, "ultra-condensed"],
  [69, "extra-condensed"],
  [81, "condensed"],
  [94, "semi-condensed"],
  [106, "normal"],
  [119, "semi-expanded"],
  [138, "expanded"],
  [175, "extra-expanded"],
  [1000, "ultra-expanded"],
];

/** How far from an edge the letters at 100 pixels are looked for. */
const EDGE = 30;

function measurer(type: Type): Measure {
  const context = document.createElement("canvas").getContext("2d")!;
  const edge = Object.assign(document.createElement("canvas"), { width: EDGE, height: 220 }).getContext("2d", { willReadFrequently: true })!;
  /** How far the first dark dot is from the left, or the last one from the right. */
  const spaceAt = (side: "left" | "right", text: string, width: number) => {
    edge.clearRect(0, 0, EDGE, 220);
    type.set(edge, "display", 100);
    edge.fillText(text, side === "left" ? 0 : EDGE - width, 150);
    const { data } = edge.getImageData(0, 0, EDGE, 220);
    let space = EDGE;
    for (let at = 3; at < data.length; at += 4) if (data[at]! > 128) space = Math.min(space, side === "left" ? (at >> 2) % EDGE : EDGE - 1 - ((at >> 2) % EDGE));
    return space < EDGE ? space : 0;
  };
  // Letters grow in step with their size, so each text is only measured once.
  const known = new Map<string, Extent>();
  return (text, face, size) => {
    const key = `${face} ${text}`;
    let at100 = known.get(key);
    if (!at100) {
      type.set(context, face, 100);
      const { width, actualBoundingBoxAscent, actualBoundingBoxDescent, actualBoundingBoxLeft, actualBoundingBoxRight } = context.measureText(text);
      // Safari says letters begin and end where their space does. What it draws tells more.
      const isTold = face !== "display" || actualBoundingBoxLeft !== 0 || actualBoundingBoxRight !== width;
      const [before, after] = isTold ? [-actualBoundingBoxLeft, width - actualBoundingBoxRight] : [spaceAt("left", text, width), spaceAt("right", text, width)];
      at100 = { width, over: actualBoundingBoxAscent, under: Math.max(0, actualBoundingBoxDescent), before, after };
      known.set(key, at100);
    }
    const scale = size / 100;
    return { width: at100.width * scale, over: at100.over * scale, under: at100.under * scale, before: at100.before * scale, after: at100.after * scale };
  };
}

type Palette = Readonly<Record<Colour | "button" | "onButton", string>>;

/** The page's colours, as "#f4a52a". */
function readPalette(colours: PictureColours): Palette {
  const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  const probe = document.createElement("span");
  document.body.append(probe);
  const token = (name: string) => {
    probe.style.color = `var(--color-${name})`;
    context.fillStyle = getComputedStyle(probe).color;
    context.fillRect(0, 0, 1, 1);
    return `#${[...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
  };
  const [background, foreground, muted, border, primary, onPrimary, sign, onSign, ink, onInk, link] = ["background", "foreground", "muted-foreground", "border", "primary", "primary-foreground", "sign", "sign-foreground", "ink", "ink-foreground", "link"].map(token) as [string, string, string, string, string, string, string, string, string, string, string];
  probe.remove();
  // One that's nearly as dark as the dark blocks can't be told from them.
  const areApart = contrast(colours === "brand" ? sign : primary, ink) > 1.6;
  const plain = { foot: background, onFoot: foreground };
  if (colours === "paper") return { ground: background, letters: foreground, quiet: muted, line: border, mark: link, foot: primary, onFoot: onPrimary, tile: background, button: primary, onButton: onPrimary };
  if (colours === "dark") return { ground: ink, letters: onInk, quiet: `${onInk}cc`, line: `${onInk}4d`, mark: contrast(primary, ink) >= 3.5 ? primary : onInk, ...(areApart ? { foot: primary, onFoot: onPrimary } : plain), tile: background, button: areApart ? primary : onInk, onButton: areApart ? onPrimary : ink };
  // On the brand's colour is on the site's own sign.
  return { ground: sign, letters: onSign, quiet: `${onSign}d9`, line: `${onSign}4d`, mark: onSign, ...(areApart ? { foot: ink, onFoot: onInk } : plain), tile: background, button: areApart ? ink : onSign, onButton: areApart ? onInk : sign };
}

const kept = new Map<string, Promise<HTMLImageElement | null>>();

async function loadImages(sources: readonly string[]): Promise<Map<string, HTMLImageElement>> {
  const wanted = [...new Set(sources)];
  const images = await Promise.all(
    wanted.map((src) => {
      const before = kept.get(src) ?? loadImage(src);
      kept.set(src, before);
      return before;
    }),
  );
  return new Map(wanted.flatMap((src, index) => (images[index] ? [[src, images[index]] as const] : [])));
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  const load = async (address: string) => {
    const image = new Image();
    // A canvas with a photo in it from elsewhere can't be saved, unless they allow it.
    image.crossOrigin = "anonymous";
    image.src = address;
    await image.decode();
    return image;
  };
  try {
    const image = await load(src);
    if (image.naturalWidth > 0 && image.naturalHeight > 0) return image;
    // A drawing that doesn't say how big it is isn't drawn at all in some browsers.
    const drawing = new DOMParser().parseFromString(await (await fetch(src)).text(), "image/svg+xml").documentElement;
    const [, , width = 100, height = 100] = (drawing.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
    drawing.setAttribute("width", String(width));
    drawing.setAttribute("height", String(height));
    return await load(`data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(drawing))}`);
  } catch {
    kept.delete(src);
    return null;
  }
}

async function paint({ width, height, parts }: Picture, palette: Palette, type: Type, images: ReadonlyMap<string, HTMLImageElement>): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.fillStyle = palette.ground;
  context.fillRect(0, 0, width, height);
  for (const part of parts) paintPart(context, part, palette, type, images);
  // Photos are smaller as JPEG. Letters and plain colours are sharper, and smaller too, as PNG.
  const hasPhoto = parts.some((part) => part.type === "photo" && !(part.whole && part.width < 300));
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, hasPhoto ? "image/jpeg" : "image/png", 0.93));
  canvas.width = 0;
  if (!blob) throw new Error("The browser couldn't make the picture.");
  return blob;
}

/** A drawing in one colour: whatever in it isn't see-through. */
function inOneColour(image: HTMLImageElement, width: number, height: number, colour: string): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.ceil(width), height: Math.ceil(height) });
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = colour;
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function paintPart(context: CanvasRenderingContext2D, part: Part, palette: Palette, type: Type, images: ReadonlyMap<string, HTMLImageElement>): void {
  switch (part.type) {
    case "box":
      context.fillStyle = palette[part.colour];
      context.beginPath();
      context.roundRect(part.x, part.y, part.width, part.height, part.round ?? 0);
      context.fill();
      return;
    case "text":
      type.set(context, part.face, part.size);
      context.fillStyle = palette[part.colour];
      context.textAlign = "left";
      context.direction = part.isRtl ? "rtl" : "ltr";
      context.fillText(part.text, part.x, part.y);
      return;
    case "photo": {
      const image = images.get(part.src);
      if (!image) return;
      const { naturalWidth: w, naturalHeight: h } = image;
      const { x, y, width, height, round = 0, whole = false } = part;
      context.save();
      context.beginPath();
      context.roundRect(x, y, width, height, round);
      context.clip();
      const scale = (whole ? Math.min : Math.max)(width / w, height / h);
      context.drawImage(part.colour ? inOneColour(image, w * scale, h * scale, palette[part.colour]) : image, x + (width - w * scale) / 2, y + (height - h * scale) / 2, w * scale, h * scale);
      context.restore();
      return;
    }
    case "play": {
      const { x, y, size } = part;
      context.fillStyle = palette.button;
      context.beginPath();
      context.arc(x, y, size / 2, 0, Math.PI * 2);
      context.fill();
      // A triangle looks centred a little to the right of where it is.
      const side = size * 0.19;
      context.fillStyle = palette.onButton;
      context.strokeStyle = palette.onButton;
      context.lineJoin = "round";
      context.lineWidth = size * 0.05;
      context.beginPath();
      context.moveTo(x - side * 0.72, y - side);
      context.lineTo(x + side * 1.08, y);
      context.lineTo(x - side * 0.72, y + side);
      context.closePath();
      context.fill();
      context.stroke();
      return;
    }
    case "code": {
      // It's only read when it's dark on white, with a light edge of four cells, and none of the cells blurred.
      const { code, x, y, size } = part;
      const cell = Math.floor(size / (code.length + 8));
      const from = Math.round((size - cell * code.length) / 2);
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.roundRect(x, y, size, size, 20);
      context.fill();
      context.fillStyle = "#000000";
      code.forEach((row, down) => row.forEach((dark, across) => dark && context.fillRect(Math.round(x) + from + across * cell, Math.round(y) + from + down * cell, cell, cell)));
    }
  }
}
