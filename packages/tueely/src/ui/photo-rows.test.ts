import { describe, expect, it } from "vitest";
import { photoRows } from "./photo-rows.js";

/** How many are in each row, for photos of these shapes. */
const rows = (...shapes: number[]) => photoRows(shapes, (shape) => shape).map((row) => row.length);
const WIDE = 1.5;
const TALL = 0.75;

describe("photos in rows", () => {
  it("puts two wide ones together, and starts with a big one when there are three", () => {
    expect(rows(WIDE, WIDE)).toEqual([2]);
    expect(rows(WIDE, WIDE, WIDE)).toEqual([1, 2]);
    expect(rows(WIDE, WIDE, WIDE, WIDE)).toEqual([2, 2]);
    expect(rows(WIDE, WIDE, WIDE, WIDE, WIDE)).toEqual([1, 2, 2]);
  });

  it("puts more tall ones in a row, and a very wide one by itself", () => {
    expect(rows(TALL, TALL, TALL)).toEqual([3]);
    expect(rows(1, 1, 1)).toEqual([3]);
    expect(rows(3, WIDE, TALL)).toEqual([1, 2]);
    expect(rows(WIDE, TALL)).toEqual([2]);
  });

  it("keeps every photo, in order", () => {
    const shapes = Array.from({ length: 23 }, (_, index) => 0.5 + (index % 7) * 0.4);
    expect(photoRows(shapes, (shape) => shape).flat()).toEqual(shapes);
    expect(photoRows([], () => 1)).toEqual([]);
    expect(rows(9)).toEqual([1]);
  });
});
