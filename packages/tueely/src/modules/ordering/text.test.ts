import { describe, expect, it } from "vitest";
import { resolveSite } from "../../core/index.js";
import { catalog } from "../catalog/index.js";
import { ordering } from "./index.js";
import { directionsUrl, paymentText } from "./text.js";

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

describe("directionsUrl", () => {
  it("goes to the map point when the address was found", () => {
    expect(directionsUrl({ address: "40 Sample Avenue", latitude: 43.675, longitude: -79.36 })).toBe("https://www.google.com/maps/dir/?api=1&destination=43.675,-79.36");
  });

  it("searches for the address otherwise, and has nothing without one", () => {
    expect(directionsUrl({ address: "40 Sample Avenue, Apt 4", latitude: null, longitude: null })).toBe("https://www.google.com/maps/search/?api=1&query=40%20Sample%20Avenue%2C%20Apt%204");
    expect(directionsUrl({ address: null, latitude: null, longitude: null })).toBeNull();
  });
});
