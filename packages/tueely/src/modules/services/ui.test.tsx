import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { Weekday } from "../../core/index.js";
import { ServiceCards, ServiceList, TimeLines, WeekBoard, type ServiceView, type TimeView, type WeekView } from "./ui.js";

const draw = (element: ReactElement) => renderToStaticMarkup(<MemoryRouter>{element}</MemoryRouter>);
const time = (days: string, when: string): TimeView => ({ id: days, days, time: when, each: [], note: "" });
const service = (name: string, more: Partial<ServiceView> = {}): ServiceView => ({ id: name, href: `/services/${name}`, name, summary: "", audience: "", price: "$40", duration: null, dates: null, times: [], moreTimes: null, status: null, action: { href: "/contact", label: "Register" }, visit: null, photo: null, ...more });

describe("the week, where there's room for a day at a time", () => {
  const week = (start: Weekday, ...days: readonly Weekday[]): WeekView => ({
    title: "The week",
    today: "Today",
    start,
    days: days.map((day) => ({ day, name: `The ${day}`, short: day.toUpperCase(), isToday: day === "wed", entries: [{ id: day, time: "", name: `Class on ${day}`, note: "", href: "/services/a" }] })),
  });

  it("starts with the day it's told, and has a button for each of them", () => {
    const html = draw(<WeekBoard week={week("wed", "mon", "wed", "fri")} />);
    expect([...html.matchAll(/<button[^>]*aria-label="([^"]+)"[^>]*aria-pressed="(\w+)"/g)].map((match) => [match[1], match[2]])).toEqual([["The mon", "false"], ["The wed", "true"], ["The fri", "false"]]);
    // The others are there for a wide screen, and for whoever reads the page without one.
    expect([...html.matchAll(/<li class="([^"]*)"><h3[^>]*>The (\w+)/g)].map((match) => [match[2], match[1]!.includes("max-lg:hidden")])).toEqual([["mon", true], ["wed", false], ["fri", true]]);
  });

  it("shows two days without asking which", () => {
    const html = draw(<WeekBoard week={week("mon", "mon", "fri")} />);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("max-lg:hidden");
  });
});

describe("cards of what's on offer", () => {
  const cards = (count: number, isBrief: boolean) => draw(<ServiceCards services={Array.from({ length: count }, (_, index) => service(`s${index}`, { times: [time("Monday", "5:00 p.m.")] }))} isBrief={isBrief} />);

  it("are a line each on a phone, where they lead to a page and there are more than a few", () => {
    expect(cards(4, true)).toContain("max-sm:hidden");
    expect(cards(3, true)).not.toContain("max-sm:hidden");
    expect(cards(8, false)).not.toContain("max-sm:hidden");
  });

  it("say how many times there are besides the ones there's room for", () => {
    const times = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day) => time(day, "5:00 p.m."));
    const html = draw(<ServiceCards services={[service("a", { times, moreTimes: "And 2 more" }), service("b")]} />);
    expect(html).toContain("Thursday");
    expect(html).not.toContain("Friday");
    expect(html).toContain("And 2 more");
  });
});

describe("a list of times", () => {
  it("puts them all under their days in a narrow place, or none of them", () => {
    const stacked = (...times: readonly TimeView[]) => draw(<TimeLines dates={null} times={times} />).split("@max-[27rem]:grid").length - 1;
    expect(stacked(time("Monday", "5:00 p.m."), time("Tuesday", "6:00 p.m."))).toBe(0);
    expect(stacked(time("Monday", "5:00 p.m."), time("Tuesday and Thursday", "4:00, 5:00, 6:00 or 7:00 p.m."))).toBe(2);
  });
});

describe("a list under its heading", () => {
  it("leaves a heading that says the same as what's under it to screen readers", () => {
    const list = (isSaid: boolean) => draw(<ServiceList id="kindergarten" name="Kindergarten" description="" services={[service("Kindergarten")]} layout="cards" isSaid={isSaid} />);
    expect(/<h2[^>]*class="([^"]*)"/.exec(list(true))![1]).toBe("sr-only");
    expect(/<h2[^>]*class="([^"]*)"/.exec(list(false))![1]).toBe("display-lg");
  });
});
