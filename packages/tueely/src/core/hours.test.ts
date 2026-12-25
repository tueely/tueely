import { describe, expect, it } from "vitest";
import {
  describeHours,
  formatDate,
  formatDates,
  formatDayHours,
  formatDays,
  formatStarts,
  formatTime,
  formatTimes,
  openingSpans,
  openStateAt,
  parseDayHours,
  parseOpeningHours,
  weekdayName,
  type WeeklyHours,
} from "./hours.js";
import { createTranslator } from "./vocabulary.js";

// A restaurant in Toronto: lunch and dinner on weekdays, late on Friday and
// Saturday, closed Mondays. Toronto is UTC-5 in winter and UTC-4 in summer.
const week = parseOpeningHours({
  mon: "closed",
  tue: "11:30-14:30, 17:00-22:00",
  wed: "11:30-14:30, 17:00-22:00",
  thu: "11:30-14:30, 17:00-22:00",
  fri: "11:30-14:30, 17:00-01:00",
  sat: "12:00-01:00",
  sun: "12:00-21:00",
});
const ZONE = "America/Toronto";

// 21 December 2026 is a Monday.
const at = (localTime: string) => new Date(localTime);

describe("parseOpeningHours", () => {
  it("turns each day into ranges in minutes, closed days into none", () => {
    expect(week.mon).toEqual([]);
    expect(week.tue).toEqual([
      { opens: 690, closes: 870 },
      { opens: 1020, closes: 1320 },
    ]);
  });

  it("treats a day left out as closed", () => {
    expect(parseOpeningHours({ tue: "09:00-17:00" }).wed).toEqual([]);
  });

  it("counts a range that ends after midnight past the end of the day", () => {
    expect(week.fri[1]).toEqual({ opens: 1020, closes: 1500 });
  });

  it("reads 00:00-24:00 as all day", () => {
    expect(parseOpeningHours({ sun: "00:00-24:00" }).sun).toEqual([{ opens: 0, closes: 1440 }]);
  });

  it("puts ranges in order and accepts any spacing and 'Closed'", () => {
    const hours = parseOpeningHours({ tue: " 17:00 - 22:00 ,11:30-14:30", wed: "Closed", thu: "" });
    expect(hours.tue.map((range) => range.opens)).toEqual([690, 1020]);
    expect(hours.wed).toEqual([]);
    expect(hours.thu).toEqual([]);
  });

  it.each([
    ["11-22"],
    ["11:00 to 22:00"],
    ["25:00-26:00"],
    ["11:60-12:00"],
    ["24:00-02:00"],
    ["9:00-"],
  ])("explains what it can't read: %s", (value) => {
    expect(() => parseOpeningHours({ tue: value })).toThrow(`Opening hours for "tue" must look like "11:00-22:00"`);
  });

  it("refuses a range that opens and closes at the same time", () => {
    expect(() => parseOpeningHours({ tue: "11:00-11:00" })).toThrow('For all day, write "00:00-24:00".');
  });

  it("refuses ranges that overlap", () => {
    expect(() => parseOpeningHours({ tue: "11:00-15:00, 14:00-22:00" })).toThrow("Two of its ranges overlap.");
  });

  it("refuses a day it doesn't know", () => {
    expect(() => parseOpeningHours({ monday: "09:00-17:00" } as never)).toThrow('not "monday"');
  });
});

describe("openStateAt", () => {
  it("is open during a range, until it closes", () => {
    expect(openStateAt(week, ZONE, at("2026-12-22T12:00:00-05:00"))).toEqual({ open: true, closesAt: "14:30", opensAt: null });
  });

  it("opens at the first minute and closes at the last", () => {
    expect(openStateAt(week, ZONE, at("2026-12-22T11:30:00-05:00")).open).toBe(true);
    expect(openStateAt(week, ZONE, at("2026-12-22T14:30:00-05:00")).open).toBe(false);
  });

  it("knows when it opens again later today", () => {
    expect(openStateAt(week, ZONE, at("2026-12-22T15:00:00-05:00"))).toEqual({
      open: false,
      closesAt: null,
      opensAt: { inDays: 0, day: "tue", time: "17:00" },
    });
  });

  it("knows when it opens tomorrow", () => {
    expect(openStateAt(week, ZONE, at("2026-12-22T23:00:00-05:00")).opensAt).toEqual({ inDays: 1, day: "wed", time: "11:30" });
  });

  it("skips closed days", () => {
    // Sunday evening: Monday is closed, so the next opening is Tuesday.
    expect(openStateAt(week, ZONE, at("2026-12-27T22:00:00-05:00")).opensAt).toEqual({ inDays: 2, day: "tue", time: "11:30" });
  });

  it("stays open after midnight when the night before runs late", () => {
    // Saturday 00:30 is still Friday night.
    expect(openStateAt(week, ZONE, at("2026-12-26T00:30:00-05:00"))).toEqual({ open: true, closesAt: "01:00", opensAt: null });
    expect(openStateAt(week, ZONE, at("2026-12-26T01:30:00-05:00")).opensAt).toEqual({ inDays: 0, day: "sat", time: "12:00" });
  });

  it("uses the business's timezone, daylight saving included", () => {
    // 11:45 on a Tuesday in July in Toronto (UTC-4): open for lunch.
    expect(openStateAt(week, ZONE, at("2026-07-14T11:45:00-04:00")).open).toBe(true);
    // The same moment in Vancouver is 08:45: not open yet.
    expect(openStateAt(week, "America/Vancouver", at("2026-07-14T11:45:00-04:00")).open).toBe(false);
  });

  it("joins ranges that meet at midnight into one opening", () => {
    const allWeekend = parseOpeningHours({ sat: "00:00-24:00", sun: "00:00-24:00" });
    expect(openStateAt(allWeekend, ZONE, at("2026-12-26T12:00:00-05:00"))).toEqual({ open: true, closesAt: "00:00", opensAt: null });
  });

  it("handles always open and never open", () => {
    const allDay = "00:00-24:00";
    const always = parseOpeningHours({ mon: allDay, tue: allDay, wed: allDay, thu: allDay, fri: allDay, sat: allDay, sun: allDay });
    expect(openStateAt(always, ZONE, at("2026-12-22T03:00:00-05:00"))).toEqual({ open: true, closesAt: null, opensAt: null });
    const never: WeeklyHours = parseOpeningHours({});
    expect(openStateAt(never, ZONE, at("2026-12-22T03:00:00-05:00"))).toEqual({ open: false, closesAt: null, opensAt: null });
  });
});

describe("describeHours", () => {
  const t = createTranslator({
    "core.hours": "Opening hours",
    "core.openNow": "Open now",
    "core.closedNow": "Closed now",
    "core.until": "until {time}",
    "core.opensToday": "opens today at {time}",
    "core.opensTomorrow": "opens tomorrow at {time}",
    "core.opensOn": "opens {day} at {time}",
    "core.closed": "Closed",
    "core.openAllDay": "Open 24 hours",
  });
  const describe_ = (now: string, locale = "en-CA") => describeHours(week, { timeZone: ZONE, locale, t, now: at(now) });

  it("says whether it's open now and until when", () => {
    expect(describe_("2026-12-22T12:00:00-05:00").status).toEqual({ open: true, label: "Open now", detail: "until 2:30\u00a0p.m." });
  });

  it("says when it opens next: today, tomorrow or on a named day", () => {
    expect(describe_("2026-12-22T15:00:00-05:00").status.detail).toBe("opens today at 5:00\u00a0p.m.");
    expect(describe_("2026-12-21T10:00:00-05:00").status.detail).toBe("opens tomorrow at 11:30\u00a0a.m.");
    expect(describe_("2026-12-27T22:00:00-05:00").status).toEqual({ open: false, label: "Closed now", detail: "opens Tuesday at 11:30\u00a0a.m." });
  });

  it("lists the week from Monday, marking today", () => {
    const { title, week: days } = describe_("2026-12-22T12:00:00-05:00");
    expect(title).toBe("Opening hours");
    expect(days.map((day) => day.name)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(days[0]).toEqual({ day: "mon", name: "Monday", hours: "Closed", lines: ["Closed"], isToday: false });
    expect(days[1]).toEqual({
      day: "tue",
      name: "Tuesday",
      hours: "11:30\u00a0a.m. – 2:30\u00a0p.m., 5:00\u00a0p.m. – 10:00\u00a0p.m.",
      lines: ["11:30\u00a0a.m. – 2:30\u00a0p.m.", "5:00\u00a0p.m. – 10:00\u00a0p.m."],
      isToday: true,
    });
    expect(days[4]?.hours).toBe("11:30\u00a0a.m. – 2:30\u00a0p.m., 5:00\u00a0p.m. – 1:00\u00a0a.m.");
  });

  it("writes all-day opening in words", () => {
    const hours = parseOpeningHours({ sun: "00:00-24:00" });
    const view = describeHours(hours, { timeZone: ZONE, locale: "en-CA", t, now: at("2026-12-22T12:00:00-05:00") });
    expect(view.week[6]?.hours).toBe("Open 24 hours");
    expect(view.week[6]?.lines).toEqual(["Open 24 hours"]);
  });

  it("uses the locale's own way of writing times and days", () => {
    expect(formatTime("22:00", "fr-CA")).toBe("22\u00a0h\u00a000");
    expect(weekdayName("tue", "fr-CA")).toBe("mardi");
    expect(weekdayName("tue", "en-CA", "short")).toBe("Tue");
    expect(describe_("2026-12-22T12:00:00-05:00", "en-GB").status.detail).toBe("until 14:30");
  });

  it("says when something is on: its days, its times and its dates", () => {
    // Locales differ in the spaces around the dash, and so do versions of the same one.
    // A locale writes "p.m." after a space of its own.
    const plain = (text: string) => text.replace(/\s/g, " ");
    expect(formatDays(["wed", "mon"], "en-CA")).toBe("Monday and Wednesday");
    expect(formatDays(["sat", "mon", "tue", "wed", "thu"], "en-CA")).toBe("Monday – Thursday and Saturday");
    expect(formatDays(["sun", "sat"], "fr-CA")).toBe("samedi et dimanche");
    expect(formatDays([], "en-CA")).toBe("");
    expect([formatTimes("17:00", "18:30", "en-CA"), formatTimes("11:00", "13:00", "en-CA"), formatTimes("22:00", "01:00", "en-CA")].map(plain)).toEqual(["5:00 – 6:30 p.m.", "11:00 a.m. – 1:00 p.m.", "10:00 p.m. – 1:00 a.m."]);
    expect([formatTimes("17:00", "", "en-CA"), formatTimes("", "18:00", "en-CA")]).toEqual(["5:00\u00a0p.m.", ""]);
    // Several in a day: what they share is said once.
    const starts = (times: readonly string[], locale = "en-CA") => plain(formatStarts(times, locale));
    expect(starts(["16:00", "17:00", "19:00"])).toBe("4:00, 5:00 or 7:00 p.m.");
    expect(starts(["09:00", "11:30", "12:00"])).toBe("9:00, 11:30 a.m. or 12:00 p.m.");
    expect(starts(["17:00"])).toBe("5:00 p.m.");
    expect(starts(["10:00", "17:30"], "en-GB")).toBe("10:00 or 17:30");
    expect([formatDates("2027-01-12", "2027-06-20", "en-CA"), formatDates("2027-07-05", "2027-07-16", "en-CA"), formatDates("2027-07-05", "2027-07-05", "en-CA")].map(plain)).toEqual(["January 12 – June 20, 2027", "July 5 – 16, 2027", "July 5, 2027"]);
  });
});

describe("special days", () => {
  const t = createTranslator({ "core.closed": "Closed", "core.closedNow": "Closed now", "core.openNow": "Open now", "core.until": "until {time}", "core.opensOn": "opens {day} at {time}", "core.opensTomorrow": "opens tomorrow at {time}", "core.opensToday": "opens today at {time}" });
  const christmas = [
    { date: "2026-12-24", ranges: parseDayHours("11:30-15:00", "2026-12-24"), note: "Christmas Eve" },
    { date: "2026-12-25", ranges: [], note: "Christmas Day" },
  ];

  it("replace the usual hours on their date", () => {
    // Thursday 24 December at 18:00: usually open for dinner, closed early today.
    const now = at("2026-12-24T18:00:00-05:00");
    expect(openStateAt(week, ZONE, now).open).toBe(true);
    expect(openStateAt(week, ZONE, now, christmas)).toEqual({ open: false, closesAt: null, opensAt: { inDays: 2, day: "sat", time: "12:00" } });
  });

  it("close early, and say so", () => {
    const view = describeHours(week, { timeZone: ZONE, locale: "en-CA", t, now: at("2026-12-24T12:00:00-05:00"), special: christmas });
    expect(view.status).toEqual({ open: true, label: "Open now", detail: "until 3:00\u00a0p.m.", note: "Christmas Eve" });
  });

  it("are listed for the coming four weeks, not the past", () => {
    const view = describeHours(week, { timeZone: ZONE, locale: "en-CA", t, now: at("2026-12-24T12:00:00-05:00"), special: [{ date: "2026-12-01", ranges: [], note: "" }, ...christmas, { date: "2027-02-01", ranges: [], note: "" }] });
    expect(view.changes).toEqual([
      { date: "2026-12-24", name: "Thursday, December 24", hours: "11:30\u00a0a.m. – 3:00\u00a0p.m.", lines: ["11:30\u00a0a.m. – 3:00\u00a0p.m."], note: "Christmas Eve", isToday: true },
      { date: "2026-12-25", name: "Friday, December 25", hours: "Closed", lines: ["Closed"], note: "Christmas Day", isToday: false },
    ]);
  });

  it("let a late night before a closed day still run past midnight", () => {
    // Christmas Day closed, but Thursday's usual close is 22:00 so nothing runs over; Friday night does.
    const boxing = [{ date: "2026-12-26", ranges: [], note: "" }];
    expect(openStateAt(week, ZONE, at("2026-12-26T00:30:00-05:00"), boxing).open).toBe(true);
  });
});

describe("openingSpans", () => {
  it("gives each opening as instants, joining ones that touch", () => {
    const spans = openingSpans(week, ZONE, { from: "2026-12-25", days: 2 });
    expect(spans.map((span) => [span.date, new Date(span.start).toISOString(), new Date(span.end).toISOString()])).toEqual([
      ["2026-12-24", "2026-12-24T16:30:00.000Z", "2026-12-24T19:30:00.000Z"],
      ["2026-12-24", "2026-12-24T22:00:00.000Z", "2026-12-25T03:00:00.000Z"],
      ["2026-12-25", "2026-12-25T16:30:00.000Z", "2026-12-25T19:30:00.000Z"],
      ["2026-12-25", "2026-12-25T22:00:00.000Z", "2026-12-26T06:00:00.000Z"],
      ["2026-12-26", "2026-12-26T17:00:00.000Z", "2026-12-27T06:00:00.000Z"],
    ]);
  });
});

describe("formatDayHours", () => {
  it("writes ranges back the way they're typed", () => {
    expect(formatDayHours(week.tue)).toBe("11:30-14:30, 17:00-22:00");
    expect(formatDayHours(week.fri)).toBe("11:30-14:30, 17:00-01:00");
    expect(formatDayHours(week.mon)).toBe("closed");
    expect(formatDayHours(parseDayHours("00:00-24:00", "sun"))).toBe("00:00-24:00");
  });
});

describe("formatDate", () => {
  it("names a date in the locale", () => {
    expect(formatDate("2026-12-24", "en-CA")).toBe("Thursday, December 24");
    expect(formatDate("2026-12-24", "fr-CA")).toBe("jeudi 24 décembre");
  });
});
