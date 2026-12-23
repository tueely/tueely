import { describe, expect, it } from "vitest";
import { cashSuggestions, computeTotals, deliveryFee, distanceKm, taxInside, taxOnTop, tipForPercent, type PricingSettings } from "./pricing.js";

const noTax: PricingSettings = { taxRate: 0, taxIncluded: false, taxDelivery: false, delivery: null, tips: false };
const line = (unitPriceMinor: number, quantity = 1, isTaxable = true) => ({ unitPriceMinor, quantity, isTaxable });

describe("deliveryFee", () => {
  const pricing = { feeMinor: 500, perKmMinor: 100, includedKm: 3, freeOverMinor: 5000 };

  it("charges the base fee inside the included distance", () => {
    expect(deliveryFee(0, 1000, pricing)).toBe(500);
    expect(deliveryFee(3, 1000, pricing)).toBe(500);
  });

  it("adds each started kilometre past it", () => {
    expect(deliveryFee(3.01, 1000, pricing)).toBe(600);
    expect(deliveryFee(5, 1000, pricing)).toBe(700);
    expect(deliveryFee(5.5, 1000, pricing)).toBe(800);
  });

  it("is free from the threshold, and never free when the threshold is 0", () => {
    expect(deliveryFee(10, 5000, pricing)).toBe(0);
    expect(deliveryFee(0, 100_000, { ...pricing, freeOverMinor: 0 })).toBe(500);
  });
});

describe("distanceKm", () => {
  it("measures between two points to two decimals", () => {
    // Two points in Toronto about 1.1 km apart.
    expect(distanceKm({ lat: 43.6532, lng: -79.3832 }, { lat: 43.6629, lng: -79.3957 })).toBeCloseTo(1.45, 1);
    expect(distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
  });
});

describe("tax", () => {
  it("finds the tax inside a price that includes it", () => {
    expect(taxInside(11_600, 1600)).toBe(1600);
    expect(taxInside(1000, 0)).toBe(0);
  });

  it("adds tax on top", () => {
    expect(taxOnTop(10_000, 1300)).toBe(1300);
    expect(taxOnTop(999, 1300)).toBe(130);
  });
});

describe("computeTotals", () => {
  it("adds up lines with no tax", () => {
    expect(computeTotals({ lines: [line(650, 2), line(1200)], pricing: noTax, distanceKm: null, isDelivery: false })).toEqual({
      subtotalMinor: 2500,
      discountMinor: 0,
      deliveryMinor: 0,
      taxMinor: 0,
      taxIncluded: false,
      tipMinor: 0,
      totalMinor: 2500,
    });
  });

  it("adds sales tax on taxable lines only", () => {
    const totals = computeTotals({ lines: [line(1000), line(1000, 1, false)], pricing: { ...noTax, taxRate: 1300 }, distanceKm: null, isDelivery: false });
    expect(totals.taxMinor).toBe(130);
    expect(totals.totalMinor).toBe(2130);
  });

  it("shows the VAT inside prices without adding it", () => {
    const totals = computeTotals({ lines: [line(11_600)], pricing: { ...noTax, taxRate: 1600, taxIncluded: true }, distanceKm: null, isDelivery: false });
    expect(totals).toMatchObject({ taxMinor: 1600, taxIncluded: true, totalMinor: 11_600 });
  });

  it("takes a discount off before tax, shared across taxable and untaxed lines", () => {
    const totals = computeTotals({
      lines: [line(1000), line(1000, 1, false)],
      pricing: { ...noTax, taxRate: 1000 },
      distanceKm: null,
      isDelivery: false,
      discountMinor: 500,
    });
    // Half the discount comes off the taxable 10.00, so tax is on 7.50.
    expect(totals).toMatchObject({ discountMinor: 500, taxMinor: 75, totalMinor: 1575 });
  });

  it("never discounts more than the goods", () => {
    expect(computeTotals({ lines: [line(500)], pricing: noTax, distanceKm: null, isDelivery: false, discountMinor: 900 })).toMatchObject({ discountMinor: 500, totalMinor: 0 });
  });

  it("adds delivery by distance, and taxes it only when set to", () => {
    const delivery = { feeMinor: 400, perKmMinor: 100, includedKm: 2, freeOverMinor: 0 };
    const base = { lines: [line(2000)], distanceKm: 4, isDelivery: true };
    expect(computeTotals({ ...base, pricing: { ...noTax, taxRate: 1000, delivery } })).toMatchObject({ deliveryMinor: 600, taxMinor: 200, totalMinor: 2800 });
    expect(computeTotals({ ...base, pricing: { ...noTax, taxRate: 1000, delivery, taxDelivery: true } })).toMatchObject({ taxMinor: 260, totalMinor: 2860 });
    expect(computeTotals({ ...base, isDelivery: false, pricing: { ...noTax, delivery } }).deliveryMinor).toBe(0);
  });

  it("adds a tip only when tips are on, untaxed", () => {
    expect(computeTotals({ lines: [line(1000)], pricing: { ...noTax, taxRate: 1300, tips: true }, distanceKm: null, isDelivery: false, tipMinor: 150 })).toMatchObject({ taxMinor: 130, tipMinor: 150, totalMinor: 1280 });
    expect(computeTotals({ lines: [line(1000)], pricing: noTax, distanceKm: null, isDelivery: false, tipMinor: 150 }).tipMinor).toBe(0);
  });
});

describe("tips and cash", () => {
  it("works out a tip from a percentage", () => {
    expect(tipForPercent(2499, 15)).toBe(375);
  });

  it("suggests the exact amount and the next round notes", () => {
    expect(cashSuggestions(1730, 2)).toEqual([1730, 1800, 2000, 5000, 10_000]);
    // Nobody hands over a 200 for something that costs 20.
    expect(cashSuggestions(2000, 2)).toEqual([2000, 5000, 10_000]);
    // A currency without cents: 4,350 shillings.
    expect(cashSuggestions(4350, 0)).toEqual([4350, 4360, 4400, 4500, 5000]);
  });
});
