import { describe, expect, it } from "vitest";
import { changeSince, percentChange, scaleSteps } from "./dashboard.js";

describe("comparing two periods", () => {
  it("says how much more or less, and nothing when there's nothing to compare with", () => {
    expect(percentChange(112, 100)).toBe("+12%");
    // A true minus sign, not a hyphen.
    expect(percentChange(50, 100)).toBe("\u221250%");
    expect(percentChange(100, 100)).toBe("0%");
    expect(percentChange(5, 0)).toBeNull();
  });

  it("colours a change only when there was one", () => {
    expect(changeSince(112, 100, (percent) => `${percent} on last week`)).toEqual({ text: "+12% on last week", good: true });
    expect(changeSince(90, 100)).toMatchObject({ good: false });
    expect(changeSince(100.2, 100)).toEqual({ text: "0%", good: null });
    expect(changeSince(5, 0)).toBeNull();
  });
});

describe("a chart's scale", () => {
  it("goes up in round steps to at least the highest value, in no more than five lines", () => {
    expect(scaleSteps(0)).toEqual([0, 1]);
    expect(scaleSteps(2)).toEqual([0, 1, 2]);
    expect(scaleSteps(1240)).toEqual([0, 500, 1000, 1500]);
    for (const highest of [1, 3, 7, 11, 28, 99, 100, 101, 249, 260, 999, 1001, 7_431, 48_000]) {
      const steps = scaleSteps(highest);
      expect(steps.at(-1)).toBeGreaterThanOrEqual(highest);
      expect(steps.length).toBeLessThanOrEqual(5);
      expect(steps.every(Number.isInteger)).toBe(true);
    }
  });
});
