import { describe, expect, it } from "vitest";
import {
  DEFAULT_FILTERS,
  filtersFromParams,
  hasUrlState,
  locationFromParams,
  parseStoredFilters,
  serializeFilters,
  toSearchParams,
  type Filters,
} from "@/lib/filters";

const params = (query: string) => new URLSearchParams(query);
const graz = { point: { lat: 47.0707, lng: 15.4395 }, label: "8010 Graz" };

describe("URL ↔ filters", () => {
  it("writes nothing for the defaults", () => {
    expect(toSearchParams(DEFAULT_FILTERS, null).toString()).toBe("");
  });

  it("writes only non-default values with readable German keys", () => {
    const filters: Filters = {
      ...DEFAULT_FILTERS,
      fuel: "diesel",
      radiusKm: 5,
      openOnly: true,
      brands: ["BP", "Shell"],
      sortBy: "distance",
    };
    expect(toSearchParams(filters, null).toString()).toBe(
      "sorte=diesel&umkreis=5&offen=1&marken=BP%2CShell&sort=entfernung",
    );
  });

  it("round-trips filters and a searched place", () => {
    const filters: Filters = { ...DEFAULT_FILTERS, fuel: "diesel", brands: ["Turmöl"] };
    const query = toSearchParams(filters, graz);
    expect(filtersFromParams(query)).toEqual(filters);
    expect(locationFromParams(query)).toEqual(graz);
  });

  it("handles region links (no radius, no place)", () => {
    const filters: Filters = { ...DEFAULT_FILTERS, mode: "region", regionId: "at-pb-601", radiusKm: 5 };
    const query = toSearchParams(filters, graz);
    expect(query.toString()).toBe("region=at-pb-601");
    expect(filtersFromParams(query)).toMatchObject({ mode: "region", regionId: "at-pb-601", radiusKm: 10 });
  });

  it("ignores invalid or hostile values", () => {
    const f = filtersFromParams(params("sorte=cng&umkreis=7&offen=yes&region=../etc&sort=x&marken=,,BP,BP"));
    expect(f).toEqual({ ...DEFAULT_FILTERS, brands: ["BP"] });
    expect(locationFromParams(params("lat=abc&lng=16"))).toBeNull();
    expect(locationFromParams(params("lat=95&lng=16"))).toBeNull();
    expect(locationFromParams(params("ort=Wien"))).toBeNull();
  });

  it("limits brand lists", () => {
    const many = Array.from({ length: 30 }, (_, i) => `M${i}`).join(",");
    expect(filtersFromParams(params(`marken=${many}`)).brands).toHaveLength(20);
  });

  it("labels places without a name", () => {
    expect(locationFromParams(params("lat=47.07&lng=15.44"))?.label).toBe("Geteilter Ort");
  });

  it("detects whether a URL carries state", () => {
    expect(hasUrlState(params(""))).toBe(false);
    expect(hasUrlState(params("utm_source=x"))).toBe(false);
    expect(hasUrlState(params("sorte=diesel"))).toBe(true);
    expect(hasUrlState(params("lat=1&lng=2"))).toBe(true);
  });
});

describe("localStorage ↔ filters", () => {
  it("round-trips", () => {
    const filters: Filters = { ...DEFAULT_FILTERS, fuel: "diesel", openOnly: true, brands: ["OMV"] };
    expect(parseStoredFilters(serializeFilters(filters))).toEqual(filters);
  });

  it("falls back on malformed data", () => {
    expect(parseStoredFilters(null)).toBeNull();
    expect(parseStoredFilters("{broken")).toBeNull();
    expect(parseStoredFilters(JSON.stringify({ fuel: "cng", radiusKm: 99, brands: "BP" }))).toEqual(DEFAULT_FILTERS);
  });
});
