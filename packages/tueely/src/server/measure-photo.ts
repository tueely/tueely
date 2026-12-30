/**
 * How big a photo is, read from the first bytes of its file: the kinds the
 * admin takes, and nothing else. null for a file that's cut short or that
 * doesn't say.
 */
import type { PhotoSize } from "../core/index.js";

export function measurePhoto(bytes: Uint8Array): PhotoSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    return jpeg(view) ?? png(view) ?? webp(view) ?? avif(view);
  } catch {
    // The file ends before it says.
    return null;
  }
}

/** Marks in a JPEG that start its picture and say its size. C4, C8 and CC are other things. */
const isFrame = (mark: number) => mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc;

function jpeg(view: DataView): PhotoSize | null {
  if (view.getUint16(0) !== 0xffd8) return null;
  let onItsSide = false;
  for (let at = 2; at < view.byteLength; ) {
    if (view.getUint8(at) !== 0xff) return null;
    const mark = view.getUint8(at + 1);
    if (mark === 0xff) {
      at++;
      continue;
    }
    if (isFrame(mark)) {
      const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)];
      return onItsSide ? { width: height, height: width } : { width, height };
    }
    if (mark === 0xe1) onItsSide ||= isOnItsSide(view, at + 4);
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

/** Whether the camera was held upright: the picture is saved lying down, with a note to turn it. */
function isOnItsSide(view: DataView, at: number): boolean {
  try {
    if (view.getUint32(at) !== 0x45786966 /* Exif */) return false;
    const start = at + 6;
    const little = view.getUint16(start) === 0x4949;
    const list = start + view.getUint32(start + 4, little);
    const count = view.getUint16(list, little);
    for (let index = 0; index < count; index++) {
      const entry = list + 2 + index * 12;
      if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little) >= 5;
    }
  } catch {
    // A broken note is no note.
  }
  return false;
}

function png(view: DataView): PhotoSize | null {
  return view.getUint32(0) === 0x89504e47 ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
}

function webp(view: DataView): PhotoSize | null {
  if (view.getUint32(0) !== 0x52494646 /* RIFF */ || view.getUint32(8) !== 0x57454250 /* WEBP */) return null;
  const threeBytes = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  switch (view.getUint32(12)) {
    case 0x56503820 /* "VP8 " */:
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    case 0x5650384c /* "VP8L" */: {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    case 0x56503858 /* "VP8X" */:
      return { width: threeBytes(24) + 1, height: threeBytes(27) + 1 };
    default:
      return null;
  }
}

/** An AVIF may hold several pictures: the photo, its see-through part, the tiles it's made of. The biggest is the photo. */
function avif(view: DataView): PhotoSize | null {
  if (view.getUint32(4) !== 0x66747970 /* ftyp */) return null;
  let found: PhotoSize | null = null;
  let onItsSide = false;
  for (let at = 8; at + 5 <= Math.min(view.byteLength, 65_536); at++) {
    const name = view.getUint32(at);
    if (name === 0x69726f74 /* irot */) onItsSide = view.getUint8(at + 4) % 2 === 1;
    if (name !== 0x69737065 /* ispe */ || at + 16 > view.byteLength) continue;
    const [width, height] = [view.getUint32(at + 8), view.getUint32(at + 12)];
    if (!found || width * height > found.width * found.height) found = { width, height };
  }
  return found && onItsSide ? { width: found.height, height: found.width } : found;
}
