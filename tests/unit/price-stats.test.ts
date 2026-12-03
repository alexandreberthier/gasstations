import { describe, expect, it } from "vitest";
import { priceStats, TANK_LITRES } from "@/lib/price-stats";
import { partitionByPrice, withKnownPrices } from "@/lib/stations";
import { station } from "./helpers";

const priced = (price: number | null) => station({ prices: [{ fuel: "super", price }] });

describe("priceStats", () => {
  it("computes range, mean and savings over published, plausible prices", () => {
    const stats = priceStats([priced(1.549), priced(1.599), priced(1.699), priced(null), priced(14)], "super");
    expect(stats).toEqual({
      count: 3,
      min: 1.549,
      max: 1.699,
      mean: expect.closeTo(1.6157, 3),
      savingsPerTank: 7.5,
    });
    expect(TANK_LITRES).toBe(50);
  });

  it("needs at least two prices", () => {
    expect(priceStats([priced(1.5)], "super")).toBeNull();
    expect(priceStats([priced(null), priced(null)], "super")).toBeNull();
  });
});

describe("partitionByPrice", () => {
  it("separates stations without a usable price (missing or implausible)", () => {
    const a = priced(1.5);
    const b = priced(null);
    const c = priced(14);
    expect(partitionByPrice([a, b, c], "super")).toEqual({ priced: [a], unpriced: [b, c] });
  });
});

describe("withKnownPrices (detail view)", () => {
  const listStation = station({
    id: "at:4348",
    distanceKm: 1.6,
    prices: [{ fuel: "super", price: 1.693 }],
    fetchedAt: "2026-12-03T09:00:00.000Z",
  });

  it("keeps a price from the list that the detail query did not return (regression)", () => {
    const detail = {
      ...listStation,
      prices: [
        { fuel: "diesel" as const, price: null },
        { fuel: "super" as const, price: null },
      ],
      fetchedAt: "2026-12-03T09:05:00.000Z",
    };
    expect(withKnownPrices(detail, listStation).prices).toEqual([
      { fuel: "diesel", price: null },
      { fuel: "super", price: 1.693 },
    ]);
  });

  it("adds fuels from the detail query in a fixed order", () => {
    const detail = {
      ...listStation,
      prices: [
        { fuel: "cng" as const, price: 1.799 },
        { fuel: "diesel" as const, price: 1.98 },
      ],
    };
    expect(withKnownPrices(detail, listStation).prices.map((p) => p.fuel)).toEqual(["diesel", "super", "cng"]);
  });

  it("falls back to the list station while the detail is loading", () => {
    expect(withKnownPrices(undefined, listStation)).toEqual(listStation);
  });
});
