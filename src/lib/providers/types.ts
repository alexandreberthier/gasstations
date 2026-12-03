import type { GeoPoint } from "@/lib/geo";

export type { GeoPoint } from "@/lib/geo";

/*
 * Shared domain model (see AGENTS.md "Domain-Modell"). Every provider maps its
 * raw data onto these types; UI code only ever sees these types.
 */

export const FUEL_TYPES = ["diesel", "super", "cng"] as const;
/** Germany (phase 2) adds "e5" | "e10". */
export type FuelType = (typeof FUEL_TYPES)[number];

export type CountryCode = "AT" | "DE";
export type ProviderSource = "e-control" | "tankerkoenig";

/**
 * Opening hours for one day.
 * - `day`: "MO" | "DI" | "MI" | "DO" | "FR" | "SA" | "SO" | "FE" (FE = Feiertag)
 * - `from`/`to`: "HH:MM"; "00:00"–"24:00" = open 24 h; `from === to` = closed that day.
 */
export interface OpeningHours {
  day: string;
  from: string;
  to: string;
}

export interface FuelPrice {
  fuel: FuelType;
  /** null = no price reported by the source ("kein Preis gemeldet"). */
  price: number | null;
}

export interface Station {
  /** Provider prefix, e.g. "at:1476471". */
  id: string;
  name: string;
  brand?: string;
  address: string;
  postalCode: string;
  city: string;
  lat: number;
  lng: number;
  /** Straight-line distance from the search origin in km. */
  distanceKm?: number;
  /** null = unknown. */
  isOpen: boolean | null;
  openingHours?: OpeningHours[];
  /** Only fuels the source lists for this station; price null = not reported. */
  prices: FuelPrice[];
  country: CountryCode;
  source: ProviderSource;
  /** ISO timestamp of when the source was queried. */
  fetchedAt: string;
}

export type RegionKind = "state" | "district";

export interface Region {
  /** Provider-prefixed, e.g. "at-bl-9" (Wien) or "at-pb-901". */
  id: string;
  name: string;
  kind: RegionKind;
  children: Region[];
}

export type IssueCode =
  | "bad-request"
  | "not-found"
  | "not-configured"
  | "rate-limited"
  | "outside-coverage"
  | "partial-results"
  | "upstream-unavailable"
  | "upstream-invalid";

/** Problem description safe to show to users (German message). */
export interface Issue {
  code: IssueCode;
  message: string;
}

export interface RadiusQuery {
  center: GeoPoint;
  radiusKm: number;
  fuel: FuelType;
  openOnly: boolean;
}

export interface RegionQuery {
  regionId: string;
  fuel: FuelType;
  openOnly: boolean;
  /** Optional origin to compute `distanceKm`. */
  origin?: GeoPoint;
}

export interface StationQuery {
  stationId: string;
  /** Station coordinates – needed by sources without a lookup-by-id endpoint. */
  location: GeoPoint;
  origin?: GeoPoint;
}

export interface SearchResult {
  stations: Station[];
  issues: Issue[];
}

export interface StationResult {
  station: Station | null;
  issues: Issue[];
}

export interface RegionsResult {
  regions: Region[];
  issues: Issue[];
}

/**
 * A data source for one country. Implementations never throw for upstream
 * problems; they report them as `issues` and return what they have.
 */
export interface FuelProvider {
  source: ProviderSource;
  country: CountryCode;
  /** Prefix of station ids ("at:") and region ids ("at-"). */
  stationIdPrefix: string;
  regionIdPrefix: string;
  fuels: readonly FuelType[];
  covers(center: GeoPoint, radiusKm: number): boolean;
  searchRadius(query: RadiusQuery): Promise<SearchResult>;
  searchRegion(query: RegionQuery): Promise<SearchResult>;
  listRegions(): Promise<RegionsResult>;
  getStation(query: StationQuery): Promise<StationResult>;
}
