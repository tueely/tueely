/**
 * How big a photo is, kept in the name of its file: "3f2a-1600x1067.webp".
 * Uploads are named that way by themselves. With it a page keeps a photo's
 * place while it loads, shows a tall one whole instead of cutting it, and
 * puts several side by side at the same height. A photo whose name doesn't
 * say is shown too, only with less care.
 */
export interface PhotoSize {
  readonly width: number;
  readonly height: number;
}

const NAMED = /-(\d{2,5})x(\d{2,5})\.(?:jpe?g|png|webp|avif)$/i;

/** The size in a photo's address, or null when it doesn't say. */
export function photoSize(address: string | null | undefined): PhotoSize | null {
  const named = NAMED.exec((address ?? "").replace(/[?#].*$/, ""));
  return named ? { width: Number(named[1]), height: Number(named[2]) } : null;
}

/** The end of a photo's file name that says its size: "-1600x1067". Empty when the size isn't known, or isn't one a photo has. */
export function photoSizeName(size: PhotoSize | null): string {
  const isPhoto = (side: number) => Number.isInteger(side) && side >= 10 && side <= 99_999;
  return size && isPhoto(size.width) && isPhoto(size.height) ? `-${size.width}x${size.height}` : "";
}
