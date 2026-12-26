import { describe, expect, it } from "vitest";
import { scanCode } from "./scan-code.js";

type Code = readonly (readonly boolean[])[];

/** Reads a code the way a phone does once it has found the cells: a second pair of eyes, written apart from what draws it. */
function read(code: Code): string {
  const side = code.length;
  const size = (side - 17) / 4;
  const bit = (x: number, y: number) => Number(code[y]![x]);
  // The pattern's number is written down the eighth column and along the eighth row.
  let format = 0;
  for (const [x, y] of [[0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8], [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0]] as const) format = (format << 1) | bit(x, y);
  let again = 0;
  for (let at = 0; at < 7; at++) again = (again << 1) | bit(8, side - 1 - at);
  for (let at = 8; at > 0; at--) again = (again << 1) | bit(side - at, 8);
  if (format !== again) throw new Error("The two copies of the pattern's number differ.");
  const pattern = ((format ^ 0b101010000010010) >> 10) & 7;
  if (((format ^ 0b101010000010010) >> 13) !== 0) throw new Error("It isn't of the middling kind.");
  const turned = [(x: number, y: number) => (y + x) % 2, (_: number, y: number) => y % 2, (x: number) => x % 3, (x: number, y: number) => (y + x) % 3, (x: number, y: number) => ((y >> 1) + Math.floor(x / 3)) % 2, (x: number, y: number) => ((y * x) % 2) + ((y * x) % 3), (x: number, y: number) => (((y * x) % 2) + ((y * x) % 3)) % 2, (x: number, y: number) => (((y + x) % 2) + ((y * x) % 3)) % 2][pattern]!;

  const middles = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]][size - 1]!;
  const isFrame = (x: number, y: number) => {
    if (x === 6 || y === 6) return true;
    if ((x < 9 && y < 9) || (x < 9 && y >= side - 8) || (x >= side - 8 && y < 9)) return true;
    if (size >= 7 && ((x < 6 && y >= side - 11) || (y < 6 && x >= side - 11))) return true;
    return middles.some((top) => middles.some((left) => Math.abs(x - left) <= 2 && Math.abs(y - top) <= 2 && !(top === 6 && left === 6) && !(top === 6 && left === middles.at(-1)) && !(left === 6 && top === middles.at(-1))));
  };
  const bits: number[] = [];
  for (let pair = 0; pair < (side - 1) / 2; pair++) {
    const right = side - 1 - pair * 2 - (side - 1 - pair * 2 <= 6 ? 1 : 0);
    for (let step = 0; step < side; step++) {
      const y = pair % 2 === 0 ? side - 1 - step : step;
      for (const x of [right, right - 1]) if (!isFrame(x, y)) bits.push(bit(x, y) ^ Number(turned(x, y) === 0));
    }
  }
  const stream = Array.from({ length: bits.length >> 3 }, (_, at) => bits.slice(at * 8, at * 8 + 8).reduce((byte, one) => (byte << 1) | one, 0));

  const [mending, count] = [[10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 4], [22, 5]][size - 1] as [number, number];
  const room = stream.length - mending * count;
  const lengths = Array.from({ length: count }, (_, at) => Math.floor(room / count) + (at >= count - (room % count) ? 1 : 0));
  const blocks = lengths.map(() => [] as number[]);
  let at = 0;
  for (let place = 0; place < Math.max(...lengths); place++) blocks.forEach((block, index) => place < lengths[index]! && block.push(stream[at++]!));
  const data = blocks.flatMap((block) => [...block]);
  for (let place = 0; place < mending; place++) for (const block of blocks) block.push(stream[at++]!);
  // A block nothing happened to is zero at each of the numbers it was made with.
  const multiply = (a: number, b: number) => {
    let out = 0;
    for (let place = 7; place >= 0; place--) {
      out = (out << 1) ^ (out & 128 ? 0x11d : 0);
      if ((b >> place) & 1) out ^= a;
    }
    return out;
  };
  for (const block of blocks) for (let root = 1, step = 0; step < mending; step++, root = multiply(root, 2)) if (block.reduce((sum, byte) => multiply(sum, root) ^ byte, 0) !== 0) throw new Error("It would have to be mended.");

  const half = data.flatMap((byte) => [byte >> 4, byte & 15]);
  if (half[0] !== 4) throw new Error("It isn't bytes.");
  const length = (half[1]! << 4) | half[2]!;
  return new TextDecoder().decode(Uint8Array.from({ length }, (_, place) => (half[3 + place * 2]! << 4) | half[4 + place * 2]!));
}

describe("a code to scan", () => {
  it("says what it was made for, at every size", () => {
    const address = "https://www.example.com/classes/";
    const sizes = new Set<number>();
    for (let length = 10; length <= 180; length += 5) {
      const text = address.padEnd(length, "bread-that-waits-").slice(0, length);
      const code = scanCode(text)!;
      sizes.add(code.length);
      expect(read(code)).toBe(text);
    }
    expect([...sizes]).toEqual([21, 25, 29, 33, 37, 41, 45, 49, 53]);
  });

  it("takes any letters, counted as the bytes they are", () => {
    expect(read(scanCode("https://example.com/café/خبز")!)).toBe("https://example.com/café/خبز");
  });

  it("is refused for more than fits", () => {
    expect(scanCode("a".repeat(180))).not.toBeNull();
    expect(scanCode("a".repeat(181))).toBeNull();
    expect(scanCode("خ".repeat(91))).toBeNull();
  });
});
