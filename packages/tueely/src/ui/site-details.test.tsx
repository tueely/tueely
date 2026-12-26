import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { describeContact, describeHours, parseOpeningHours, resolveSite } from "../core/index.js";
import { ContactDetails } from "./contact-details.js";
import { HoursTable } from "./hours-table.js";
import { JsonLd, jsonForScript } from "./json-ld.js";
import { OpenStatus } from "./open-status.js";

const site = resolveSite({ site: { name: "Demo" }, modules: [] });
const hours = describeHours(parseOpeningHours({ mon: "closed", tue: "11:30-14:30, 17:00-22:00" }), {
  timeZone: "America/Toronto",
  locale: "en-CA",
  t: site.t,
  now: new Date("2026-12-22T12:00:00-05:00"), // Tuesday lunch
});

describe("OpenStatus", () => {
  it("says whether it's open and until when", () => {
    const html = renderToStaticMarkup(<OpenStatus status={hours.status} />);
    expect(html).toContain(">Open now</span>");
    expect(html).toContain(">until 2:30\u00a0p.m.</span>");
    // The dot is green only while it's open, and says nothing to a screen reader.
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*bg-success/);
  });

  it("says closed without a green dot, and leaves out the detail when there is none", () => {
    const html = renderToStaticMarkup(<OpenStatus status={{ open: false, label: "Closed now", detail: null }} />);
    expect(html.replace(/<[^>]+>/g, "")).toBe("Closed now");
    expect(html).not.toContain("bg-success");
  });
});

describe("HoursTable", () => {
  it("lists every day and marks today for screen readers too", () => {
    const html = renderToStaticMarkup(<HoursTable hours={hours} />);
    expect(html).toContain('<caption class="sr-only">Opening hours</caption>');
    expect(html.match(/<tr/g)).toHaveLength(7);
    expect(html.match(/aria-current/g)).toHaveLength(1);
    expect(html).toMatch(/<tr aria-current="date"[^>]*><th scope="row"[^>]*>Tuesday<\/th>/);
    expect(html).toContain('<span class="block">Closed</span>');
    expect(html).toContain('<span class="block">11:30\u00a0a.m. – 2:30\u00a0p.m.</span><span class="block">5:00\u00a0p.m. – 10:00\u00a0p.m.</span>');
  });
});

describe("ContactDetails", () => {
  const contact = describeContact(
    { phone: "+1 416 555 0123", email: "hello@example.com", address: { street: "12 Example Street", city: "Toronto", region: "ON" } },
    site.t,
  );

  it("links the address to a map, the phone to a call and the email to a message", () => {
    const html = renderToStaticMarkup(<ContactDetails contact={contact!} />);
    expect(html).toContain("12 Example Street, Toronto, ON");
    expect(html).toContain('href="https://www.google.com/maps/search/?api=1&amp;query=12%20Example%20Street%2C%20Toronto%2C%20ON"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="tel:+14165550123"');
    expect(html).toContain('href="mailto:hello@example.com"');
  });

  it("shows only what the site has", () => {
    const html = renderToStaticMarkup(<ContactDetails contact={describeContact({ email: "hello@example.com" }, site.t)!} />);
    expect(html).not.toContain("tel:");
    expect(html).not.toContain("Get directions");
  });
});

describe("JsonLd", () => {
  it("writes the data as JSON-LD", () => {
    const html = renderToStaticMarkup(<JsonLd data={{ "@type": "Restaurant", name: "Demo" }} />);
    expect(html).toBe('<script type="application/ld+json">{"@type":"Restaurant","name":"Demo"}</script>');
  });

  it("can't be closed early by text from the database", () => {
    const json = jsonForScript({ name: "</script><script>alert(1)</script> & more" });
    expect(json).not.toContain("<");
    expect(json).not.toContain(">");
    expect(JSON.parse(json)).toEqual({ name: "</script><script>alert(1)</script> & more" });
  });
});
