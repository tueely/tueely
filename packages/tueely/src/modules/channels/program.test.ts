import { describe, expect, it } from "vitest";
import { namesDay, readProgram } from "./program.js";

const TORONTO = { locale: "en-CA", timezone: "America/Toronto" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** The times in a text, one on each line: "Mon 20:30 Bread at home". */
const times = (text: string, place = TORONTO, options = {}) => readProgram(text, place, options)?.times.map((time) => `${DAYS[time.weekday]} ${time.startsAt} ${time.title}${time.text ? ` (${time.text})` : ""}`) ?? null;

describe("readProgram", () => {
  it("reads one in two languages, with the times over what's on", () => {
    const text = [
      "Hello everyone,",
      "",
      "All the classes start again on Tuesday 8 April.",
      "",
      "البرنامج الأسبوعي / weekly program:",
      "",
      "الإثنين - 8:30pm",
      "شرح كتاب الخبز في البيت للأستاذ سامي",
      "Reading the book Bread at home by Sam Lee",
      "",
      "الثلاثاء - 8:30pm",
      "",
      "Knife skills",
      "",
      "الجمعة - 6pm",
      "الحساء",
      "Soup / Stock",
      "",
      "See you there",
    ].join("\n");
    expect(readProgram(text, TORONTO)).toEqual({
      times: [
        { weekday: 0, startsAt: "20:30", title: "Reading the book Bread at home", text: "By Sam Lee" },
        { weekday: 1, startsAt: "20:30", title: "Knife skills", text: "" },
        { weekday: 4, startsAt: "18:00", title: "Soup / Stock", text: "" },
      ],
      rest: "Hello everyone,\n\nAll the classes start again on Tuesday 8 April.\n\nSee you there",
    });
    // The same post on a site in Arabic.
    expect(times(text, { locale: "ar", timezone: "America/Toronto" })).toEqual(["Mon 20:30 شرح كتاب الخبز في البيت للأستاذ سامي", "Tue 20:30 Knife skills", "Fri 18:00 الحساء"]);
  });

  it("reads one with everything on a line, however that's written", () => {
    expect(times("Weekly classes\nMonday 8pm: Bread at home\nWed - 6:30 pm - Knife skills (bring your own)")).toEqual(["Mon 20:00 Bread at home", "Wed 18:30 Knife skills (Bring your own)"]);
    expect(times("Schedule\nMonday: Bread at home, 8:30pm\nFriday: Soup at 6 PM")).toEqual(["Mon 20:30 Bread at home", "Fri 18:00 Soup"]);
    expect(times("Every week:\n- **Bread at home:** Mondays at 8:30pm\n- **Knife skills** (Thursdays, 10 am)")).toEqual(["Mon 20:30 Bread at home", "Thu 10:00 Knife skills"]);
    expect(times("Timetable\n8:30pm Monday - Bread at home\n6pm Friday - Soup")).toEqual(["Mon 20:30 Bread at home", "Fri 18:00 Soup"]);
  });

  it("knows several days, days from one to another, and more than one time", () => {
    expect(times("Every week\nMonday and Wednesday, 8pm: Bread at home")).toEqual(["Mon 20:00 Bread at home", "Wed 20:00 Bread at home"]);
    expect(times("Every week\nMon–Thu 6-7pm: Bread at home")).toEqual(["Mon", "Tue", "Wed", "Thu"].map((day) => `${day} 18:00 Bread at home`));
    expect(times("Every week\nMonday to Thursday at 6pm: Bread at home")).toHaveLength(4);
    expect(times("L'horaire\nDu lundi au jeudi à 18 h : Le pain", { locale: "fr-CA", timezone: "America/Toronto" })).toHaveLength(4);
    expect(times("Every week\nMonday - Wednesday - Friday 8pm: Bread at home")).toEqual(["Mon", "Wed", "Fri"].map((day) => `${day} 20:00 Bread at home`));
    expect(times("Every week\nSat & Sun 11 to 1pm: Bread at home")).toEqual(["Sat 11:00 Bread at home", "Sun 11:00 Bread at home"]);
    expect(times("Every week\nSaturday 10am and 2pm: Bread at home")).toEqual(["Sat 10:00 Bread at home", "Sat 14:00 Bread at home"]);
    expect(times("Every week\nMonday\n10am Bread at home\n8pm Knife skills\nTuesday\n8pm Soup")).toEqual(["Mon 10:00 Bread at home", "Mon 20:00 Knife skills", "Tue 20:00 Soup"]);
  });

  it("knows how other places write a time", () => {
    expect(times("L'horaire de la semaine\nLundi 20h30 : Le pain à la maison\nMercredi à 18 h - La soupe", { locale: "fr-CA", timezone: "America/Toronto" })).toEqual(["Mon 20:30 Le pain à la maison", "Wed 18:00 La soupe"]);
    expect(times("Unser Programm\nMontag 20:30 – Brot\nDonnerstag 18:30 – Suppe", { locale: "de-DE", timezone: "Europe/Berlin" })).toEqual(["Mon 20:30 Brot", "Thu 18:30 Suppe"]);
    expect(times("جدول الأسبوع\nيوم الاثنين الساعة ٨ مساءً: الخبز في البيت\nالجمعه ١٠:٣٠ ص - الحساء", { locale: "ar", timezone: "Asia/Dubai" })).toEqual(["Mon 20:00 الخبز في البيت", "Fri 10:30 الحساء"]);
  });

  it("reads nothing when a time could be another", () => {
    expect(times("Every week\nMonday 8:30: Bread at home\nFriday 6pm: Soup")).toBeNull();
    // Where people count to 24 it couldn't.
    expect(times("Every week\nMonday 8:30: Bread at home\nFriday 18:00: Soup", { locale: "en-GB", timezone: "Europe/London" })).toEqual(["Mon 08:30 Bread at home", "Fri 18:00 Soup"]);
  });

  it("goes by the business's own clock", () => {
    expect(times("Every week\nMonday 8pm EST: Bread at home\nFriday 6pm (Toronto time): Soup")).toEqual(["Mon 20:00 Bread at home", "Fri 18:00 Soup"]);
    expect(times("Every week\nMonday 8pm ET / 7pm CT / 1am GMT: Bread at home\nFriday 6pm Eastern: Soup")).toEqual(["Mon 20:00 Bread at home", "Fri 18:00 Eastern: Soup"]);
    expect(times("Every week\nMonday 8pm ET / 7pm CT: Bread at home\nFriday 6pm ET / 5pm CT: Soup", { locale: "en-US", timezone: "America/Chicago" })).toEqual(["Mon 19:00 Bread at home", "Fri 17:00 Soup"]);
    expect(times("Every week\nMonday 8pm GMT: Bread at home\nFriday 6pm GMT: Soup")).toBeNull();
    expect(times("Every week\nMonday 8pm GMT+3: Bread at home\nFriday 6pm EAT: Soup", { locale: "en-KE", timezone: "Africa/Nairobi" })).toEqual(["Mon 20:00 Bread at home", "Fri 18:00 Soup"]);
    // A name in capitals isn't a clock.
    expect(times("EVERY WEEK\nMONDAY 8PM KNIT NIGHT\nFRIDAY 6PM STORY TIME")).toEqual(["Mon 20:00 KNIT NIGHT", "Fri 18:00 STORY TIME"]);
  });

  it("leaves what's on certain days alone", () => {
    expect(times("This week's program\nMonday 8 June, 8pm: Bread at home\nFriday, June 12, 6pm: Soup")).toBeNull();
    expect(times("Our program\nMonday 8/6 8pm\nBread at home\nFriday 12/6 6pm\nSoup")).toBeNull();
    expect(times("Every week\nMonday 8pm, 8 June: Bread at home\nFriday 6pm, 12 June: Soup")).toBeNull();
  });

  it("takes two times for a program only when it says so, or it's pinned", () => {
    const two = "Friday 5pm: the shop closes early\nSaturday 10am: the market";
    expect(times(two)).toBeNull();
    expect(times(`${two}\nSunday 2pm: open house`)).toHaveLength(3);
    expect(times(two, TORONTO, { pinned: true })).toHaveLength(2);
    expect(times("Friday 8pm: Bread at home", TORONTO, { pinned: true })).toEqual(["Fri 20:00 Bread at home"]);
    expect(times("Every Friday 8pm: Bread at home")).toBeNull();
  });

  it("doesn't take news for a program", () => {
    for (const text of [
      "There's no class today, it's moved to tomorrow (Monday) at 8pm.",
      "The classes start again this Friday at 6pm with Soup\n\nOn Tuesday at 830 we go on with Bread at home\n\nPlease note that the door is open from 5:30pm",
      "Every Monday I bake 8 loaves. On Friday 6 of them are gone, on Sunday 2.",
      "8:30",
      "Monday",
      "",
    ])
      expect(times(text)).toBeNull();
  });

  it("keeps what's written about a class with it, up to the next day", () => {
    expect(times("Our program\nMonday 8pm\nBread at home\nWith Sam. Bring a bowl\nFriday after closing\nSoup\n\nTuesday 8pm\nFriday leftovers\nWith Kim")).toEqual(["Mon 20:00 Bread at home (With Sam. Bring a bowl)", "Tue 20:00 Friday leftovers (With Kim)"]);
  });

  it("reads a long text quickly", () => {
    const long = `${"Monday, (8, at - on ".repeat(200)}\n${"a, ".repeat(1300)}`;
    const start = performance.now();
    expect(times(long)).toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("namesDay", () => {
  it("finds a day of the week in a sentence", () => {
    expect(namesDay("We go on (Thursday) as always", TORONTO)).toBe(true);
    expect(namesDay("نعود يوم الثلاثاء", TORONTO)).toBe(true);
    expect(namesDay("Sundries: thus we sat in the sun, on no certain day", TORONTO)).toBe(false);
  });
});
