import { describe, expect, it } from "vitest";
import { priceRange, priceTier } from "@/lib/price-tiers";
import {
  availableBrands,
  cheapestStation,
  comparablePrice,
  filterStations,
  isPlausiblePrice,
  mergeStationRecords,
  oldestFetchedAt,
  OTHER_BRAND,
  priceOf,
  sortStations,
} from "@/lib/stations";
import { station } from "./helpers";

const cheapFar = station({ name: "Cheap far", distanceKm: 8, prices: [{ fuel: "diesel", price: 1.499 }] });
const midNear = station({ name: "Mid near", distanceKm: 1, prices: [{ fuel: "diesel", price: 1.589 }] });
const midFar = station({ name: "Mid far", distanceKm: 3, prices: [{ fuel: "diesel", price: 1.589 }] });
const noPriceNearest = station({ name: "No price", distanceKm: 0.5, prices: [{ fuel: "diesel", price: null }] });
const ids = (list: { name: string }[]) => list.map((s) => s.name);

describe("priceOf", () => {
  it("returns the price for the fuel or null", () => {
    expect(priceOf(cheapFar, "diesel")).toBe(1.499);
    expect(priceOf(cheapFar, "super")).toBeNull();
    expect(priceOf(noPriceNearest, "diesel")).toBeNull();
  });
});

describe("sortStations", () => {
  const all = [noPriceNearest, midFar, cheapFar, midNear];

  it("sorts by price, missing prices last, ties by distance", () => {
    expect(ids(sortStations(all, "diesel", "price"))).toEqual([
      "Cheap far",
      "Mid near",
      "Mid far",
      "No price",
    ]);
  });

  it("sorts by distance, ties by price", () => {
    const tie = station({ name: "Tie", distanceKm: 1, prices: [{ fuel: "diesel", price: 1.5 }] });
    expect(ids(sortStations([...all, tie], "diesel", "distance"))).toEqual([
      "No price",
      "Tie",
      "Mid near",
      "Mid far",
      "Cheap far",
    ]);
  });

  it("puts stations without distance last when sorting by distance", () => {
    const region = station({ name: "Region", distanceKm: undefined });
    expect(ids(sortStations([region, midNear], "diesel", "distance"))).toEqual(["Mid near", "Region"]);
  });

  it("does not mutate the input", () => {
    const input = [midFar, cheapFar];
    sortStations(input, "diesel", "price");
    expect(ids(input)).toEqual(["Mid far", "Cheap far"]);
  });
});

describe("filterStations", () => {
  const omv = station({ name: "OMV", brand: "OMV" });
  const closed = station({ name: "Closed", brand: "BP", isOpen: false });
  const unknownState = station({ name: "Unknown", isOpen: null });

  it("openOnly hides only stations known to be closed", () => {
    const result = filterStations([omv, closed, unknownState], { openOnly: true, brands: [] });
    expect(ids(result)).toEqual(["OMV", "Unknown"]);
  });

  it("filters by brand, OTHER_BRAND matches stations without brand", () => {
    const all = [omv, closed, unknownState];
    expect(ids(filterStations(all, { openOnly: false, brands: ["BP"] }))).toEqual(["Closed"]);
    expect(ids(filterStations(all, { openOnly: false, brands: [OTHER_BRAND] }))).toEqual(["Unknown"]);
    expect(filterStations(all, { openOnly: false, brands: [] })).toHaveLength(3);
  });

  it("filters by max distance but keeps stations without distance", () => {
    const region = station({ name: "Region", distanceKm: undefined });
    const result = filterStations([midNear, cheapFar, region], {
      openOnly: false,
      brands: [],
      maxDistanceKm: 5,
    });
    expect(ids(result)).toEqual(["Mid near", "Region"]);
  });
});

describe("availableBrands", () => {
  it("lists distinct brands alphabetically with OTHER_BRAND last", () => {
    const list = [
      station({ brand: "Turmöl" }),
      station({ brand: "BP" }),
      station({}),
      station({ brand: "BP" }),
      station({ brand: "Avanti" }),
    ];
    expect(availableBrands(list)).toEqual(["Avanti", "BP", "Turmöl", OTHER_BRAND]);
  });
});

describe("cheapestStation", () => {
  it("returns the cheapest station with a reported price", () => {
    expect(cheapestStation([noPriceNearest, midNear, cheapFar], "diesel")?.name).toBe("Cheap far");
  });

  it("returns undefined when no station has a price", () => {
    expect(cheapestStation([noPriceNearest], "diesel")).toBeUndefined();
    expect(cheapestStation([], "diesel")).toBeUndefined();
  });
});

describe("mergeStationRecords", () => {
  it("merges records of the same station, preferring reported values", () => {
    const a = station({
      id: "at:1",
      isOpen: null,
      prices: [{ fuel: "diesel", price: null }],
      fetchedAt: "2026-12-03T08:04:00.000Z",
    });
    const b = {
      ...a,
      isOpen: true,
      prices: [
        { fuel: "diesel" as const, price: 1.6 },
        { fuel: "super" as const, price: 1.7 },
      ],
      fetchedAt: "2026-12-03T08:00:00.000Z",
    };
    const [merged, ...rest] = mergeStationRecords([a, b, station({ id: "at:2" })]);
    expect(rest).toHaveLength(1);
    expect(merged?.isOpen).toBe(true);
    expect(merged?.prices).toEqual([
      { fuel: "diesel", price: 1.6 },
      { fuel: "super", price: 1.7 },
    ]);
    expect(merged?.fetchedAt).toBe("2026-12-03T08:00:00.000Z");
  });
});

describe("implausible prices (shown, but never ranked)", () => {
  const typo = station({ name: "Typo high", distanceKm: 0.1, prices: [{ fuel: "diesel", price: 14 }] });
  const tooLow = station({ name: "Typo low", distanceKm: 0.2, prices: [{ fuel: "diesel", price: 0.199 }] });
  const normal = station({ name: "Normal", distanceKm: 3, prices: [{ fuel: "diesel", price: 1.939 }] });

  it("recognises plausible prices", () => {
    expect(isPlausiblePrice(1.939)).toBe(true);
    expect(isPlausiblePrice(14)).toBe(false);
    expect(isPlausiblePrice(0.199)).toBe(false);
  });

  it("keeps the reported price for display but not for ranking", () => {
    expect(priceOf(typo, "diesel")).toBe(14);
    expect(comparablePrice(typo, "diesel")).toBeNull();
  });

  it("sorts implausible prices last, like missing ones", () => {
    expect(ids(sortStations([typo, tooLow, normal], "diesel", "price"))).toEqual([
      "Normal",
      "Typo high",
      "Typo low",
    ]);
  });

  it("never calls an implausible price the cheapest", () => {
    expect(cheapestStation([tooLow, normal], "diesel")?.name).toBe("Normal");
    expect(cheapestStation([tooLow], "diesel")).toBeUndefined();
  });

  it("excludes implausible prices from the colour range and tiers", () => {
    expect(priceRange([typo, normal], "diesel")).toEqual({ min: 1.939, max: 1.939 });
    expect(priceTier(14, { min: 1.9, max: 2.1 })).toBeNull();
  });
});

describe("oldestFetchedAt", () => {
  it("returns the oldest timestamp or null", () => {
    expect(oldestFetchedAt([])).toBeNull();
    expect(
      oldestFetchedAt([
        station({ fetchedAt: "2026-12-03T08:05:00.000Z" }),
        station({ fetchedAt: "2026-12-03T08:01:00.000Z" }),
      ]),
    ).toBe("2026-12-03T08:01:00.000Z");
  });
});
