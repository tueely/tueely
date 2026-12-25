import { describe, expect, it } from "vitest";
import { parseOpeningHours, zonedTime } from "../../core/index.js";
import { asap, buildSlots, isValidScheduledTime, leadMinutes, withinWindows, type Schedule, type TimingSettings } from "./timing.js";

const TZ = "America/Toronto";
const timing: TimingSettings = { prepMinutes: 20, busyMinutes: 0, slotMinutes: 15, scheduleDays: 2, lastOrderMinutes: 15, deliveryHandoffMinutes: 10, deliveryMinutesPerKm: 4 };
const daily = "11:00-21:00";
const schedule: Schedule = {
  week: parseOpeningHours({ mon: daily, tue: daily, wed: daily, thu: daily, fri: daily, sat: daily, sun: daily }),
  special: [],
  timeZone: TZ,
};
// Tuesday 22 December 2026, on Toronto's clock.
const at = (time: string, date = "2026-12-22") => {
  const [hours, minutes] = time.split(":").map(Number);
  return zonedTime(date, hours! * 60 + minutes!, TZ);
};
const MINUTE = 60_000;

describe("leadMinutes", () => {
  it("is the kitchen's time, plus the road's for a delivery", () => {
    expect(leadMinutes(false, timing)).toBe(20);
    expect(leadMinutes(false, { ...timing, busyMinutes: 15 })).toBe(35);
    expect(leadMinutes(true, timing, 2.2)).toBe(20 + 10 + 9);
  });
});

describe("asap", () => {
  it("is ready after the lead time while open", () => {
    expect(asap(at("12:00"), schedule, timing, { isDelivery: false })).toEqual({ ok: true, readyAt: at("12:20") });
  });

  it("stops before closing, and when closed", () => {
    expect(asap(at("20:50"), schedule, timing, { isDelivery: false })).toEqual({ ok: false, problem: "lastOrders" });
    expect(asap(at("22:00"), schedule, timing, { isDelivery: false })).toEqual({ ok: false, problem: "closed" });
    expect(asap(at("09:00"), schedule, timing, { isDelivery: false })).toEqual({ ok: false, problem: "closed" });
  });

  it("is always open for a site without hours, at midnight too", () => {
    for (const time of ["03:00", "23:50", "23:59"]) expect(asap(at(time), { ...schedule, week: null }, timing, { isDelivery: false }), time).toMatchObject({ ok: true });
  });

  it("goes on past midnight when the next day's hours do", () => {
    const allNight = { ...schedule, week: parseOpeningHours({ mon: "00:00-24:00", tue: "00:00-24:00", wed: "00:00-24:00", thu: "00:00-24:00", fri: "00:00-24:00", sat: "00:00-24:00", sun: "00:00-24:00" }) };
    expect(asap(at("23:50"), allNight, timing, { isDelivery: false })).toEqual({ ok: true, readyAt: at("00:10", "2026-12-23") });
    // Tuesday until midnight, and Wednesday from midnight to two.
    const late = { ...schedule, week: parseOpeningHours({ tue: "17:00-24:00", wed: "00:00-02:00" }) };
    expect(asap(at("23:50"), late, timing, { isDelivery: false })).toMatchObject({ ok: true });
    expect(asap(at("01:50", "2026-12-23"), late, timing, { isDelivery: false })).toEqual({ ok: false, problem: "lastOrders" });
    // Midnight is closing time when nothing follows it.
    expect(asap(at("23:50"), { ...late, special: [{ date: "2026-12-23", ranges: [], note: "" }] }, timing, { isDelivery: false })).toEqual({ ok: false, problem: "lastOrders" });
  });

  it("follows a holiday the owner closed", () => {
    expect(asap(at("12:00"), { ...schedule, special: [{ date: "2026-12-22", ranges: [], note: "Staff party" }] }, timing, { isDelivery: false })).toEqual({ ok: false, problem: "closed" });
  });

  it("explains an item's window that the order would miss", () => {
    const lunch = { from: "11:00", until: "15:00", name: "Lunch" };
    expect(asap(at("14:30"), schedule, timing, { isDelivery: false, windows: [lunch] }).ok).toBe(true);
    expect(asap(at("14:50"), schedule, timing, { isDelivery: false, windows: [lunch] })).toEqual({ ok: false, problem: "window", window: lunch });
  });
});

describe("withinWindows", () => {
  it("handles windows that run past midnight", () => {
    const late = [{ from: "22:00", until: "02:00", name: "Late" }];
    expect(withinWindows(at("23:30"), late, TZ)).toBe(true);
    expect(withinWindows(at("01:00", "2026-12-23"), late, TZ)).toBe(true);
    expect(withinWindows(at("12:00"), late, TZ)).toBe(false);
  });
});

describe("buildSlots", () => {
  it("offers times on the quarter hour from the lead time to closing, for each day ahead", () => {
    const days = buildSlots(at("12:03"), schedule, timing, { isDelivery: false });
    expect(days.map((day) => day.date)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
    const today = days[0]!.slots;
    expect(today[0]).toBe(at("12:30"));
    expect(today.at(-1)).toBe(at("21:00"));
    expect(today[1]! - today[0]!).toBe(15 * MINUTE);
    expect(days[1]!.slots[0]).toBe(at("11:30", "2026-12-23"));
  });

  it("ends with the last day, also for a site that's always open", () => {
    const days = buildSlots(at("12:03"), { ...schedule, week: null }, timing, { isDelivery: false });
    expect(days.map((day) => day.date)).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
    expect(days[2]!.slots).toHaveLength(96);
    expect(days[2]!.slots.at(-1)).toBe(at("23:45", "2026-12-24"));
  });

  it("rounds on the business's clock, wherever it is", () => {
    const kolkata = { ...schedule, timeZone: "Asia/Kolkata" };
    const now = zonedTime("2026-12-22", 12 * 60 + 3, "Asia/Kolkata");
    const [first, second] = buildSlots(now, kolkata, { ...timing, slotMinutes: 20 }, { isDelivery: false })[0]!.slots;
    expect(first).toBe(zonedTime("2026-12-22", 12 * 60 + 40, "Asia/Kolkata"));
    expect(second).toBe(zonedTime("2026-12-22", 13 * 60, "Asia/Kolkata"));
  });
});

describe("isValidScheduledTime", () => {
  const check = (time: number) => isValidScheduledTime(time, at("12:03"), schedule, timing, { isDelivery: false });

  it("takes a time far enough ahead and inside the hours", () => {
    expect(check(at("12:30"))).toBe(true);
    expect(check(at("18:00", "2026-12-24"))).toBe(true);
  });

  it("refuses one too soon, too far ahead, or while closed", () => {
    expect(check(at("12:10"))).toBe(false);
    expect(check(at("12:00", "2026-12-25"))).toBe(false);
    expect(check(at("22:00"))).toBe(false);
    expect(check(Number.NaN)).toBe(false);
  });
});
