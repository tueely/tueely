import { describe, expect, it } from "vitest";
import {
  addDays,
  clockTime,
  daysBetween,
  isLocalDate,
  localDate,
  localMinutes,
  offsetMinutes,
  parseClockTime,
  weekdayIndex,
  zonedTime,
} from "./time.js";

const ZONE = "America/Toronto";

describe("local dates", () => {
  it("knows real dates from look-alikes", () => {
    expect(isLocalDate("2026-12-24")).toBe(true);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("24/12/2026")).toBe(false);
  });

  it("gives the date and time on the business's clock, not the server's", () => {
    // 03:30 UTC on 22 December is still the evening of the 21st in Toronto.
    const instant = new Date("2026-12-22T03:30:00Z");
    expect(localDate(instant, ZONE)).toBe("2026-12-21");
    expect(localMinutes(instant, ZONE)).toBe(22 * 60 + 30);
    expect(localDate(instant, "Africa/Nairobi")).toBe("2026-12-22");
  });

  it("counts days across months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-24", "2027-01-02")).toBe(9);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);
  });

  it("numbers weekdays from Monday", () => {
    expect(weekdayIndex("2026-12-21")).toBe(0);
    expect(weekdayIndex("2026-12-27")).toBe(6);
  });
});

describe("zonedTime", () => {
  it("finds the instant the business's clock shows a time", () => {
    expect(new Date(zonedTime("2026-12-22", 18 * 60, ZONE)).toISOString()).toBe("2026-12-22T23:00:00.000Z");
    expect(new Date(zonedTime("2026-07-14", 18 * 60, ZONE)).toISOString()).toBe("2026-07-14T22:00:00.000Z");
  });

  it("runs past midnight into the next day", () => {
    expect(new Date(zonedTime("2026-12-25", 25 * 60, ZONE)).toISOString()).toBe("2026-12-26T06:00:00.000Z");
  });

  it("copes with the nights the clocks change", () => {
    // 8 March 2026: 02:00 jumps to 03:00 in Toronto. 02:30 doesn't exist; it lands an hour on.
    expect(new Date(zonedTime("2026-03-08", 150, ZONE)).toISOString()).toBe("2026-03-08T07:30:00.000Z");
    expect(new Date(zonedTime("2026-03-08", 180, ZONE)).toISOString()).toBe("2026-03-08T07:00:00.000Z");
    // 1 November 2026: 01:30 happens twice. Either is a fair answer; it's one of them.
    const twice = new Date(zonedTime("2026-11-01", 90, ZONE)).toISOString();
    expect(["2026-11-01T05:30:00.000Z", "2026-11-01T06:30:00.000Z"]).toContain(twice);
  });

  it("knows each zone's distance from UTC", () => {
    expect(offsetMinutes(new Date("2026-12-22T12:00:00Z"), ZONE)).toBe(-300);
    expect(offsetMinutes(new Date("2026-07-14T12:00:00Z"), ZONE)).toBe(-240);
    expect(offsetMinutes(new Date("2026-07-14T12:00:00Z"), "Asia/Kolkata")).toBe(330);
  });
});

describe("clock times", () => {
  it("writes and reads HH:MM", () => {
    expect(clockTime(1110)).toBe("18:30");
    expect(clockTime(1500)).toBe("01:00");
    expect(parseClockTime("18:30")).toBe(1110);
    expect(parseClockTime("8:05")).toBe(485);
    expect(parseClockTime("24:00")).toBeNull();
    expect(parseClockTime("18.30")).toBeNull();
  });
});
