import { describe, expect, it } from "vitest";
import {
  bboxIntersects,
  boundingBox,
  destinationPoint,
  haversineKm,
  roundCoord,
  roundPoint,
} from "@/lib/geo";
import { VIENNA } from "./helpers";

const GRAZ = { lat: 47.0707, lng: 15.4395 };

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(VIENNA, VIENNA)).toBe(0);
  });

  it("matches the known Vienna–Graz straight-line distance (~145 km)", () => {
    expect(haversineKm(VIENNA, GRAZ)).toBeCloseTo(144.9, 0);
  });

  it("is symmetric", () => {
    expect(haversineKm(VIENNA, GRAZ)).toBeCloseTo(haversineKm(GRAZ, VIENNA), 10);
  });

  it("agrees with E-Control distances within 0.2 %", () => {
    // TMC Werkstatt, API distance 1.7211838804228863 km from the Vienna query point
    const d = haversineKm(VIENNA, { lat: 48.1963966, lng: 16.358812 });
    expect(Math.abs(d - 1.7211838804228863) / 1.7211838804228863).toBeLessThan(0.002);
  });
});

describe("destinationPoint", () => {
  it.each([0, 90, 180, 270, 45])("lands at the requested distance (bearing %i°)", (bearing) => {
    const target = destinationPoint(VIENNA, 10, bearing);
    expect(haversineKm(VIENNA, target)).toBeCloseTo(10, 6);
  });

  it("moves north for bearing 0 and east for bearing 90", () => {
    expect(destinationPoint(VIENNA, 5, 0).lat).toBeGreaterThan(VIENNA.lat);
    expect(destinationPoint(VIENNA, 5, 90).lng).toBeGreaterThan(VIENNA.lng);
  });
});

describe("rounding", () => {
  it("rounds to 3 decimals by default", () => {
    expect(roundCoord(48.20829)).toBe(48.208);
    expect(roundCoord(16.37381)).toBe(16.374);
    expect(roundPoint(VIENNA)).toEqual({ lat: 48.208, lng: 16.374 });
  });
});

describe("boundingBox", () => {
  it("contains points at the radius in every direction", () => {
    const box = boundingBox(VIENNA, 25);
    for (const bearing of [0, 90, 180, 270]) {
      const p = destinationPoint(VIENNA, 24.9, bearing);
      expect(p.lat).toBeGreaterThanOrEqual(box.minLat);
      expect(p.lat).toBeLessThanOrEqual(box.maxLat);
      expect(p.lng).toBeGreaterThanOrEqual(box.minLng);
      expect(p.lng).toBeLessThanOrEqual(box.maxLng);
    }
  });

  it("detects intersections", () => {
    const a = { minLat: 0, maxLat: 1, minLng: 0, maxLng: 1 };
    expect(bboxIntersects(a, { minLat: 0.5, maxLat: 2, minLng: 0.5, maxLng: 2 })).toBe(true);
    expect(bboxIntersects(a, { minLat: 1.1, maxLat: 2, minLng: 0, maxLng: 1 })).toBe(false);
  });
});
