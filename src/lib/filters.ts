import type { GeoPoint } from "@/lib/geo";
import type { FuelType } from "@/lib/providers/types";
import { RADIUS_KM } from "@/lib/search-limits";
import type { SortKey } from "@/lib/stations";

export type SearchMode = "radius" | "region";

export interface Filters {
  mode: SearchMode;
  fuel: FuelType;
  radiusKm: number;
  openOnly: boolean;
  /** Empty = all brands. */
  brands: string[];
  sortBy: SortKey;
  /** Region mode: "at-bl-9" (state) or "at-pb-901" (district); null = not chosen yet. */
  regionId: string | null;
}

export const RADIUS_OPTIONS = [2, 5, 10, 15, 25] as const;

/**
 * Fuels offered in the UI. CNG is still supported by the API but hidden on
 * user request (2026-12-03): hardly any CNG stations, results were mostly empty.
 */
export const UI_FUELS = ["super", "diesel"] as const satisfies readonly FuelType[];

export const DEFAULT_FILTERS: Filters = {
  mode: "radius",
  fuel: "super",
  radiusKm: RADIUS_KM.default,
  openOnly: false,
  brands: [],
  sortBy: "price",
  regionId: null,
};

/** A searched place carried in a shared link (never the user's GPS position). */
export interface SharedLocation {
  point: GeoPoint;
  label: string;
}

/*
 * URL format (only non-default values, short German keys for shareable links):
 *   ?sorte=diesel&umkreis=5&offen=1&marken=BP,Shell&sort=entfernung
 *   &region=at-bl-9            (region mode)
 *   &ort=8010%20Graz&lat=47.07&lng=15.44   (a searched place)
 */
const KEYS = {
  fuel: "sorte",
  radius: "umkreis",
  open: "offen",
  brands: "marken",
  sort: "sort",
  region: "region",
  place: "ort",
  lat: "lat",
  lng: "lng",
} as const;

const REGION_ID = /^at-(bl|pb)-\d{1,4}$/;
const MAX_BRANDS = 20;
const MAX_TEXT = 80;

function cleanBrands(values: readonly unknown[]): string[] {
  const brands = values
    .filter((b): b is string => typeof b === "string")
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && b.length <= MAX_TEXT);
  return [...new Set(brands)].slice(0, MAX_BRANDS);
}

function parseFuel(value: unknown): FuelType | undefined {
  return (UI_FUELS as readonly unknown[]).includes(value) ? (value as FuelType) : undefined;
}

function parseRadius(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : Number(value);
  return (RADIUS_OPTIONS as readonly number[]).includes(n) ? n : undefined;
}

/** True when the URL carries any filter or place – then it wins over stored filters. */
export function hasUrlState(params: URLSearchParams): boolean {
  return Object.values(KEYS).some((key) => params.has(key));
}

/** Filters from the URL on top of the defaults; unknown or invalid values are ignored. */
export function filtersFromParams(params: URLSearchParams): Filters {
  const region = params.get(KEYS.region);
  const sort = params.get(KEYS.sort);
  return {
    ...DEFAULT_FILTERS,
    fuel: parseFuel(params.get(KEYS.fuel)) ?? DEFAULT_FILTERS.fuel,
    radiusKm: parseRadius(params.get(KEYS.radius)) ?? DEFAULT_FILTERS.radiusKm,
    openOnly: params.get(KEYS.open) === "1",
    brands: cleanBrands((params.get(KEYS.brands) ?? "").split(",")),
    sortBy: sort === "entfernung" ? "distance" : "price",
    mode: region && REGION_ID.test(region) ? "region" : "radius",
    regionId: region && REGION_ID.test(region) ? region : null,
  };
}

/** A searched place from the URL, if complete and valid. */
export function locationFromParams(params: URLSearchParams): SharedLocation | null {
  const lat = Number(params.get(KEYS.lat));
  const lng = Number(params.get(KEYS.lng));
  const label = (params.get(KEYS.place) ?? "").trim().slice(0, MAX_TEXT);
  if (!params.has(KEYS.lat) || !params.has(KEYS.lng) || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { point: { lat, lng }, label: label || "Geteilter Ort" };
}

/** Query string for the current state (no leading "?"; empty for all defaults). */
export function toSearchParams(filters: Filters, location: SharedLocation | null): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.fuel !== DEFAULT_FILTERS.fuel) params.set(KEYS.fuel, filters.fuel);
  if (filters.mode === "region" && filters.regionId) params.set(KEYS.region, filters.regionId);
  if (filters.mode === "radius" && filters.radiusKm !== DEFAULT_FILTERS.radiusKm) {
    params.set(KEYS.radius, String(filters.radiusKm));
  }
  if (filters.openOnly) params.set(KEYS.open, "1");
  if (filters.brands.length > 0) params.set(KEYS.brands, filters.brands.join(","));
  if (filters.sortBy === "distance") params.set(KEYS.sort, "entfernung");
  if (location && filters.mode === "radius") {
    params.set(KEYS.place, location.label);
    params.set(KEYS.lat, location.point.lat.toFixed(4));
    params.set(KEYS.lng, location.point.lng.toFixed(4));
  }
  return params;
}

/** localStorage key for the last used filters (device only). */
export const STORED_FILTERS_KEY = "spritpreis:filters";

export function serializeFilters(filters: Filters): string {
  return JSON.stringify({ v: 1, ...filters });
}

/** Stored filters on top of the defaults; anything malformed falls back to defaults. */
export function parseStoredFilters(raw: string | null): Filters | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const v = value as Record<string, unknown>;
    const regionId = typeof v.regionId === "string" && REGION_ID.test(v.regionId) ? v.regionId : null;
    return {
      mode: v.mode === "region" ? "region" : "radius",
      fuel: parseFuel(v.fuel) ?? DEFAULT_FILTERS.fuel,
      radiusKm: parseRadius(v.radiusKm) ?? DEFAULT_FILTERS.radiusKm,
      openOnly: v.openOnly === true,
      brands: Array.isArray(v.brands) ? cleanBrands(v.brands) : [],
      sortBy: v.sortBy === "distance" ? "distance" : "price",
      regionId,
    };
  } catch {
    return null;
  }
}
