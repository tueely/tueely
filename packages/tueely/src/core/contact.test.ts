import { describe, expect, it } from "vitest";
import { describeContact, formatAddress, mapSearchUrl, phoneHref } from "./contact.js";
import { createTranslator } from "./vocabulary.js";

const address = { street: "12 Example Street", city: "Toronto", region: "ON", postalCode: "M5V 2T6", country: "CA" };

describe("formatAddress", () => {
  it("writes the address on one line, leaving out the country", () => {
    expect(formatAddress(address)).toBe("12 Example Street, Toronto, ON M5V 2T6");
  });

  it("skips the parts it doesn't have", () => {
    expect(formatAddress({ street: "12 Example Street", city: "Toronto" })).toBe("12 Example Street, Toronto");
    expect(formatAddress({ street: "12 Example Street", city: "Toronto", postalCode: "M5V 2T6" })).toBe("12 Example Street, Toronto, M5V 2T6");
  });
});

describe("links", () => {
  it("searches the map for the address", () => {
    expect(mapSearchUrl(address)).toBe(
      "https://www.google.com/maps/search/?api=1&query=12%20Example%20Street%2C%20Toronto%2C%20ON%20M5V%202T6",
    );
  });

  it("dials the number without spaces or punctuation", () => {
    expect(phoneHref("+1 (416) 555-0123")).toBe("tel:+14165550123");
    expect(phoneHref("(416) 555-0123")).toBe("tel:4165550123");
  });

  it("dials from anywhere once the country's known", () => {
    expect(phoneHref("(416) 555-0123", "CA")).toBe("tel:+14165550123");
    expect(phoneHref("020 7946 0958", "GB")).toBe("tel:+442079460958");
  });
});

describe("describeContact", () => {
  const t = createTranslator({ "core.contact": "Contact", "core.address": "Address", "core.phone": "Phone", "core.email": "Email", "core.directions": "Get directions" });

  it("is null when there's nothing to show", () => {
    expect(describeContact(undefined, t)).toBeNull();
    expect(describeContact({}, t)).toBeNull();
    expect(describeContact({ mapUrl: "https://maps.example/x" }, t)).toBeNull();
  });

  it("gives each part its words and link", () => {
    expect(describeContact({ address, phone: "+1 416 555 0123", email: "hello@example.com" }, t)).toEqual({
      title: "Contact",
      address: {
        label: "Address",
        text: "12 Example Street, Toronto, ON M5V 2T6",
        mapUrl: mapSearchUrl(address),
        directions: "Get directions",
      },
      phone: { label: "Phone", text: "+1 416 555 0123", href: "tel:+14165550123" },
      email: { label: "Email", text: "hello@example.com", href: "mailto:hello@example.com" },
    });
  });

  it("shows a number the way it was written, and dials it with its country's code", () => {
    expect(describeContact({ phone: "(416) 555-0123" }, t, "CA")!.phone).toEqual({ label: "Phone", text: "(416) 555-0123", href: "tel:+14165550123" });
  });

  it("uses the site's own map link, and leaves out what it doesn't have", () => {
    const view = describeContact({ address, mapUrl: "https://maps.example/demo" }, t);
    expect(view?.address?.mapUrl).toBe("https://maps.example/demo");
    expect(view?.phone).toBeNull();
    expect(view?.email).toBeNull();
  });
});
