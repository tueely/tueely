import { describe, expect, it } from "vitest";
import { measurePhoto } from "./measure-photo.js";

const text = (letters: string) => [...letters].map((letter) => letter.charCodeAt(0));
const two = (number: number) => [number >> 8, number & 255];
const four = (number: number) => [...two(number >>> 16), ...two(number & 0xffff)];
const bytes = (...parts: number[][]) => Uint8Array.from(parts.flat());

/** The part of a JPEG that says its size. */
const frame = (width: number, height: number, mark = 0xc0) => [0xff, mark, 0, 17, 8, ...two(height), ...two(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
/** A camera's note about which way up it was held. */
const heldAs = (orientation: number) => {
  const note = [...text("Exif"), 0, 0, ...text("MM"), 0, 42, ...four(8), ...two(2), ...[0x01, 0x0f, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0], ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, ...two(orientation), 0, 0], 0, 0, 0, 0];
  return [0xff, 0xe1, ...two(note.length + 2), ...note];
};
const JFIF = [0xff, 0xe0, 0, 16, ...text("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
const webp = (kind: string, rest: number[]) => bytes(text("RIFF"), four(0), text("WEBP"), text(kind), four(0), rest);

describe("how big a photo is", () => {
  it("is read from a JPEG, past everything before it", () => {
    expect(measurePhoto(bytes([0xff, 0xd8], JFIF, frame(1600, 1067)))).toEqual({ width: 1600, height: 1067 });
    // Progressive ones have another mark. A table of codes, C4, isn't one.
    expect(measurePhoto(bytes([0xff, 0xd8], [0xff, 0xc4, 0, 4, 9, 9], frame(800, 600, 0xc2)))).toEqual({ width: 800, height: 600 });
  });

  it("is the size it's shown at when the camera was held upright", () => {
    expect(measurePhoto(bytes([0xff, 0xd8], heldAs(6), frame(4032, 3024)))).toEqual({ width: 3024, height: 4032 });
    expect(measurePhoto(bytes([0xff, 0xd8], heldAs(1), frame(4032, 3024)))).toEqual({ width: 4032, height: 3024 });
  });

  it("is read from a PNG and every kind of WebP", () => {
    expect(measurePhoto(bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], four(13), text("IHDR"), four(640), four(480)))).toEqual({ width: 640, height: 480 });
    expect(measurePhoto(webp("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, 880 & 255, 880 >> 8, 1100 & 255, 1100 >> 8]))).toEqual({ width: 880, height: 1100 });
    const packed = (880 - 1) | ((1100 - 1) << 14);
    expect(measurePhoto(webp("VP8L", [0x2f, packed & 255, (packed >> 8) & 255, (packed >> 16) & 255, (packed >> 24) & 255]))).toEqual({ width: 880, height: 1100 });
    expect(measurePhoto(webp("VP8X", [0, 0, 0, 0, 879 & 255, 879 >> 8, 0, 1099 & 255, 1099 >> 8, 0]))).toEqual({ width: 880, height: 1100 });
  });

  it("is an AVIF's biggest picture, turned when the file says so", () => {
    const picture = (width: number, height: number) => [...text("ispe"), 0, 0, 0, 0, ...four(width), ...four(height)];
    const start = [...four(24), ...text("ftypavif"), ...four(0)];
    expect(measurePhoto(bytes(start, picture(512, 512), picture(2000, 1500)))).toEqual({ width: 2000, height: 1500 });
    expect(measurePhoto(bytes(start, picture(2000, 1500), text("irot"), [1]))).toEqual({ width: 1500, height: 2000 });
  });

  it("is nothing for a file that ends too soon, or isn't a photo", () => {
    for (const file of [[], [0xff], [0xff, 0xd8], [0xff, 0xd8, 0xff, 0xc0, 0], [0x89, 0x50, 0x4e, 0x47], [...text("RIFF"), 0, 0], text("<svg></svg> and more words")]) expect(measurePhoto(Uint8Array.from(file))).toBeNull();
    // A note that's broken doesn't stop the rest from being read.
    expect(measurePhoto(bytes([0xff, 0xd8], [0xff, 0xe1, 0, 10, ...text("Exif"), 0, 0, 77, 77], frame(300, 200)))).toEqual({ width: 300, height: 200 });
  });
});
