import { describe, expect, it } from "vitest";
import { resolveSite } from "../../core/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { salesChart } from "./dashboard.js";
import { aroundText, directionsUrl, dueText, paymentText, sinceText, whenText } from "./text.js";

const site = resolveSite({ site: { name: "Demo" }, modules: [catalog(), ordering({ delivery: true })] });

describe("paymentText", () => {
  it("says how the customer chose to pay", () => {
    expect(paymentText(site, { paymentMethod: "card", fulfillment: "pickup" })).toBe("Pay online by card");
    expect(paymentText(site, { paymentMethod: "in_store", fulfillment: "pickup" })).toBe("Pay when you collect");
  });

  it("asks a delivery's customer to pay when it arrives, not when they collect", () => {
    expect(paymentText(site, { paymentMethod: "in_store", fulfillment: "delivery" })).toBe("Pay when it arrives");
    expect(paymentText(site, { paymentMethod: "card", fulfillment: "delivery" })).toBe("Pay online by card");
  });
});

describe("times on an order", () => {
  const here = resolveSite({ site: { name: "Demo", timezone: "America/Toronto", locale: "en-CA" }, modules: [catalog(), ordering()] });
  // Tuesday 22 December 2026, 6:00 p.m. in Toronto.
  const now = Date.parse("2026-12-22T23:00:00.000Z");
  const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
  const at = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

  it("says today, tomorrow or the day", () => {
    expect(plain(whenText(here, at(0.75), now))).toBe("Today 6:45 p.m.");
    expect(plain(whenText(here, at(16), now))).toBe("Tomorrow 10:00 a.m.");
    expect(plain(whenText(here, at(48), now))).toBe("Thu, Dec 24, 6:00 p.m.");
    expect(plain(sinceText(here, at(-5), now))).toBe("today 1:00 p.m.");
    expect(plain(sinceText(here, at(48), now))).toBe("Thu, Dec 24, 6:00 p.m.");
    expect(plain(aroundText(here, at(0.75), now))).toBe("6:45 p.m.");
    expect(plain(aroundText(here, at(16), now))).toBe("10:00 a.m. tomorrow");
  });

  it("knows tomorrow by the calendar on the night the clocks change", () => {
    // 12:30 a.m. on 1 November 2026, a day of 25 hours.
    const night = Date.parse("2026-11-01T04:30:00.000Z");
    expect(whenText(here, night + 24 * 3_600_000, night)).toMatch(/^Today/);
    expect(whenText(here, night + 26 * 3_600_000, night)).toMatch(/^Tomorrow/);
  });

  it("tells the kitchen when it's due, and when a time was asked for", () => {
    expect(plain(dueText(here, { promisedAt: at(0.5), scheduledFor: null }, now))).toBe("Due 6:30 p.m.");
    expect(plain(dueText(here, { promisedAt: at(0.5), scheduledFor: at(0.5) }, now))).toBe("For 6:30 p.m.");
    expect(plain(dueText(here, { promisedAt: at(18), scheduledFor: at(18) }, now))).toBe("Tomorrow 12:00 p.m.");
  });
});

describe("the sales chart", () => {
  it("writes each day in money, on a short scale", () => {
    const chart = salesChart(site, [
      { date: "2026-12-21", orders: 1, salesMinor: 124_050 },
      { date: "2026-12-22", orders: 0, salesMinor: 0 },
    ] as unknown as Parameters<typeof salesChart>[1]);
    expect(chart.points).toMatchObject([{ value: 1240.5, text: "$1,240.50", note: "1 order" }, { value: 0, text: "$0.00", note: "0 orders" }]);
    expect(chart.scale.map((step) => step.text)).toEqual(["$0", "$500", "$1K", "$1.5K"]);
  });
});

describe("directionsUrl", () => {
  it("goes to the map point when the address was found", () => {
    expect(directionsUrl({ address: "40 Sample Avenue", latitude: 43.675, longitude: -79.36 })).toBe("https://www.google.com/maps/dir/?api=1&destination=43.675,-79.36");
  });

  it("searches for the address otherwise, and has nothing without one", () => {
    expect(directionsUrl({ address: "40 Sample Avenue, Apt 4", latitude: null, longitude: null })).toBe("https://www.google.com/maps/search/?api=1&query=40%20Sample%20Avenue%2C%20Apt%204");
    expect(directionsUrl({ address: null, latitude: null, longitude: null })).toBeNull();
  });
});
