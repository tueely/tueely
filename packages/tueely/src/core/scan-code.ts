/**
 * A code to scan with a phone's camera, for an address on something nobody
 * can press: a picture, a flyer, a card on the table. It's the square kind
 * every phone reads (ISO/IEC 18004), and only as much of it as an address
 * needs: up to 180 characters, with enough to spare that it still reads
 * with a crease or a thumb over a corner.
 */

// By size, from 1 to 9. All the bytes that fit, then how many of them mend
// what can't be read in each block, and into how many blocks they're split.
const SIZES: readonly (readonly [bytes: number, mending: number, blocks: number])[] = [
  [26, 10, 1],
  [44, 16, 1],
  [70, 26, 1],
  [100, 18, 2],
  [134, 24, 2],
  [172, 16, 4],
  [196, 18, 4],
  [242, 22, 4],
  [292, 22, 5],
];
/** Where the middles of the small squares are, along both sides. They tell a camera how the paper bends. */
const SQUARES: readonly (readonly number[])[] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46]];

/** Which cells are turned over. One of the eight is used: the one that leaves the fewest shapes a camera could mistake. */
const PATTERNS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

/** The code as rows of cells, true for a dark one, without the light edge it needs around it. Null for a text that's too long. */
export function scanCode(text: string): readonly (readonly boolean[])[] | null {
  const bytes = new TextEncoder().encode(text);
  const index = SIZES.findIndex(([all, mending, blocks]) => bytes.length + 2 <= all - mending * blocks);
  if (index === -1) return null;
  const { cells, free } = frame(index + 1);

  // From the bottom right, up and down in pairs of columns.
  const stream = arrange(bytes, SIZES[index]!);
  free.forEach(([x, y], at) => {
    cells[y]![x] = (((stream[at >> 3] ?? 0) >> (7 - (at & 7))) & 1) === 1;
  });
  const candidates = PATTERNS.map((turns, pattern) => {
    const turned = cells.map((row) => row.map(Boolean));
    for (const [x, y] of free) if (turns(x, y)) turned[y]![x] = !turned[y]![x];
    writePattern(turned, pattern);
    return { turned, faults: faultsIn(turned) };
  });
  return candidates.reduce((best, next) => (next.faults < best.faults ? next : best)).turned;
}

/** The text as bytes in the order they're written: each block's first, then each block's second, with what mends them at the end. */
function arrange(bytes: Uint8Array, [all, mending, count]: readonly [number, number, number]): number[] {
  const room = all - mending * count;
  // Half a byte says these are bytes, one says how many, and half a byte says it's the end.
  const data: number[] = [];
  let half = 4;
  for (const byte of [bytes.length, ...bytes]) {
    data.push((half << 4) | (byte >> 4));
    half = byte & 15;
  }
  data.push(half << 4);
  for (let filler = 0xec; data.length < room; filler ^= 0xec ^ 0x11) data.push(filler);

  const length = Math.floor(room / count);
  const longer = count - (room % count);
  const blocks: number[][] = [];
  for (let at = 0; blocks.length < count; ) {
    const end = at + length + (blocks.length >= longer ? 1 : 0);
    blocks.push(data.slice(at, end));
    at = end;
  }
  const mends = blocks.map((block) => mendingFor(block, mending));
  const out: number[] = [];
  for (const [parts, most] of [[blocks, length + 1], [mends, mending]] as const) for (let at = 0; at < most; at++) for (const part of parts) if (at < part.length) out.push(part[at]!);
  return out;
}

/** What two bytes make in the arithmetic these codes are mended with, where adding is XOR. */
function times(a: number, b: number): number {
  let product = 0;
  for (let left = a, right = b; right > 0; right >>= 1) {
    if (right & 1) product ^= left;
    left = left & 128 ? (left << 1) ^ 0x11d : left << 1;
  }
  return product;
}

/** The remainder of a block divided by (x + 1)(x + 2)(x + 4)…: whatever is changed later no longer divides evenly, and says where. */
function mendingFor(block: readonly number[], count: number): number[] {
  let divisor = [1];
  for (let step = 0, root = 1; step < count; step++, root = times(root, 2)) {
    const next = [...divisor, 0];
    divisor.forEach((value, at) => (next[at + 1]! ^= times(value, root)));
    divisor = next;
  }
  const rest = new Array<number>(count).fill(0);
  for (const byte of block) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    for (let at = 0; at < count; at++) rest[at]! ^= times(divisor[at + 1]!, factor);
  }
  return rest;
}

/** Everything that's the same for each text of a size, and the cells left for the text, in the order it's written. */
function frame(size: number): { readonly cells: boolean[][]; readonly free: readonly (readonly [x: number, y: number])[] } {
  const side = 17 + size * 4;
  const cells: (boolean | null)[][] = Array.from({ length: side }, () => new Array<boolean | null>(side).fill(null));
  const put = (x: number, y: number, dark: boolean) => {
    if (cells[y]?.[x] !== undefined) cells[y]![x] = dark;
  };
  for (let at = 0; at < side; at++) {
    put(at, 6, at % 2 === 0);
    put(6, at, at % 2 === 0);
  }
  // The three big squares in the corners, each in a frame and with a light edge.
  for (const [left, top] of [[3, 3], [side - 4, 3], [3, side - 4]] as const)
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) put(left + x, top + y, ![2, 4].includes(Math.max(Math.abs(x), Math.abs(y))));
  const middles = SQUARES[size - 1]!;
  const last = middles.at(-1) ?? 0;
  for (const top of middles)
    for (const left of middles) {
      if ((top === 6 && (left === 6 || left === last)) || (left === 6 && top === last)) continue;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(left + x, top + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
  // Kept for the pattern's number, which is written once it's chosen.
  for (let at = 0; at < 9; at++) for (const [x, y] of [[8, at], [at, 8], [8, side - at], [side - at, 8]] as const) if (cells[y]?.[x] === null) put(x, y, false);
  put(8, side - 8, true);
  // A big one says how big it is.
  if (size >= 7) {
    const bits = (size << 12) | remainder(size, 12, 0x1f25);
    for (let at = 0; at < 18; at++) {
      const [far, near] = [side - 11 + (at % 3), Math.floor(at / 3)];
      put(far, near, ((bits >> at) & 1) === 1);
      put(near, far, ((bits >> at) & 1) === 1);
    }
  }

  const free: [number, number][] = [];
  let isUp = true;
  for (let right = side - 1; right > 0; right -= 2) {
    // The line of dots is a column of its own.
    if (right === 6) right--;
    for (let step = 0; step < side; step++)
      for (const x of [right, right - 1]) {
        const y = isUp ? side - 1 - step : step;
        if (cells[y]![x] === null) free.push([x, y]);
      }
    isUp = !isUp;
  }
  return { cells: cells as boolean[][], free };
}

/** Bits that check a number, for the two that are written beside the corners. */
function remainder(value: number, bits: number, divisor: number): number {
  let rest = value << bits;
  for (let at = 31 - Math.clz32(rest); at >= bits; at--) if ((rest >> at) & 1) rest ^= divisor << (at - bits);
  return rest;
}

/** Writes which pattern was used, twice. */
function writePattern(cells: boolean[][], pattern: number): void {
  const side = cells.length;
  const bits = ((pattern << 10) | remainder(pattern, 10, 0x537)) ^ 0x5412;
  for (let at = 0; at < 15; at++) {
    const dark = ((bits >> at) & 1) === 1;
    // Around the top left corner, over the lines of dots.
    if (at < 8) cells[at < 6 ? at : at + 1]![8] = dark;
    else cells[8]![at === 8 ? 7 : 14 - at] = dark;
    if (at < 8) cells[8]![side - 1 - at] = dark;
    else cells[side - 15 + at]![8] = dark;
  }
}

/** How much there is in it that makes it harder to read: long stretches and blocks of one colour, what looks like a corner, and more dark than light. */
function faultsIn(cells: readonly (readonly boolean[])[]): number {
  const rows = cells.map((row) => row.map(Number).join(""));
  const columns = cells.map((_, x) => cells.map((row) => Number(row[x])).join(""));
  let faults = 0;
  for (const line of [...rows, ...columns]) {
    for (const [stretch] of line.matchAll(/0{5,}|1{5,}/g)) faults += stretch.length - 2;
    faults += 40 * [...line.matchAll(/(?=10111010000|00001011101)/g)].length;
  }
  for (let y = 1; y < rows.length; y++) for (let x = 1; x < rows.length; x++) if (/^(0000|1111)$/.test(rows[y - 1]!.slice(x - 1, x + 1) + rows[y]!.slice(x - 1, x + 1))) faults += 3;
  const dark = rows.join("").replaceAll("0", "").length / rows.length ** 2;
  return faults + 10 * Math.floor(Math.abs(dark - 0.5) * 20);
}
