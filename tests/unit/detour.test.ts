import { describe, expect, it } from "vitest";
import { DETOUR_ASSUMPTIONS, detourEstimate, nearestPriced } from "@/lib/detour";
import { formatEuro } from "@/lib/format";
import { station } from "./helpers";

// Real case near Obertrum (2026-12-03, Super 95): DISKONT 2.9 km / 1.649 €,
// JET Oberndorf 7.5 km / 1.578 €.
const diskont = station({ name: "DISKONT", distanceKm: 2.9, prices: [{ fuel: "super", price: 1.649 }] });
const jet = station({ name: "JET Oberndorf", distanceKm: 7.5, prices: [{ fuel: "super", price: 1.578 }] });
const omvNoPrice = station({ name: "OMV", distanceKm: 2.8, prices: [{ fuel: "super", price: null }] });

describe("nearestPriced", () => {
  it("picks the nearest station with a published price, ignoring unpublished ones", () => {
    expect(nearestPriced([jet, omvNoPrice, diskont], "super")?.name).toBe("DISKONT");
  });

  it("needs distances", () => {
    expect(nearestPriced([{ ...diskont, distanceKm: undefined }], "super")).toBeUndefined();
  });
});

describe("detourEstimate", () => {
  it("reproduces the Obertrum example: ≈ 2,23 € saved going to Oberndorf", () => {
    const estimate = detourEstimate(jet, diskont, "super");
    expect(estimate?.verdict).toBe("worthwhile");
    expect(estimate?.grossSavings).toBeCloseTo(3.55, 2); // 7.1 ct × 50 l
    expect(estimate?.extraKm).toBeCloseTo((7.5 - 2.9) * 2 * 1.3, 6); // ≈ 12 km road, there and back
    expect(estimate?.detourCost).toBeCloseTo(1.32, 2); // ≈ 0.84 l × 1.578 €
    expect(formatEuro(estimate?.netSavings ?? 0)).toBe("2,23 €");
  });

  it("marks the reference station itself", () => {
    expect(detourEstimate(diskont, diskont, "super")?.verdict).toBe("reference");
  });

  it("says when the detour costs more than it saves", () => {
    const farAndBarelyCheaper = station({ distanceKm: 20, prices: [{ fuel: "super", price: 1.64 }] });
    const estimate = detourEstimate(farAndBarelyCheaper, diskont, "super");
    expect(estimate?.verdict).toBe("not-worthwhile");
    expect(estimate?.netSavings).toBeLessThan(0);
  });

  it("calls small net savings marginal", () => {
    // 1 ct cheaper (0.50 €) one km further (≈ 0.29 € fuel) → ≈ 0.21 €
    const slightlyCheaper = station({ distanceKm: 3.9, prices: [{ fuel: "super", price: 1.639 }] });
    expect(detourEstimate(slightlyCheaper, diskont, "super")?.verdict).toBe("marginal");
  });

  it("flags stations that are not cheaper than the nearest one", () => {
    const pricier = station({ distanceKm: 5, prices: [{ fuel: "super", price: 1.699 }] });
    expect(detourEstimate(pricier, diskont, "super")?.verdict).toBe("not-cheaper");
  });

  it("returns null without prices, distances or reference", () => {
    expect(detourEstimate(omvNoPrice, diskont, "super")).toBeNull();
    expect(detourEstimate(jet, undefined, "super")).toBeNull();
    expect(detourEstimate({ ...jet, distanceKm: undefined }, diskont, "super")).toBeNull();
  });

  it("documents its assumptions", () => {
    expect(DETOUR_ASSUMPTIONS).toMatchObject({ litres: 50, consumptionPer100Km: 7, roadFactor: 1.3 });
  });
});
