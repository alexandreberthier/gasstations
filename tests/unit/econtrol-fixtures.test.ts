import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Pins the API behaviour documented in AGENTS.md ("Verifiziertes API-Verhalten")
// against the recorded fixtures. If a re-recorded fixture breaks this, the
// documentation and the provider logic need to be revisited.

interface RawStation {
  position: number;
  open: boolean;
  distance?: number;
  prices: { fuelType: string; amount: number }[];
}

const dir = join(__dirname, "..", "fixtures", "econtrol");
const load = (file: string): RawStation[] =>
  JSON.parse(readFileSync(join(dir, file), "utf8")) as RawStation[];
const files = readdirSync(dir);
const byAddress = files.filter((f) => f.startsWith("by-address-"));
const byRegion = files.filter((f) => f.startsWith("by-region-"));

const amounts = (stations: RawStation[]) =>
  stations.flatMap((s) => s.prices.map((p) => p.amount));

describe("recorded E-Control fixtures", () => {
  it("has fixtures for both search endpoints", () => {
    expect(byAddress.length).toBeGreaterThan(0);
    expect(byRegion.length).toBeGreaterThan(0);
  });

  it.each(byAddress)("%s: by-address returns 10 stations with distance", (file) => {
    const stations = load(file);
    expect(stations).toHaveLength(10);
    for (const s of stations) expect(typeof s.distance).toBe("number");
  });

  it.each(byAddress.filter((f) => !f.endsWith("-GAS.json")))(
    "%s: only the cheapest ~5 carry a price, priced ones first and ascending",
    (file) => {
      const stations = load(file).sort((a, b) => a.position - b.position);
      const priced = stations.filter((s) => s.prices.length > 0);
      expect(priced.length).toBeGreaterThanOrEqual(5);
      expect(priced.length).toBeLessThan(10);
      // all priced stations come before all unpriced ones
      expect(stations.slice(0, priced.length)).toEqual(priced);
      const prices = amounts(priced);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    },
  );

  it.each(byRegion)("%s: by-region results all carry a price, no distance", (file) => {
    const stations = load(file);
    expect(stations.length).toBeGreaterThan(0);
    for (const s of stations) {
      expect(s.prices).toHaveLength(1);
      expect(s.distance).toBeUndefined();
    }
  });

  it("includeClosed=true can contain closed stations", () => {
    const withClosed = load("by-region-7-BL-DIE.json");
    const openOnly = load("by-region-7-BL-DIE-open-only.json");
    expect(withClosed.some((s) => !s.open)).toBe(true);
    expect(openOnly.every((s) => s.open)).toBe(true);
  });
});
