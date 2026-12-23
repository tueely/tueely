import { describe, expect, it } from "vitest";
import { readBusiness, withBusiness } from "./business.js";
import { resolveSite } from "./config.js";

const site = {
  name: "The Shop",
  tagline: "Since 1990",
  contact: { phone: "+1 416 555 0100", address: { street: "1 Example St", city: "Toronto" }, mapUrl: "https://maps.example.com/1" },
};

describe("readBusiness", () => {
  it("keeps only what makes sense", () => {
    expect(readBusiness("nonsense")).toEqual({});
    expect(readBusiness({ name: "  ", tagline: "", phone: 5, links: [{ label: "Bad", href: "javascript:alert(1)" }, { label: "Photos", href: "https://example.com/us" }] })).toEqual({
      tagline: "",
      links: [{ label: "Photos", href: "https://example.com/us" }],
    });
  });

  it("takes an address only with a street and a city", () => {
    expect(readBusiness({ address: { street: "2 New St" } })).toEqual({});
    expect(readBusiness({ address: { street: "2 New St", city: "Hamilton", country: "ca" } }).address).toEqual({ street: "2 New St", city: "Hamilton", country: "CA" });
  });
});

describe("withBusiness", () => {
  it("changes what was saved and leaves the rest", () => {
    expect(withBusiness(site, {})).toBe(site);
    const changed = withBusiness(site, { name: "The New Shop", tagline: "", email: "hello@example.com" });
    expect(changed.name).toBe("The New Shop");
    expect(changed).not.toHaveProperty("tagline");
    expect(changed.contact).toMatchObject({ phone: "+1 416 555 0100", email: "hello@example.com" });
  });

  it("drops the config's map link when the address moves", () => {
    expect(withBusiness(site, { address: { street: "1 Example St", city: "Toronto" } }).contact?.mapUrl).toBe("https://maps.example.com/1");
    expect(withBusiness(site, { address: { street: "2 New St", city: "Toronto" } }).contact).not.toHaveProperty("mapUrl");
    expect(withBusiness(site, { address: null }).contact).toEqual({ phone: "+1 416 555 0100" });
  });
});

describe("resolved.adjust", () => {
  it("gives the site with the owner's details, once for each change", () => {
    const resolved = resolveSite({ site, modules: [] });
    const changed = resolved.adjust({ business: { name: "The New Shop" } });
    expect(changed.site.name).toBe("The New Shop");
    expect(changed.whole).toBe(resolved);
    expect(resolved.adjust({ business: { name: "The New Shop" } })).toBe(changed);
    expect(changed.adjust({})).toBe(resolved);
    expect(resolved.adjust({ business: {}, off: [] })).toBe(resolved);
  });
});
