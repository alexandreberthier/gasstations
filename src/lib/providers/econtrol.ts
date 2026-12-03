import type { z } from "zod";
import { mapLimited } from "@/lib/async";
import { detectBrand } from "@/lib/brands";
import { cached, TTL } from "@/lib/cache";
import {
  bboxIntersects,
  boundingBox,
  destinationPoint,
  haversineKm,
  roundPoint,
  type BoundingBox,
  type GeoPoint,
} from "@/lib/geo";
import { fetchJson, UpstreamError } from "@/lib/http";
import { mergeStationRecords, sortStations } from "@/lib/stations";
import {
  econtrolRegionsSchema,
  econtrolRegionUnitsSchema,
  econtrolStationListSchema,
  type EcontrolFuelCode,
  type EcontrolRegionUnits,
  type EcontrolStation,
} from "./econtrol.schema";
import { issue } from "./issues";
import type {
  FuelPrice,
  FuelProvider,
  FuelType,
  Issue,
  RadiusQuery,
  Region,
  RegionQuery,
  RegionsResult,
  SearchResult,
  Station,
  StationQuery,
  StationResult,
} from "./types";

/*
 * Austria – E-Control Spritpreisrechner API. Verified behaviour (AGENTS.md):
 * - by-address returns the 10 nearest stations (no radius), only the ~5
 *   cheapest carry a price; `distance` is relative to the query point.
 * - by-region returns the ~10 (state) / 5 (district) cheapest stations, all priced.
 * - One request per fuel type, no API key.
 *
 * Radius search strategy: by-address at the center (+ a ring of 6 points from
 * 5 km on) for the nearby stations, plus by-region for the states and nearest
 * districts the circle touches, so the cheapest stations in the area are not
 * missed. Everything is merged and filtered to the radius.
 */

export const ECONTROL_BASE_URL = "https://api.e-control.at/sprit/1.0";

const FUEL_CODES: Record<FuelType, EcontrolFuelCode> = { diesel: "DIE", super: "SUP", cng: "GAS" };
const FUEL_BY_CODE: Record<string, FuelType | undefined> = { DIE: "diesel", SUP: "super", GAS: "cng" };
const ECONTROL_FUELS = ["diesel", "super", "cng"] as const satisfies readonly FuelType[];

const AUSTRIA_BBOX: BoundingBox = { minLat: 46.37, maxLat: 49.03, minLng: 9.53, maxLng: 17.17 };

/** From this radius on, additional points are queried (the API returns only the 10 nearest). */
export const SAMPLING_MIN_RADIUS_KM = 5;
const SAMPLING_RING_FACTOR = 0.6;
const SAMPLING_BEARINGS = [0, 60, 120, 180, 240, 300] as const;

/** Region supplement: districts with a municipality within radius + margin count as touched. */
const REGION_MARGIN_KM = 2;
export const MAX_SUPPLEMENT_DISTRICTS = 8;
/** Politeness: max. parallel requests to E-Control per search. */
const MAX_CONCURRENT_REQUESTS = 6;

const STATION_ID_PREFIX = "at:";
const REGION_ID_PREFIX = "at-";
const REGION_ID_PATTERN = /^at-(bl|pb)-(\d{1,4})$/;

type RegionType = "BL" | "PB";

class SchemaError extends Error {
  constructor(readonly error: z.ZodError) {
    super("Unexpected response shape");
  }
}

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------

/**
 * Query points for a radius search: the (rounded) center and, for larger
 * radii, a ring of six points at 60 % of the radius.
 */
export function samplePoints(center: GeoPoint, radiusKm: number): GeoPoint[] {
  const origin = roundPoint(center);
  if (radiusKm < SAMPLING_MIN_RADIUS_KM) return [origin];
  const ring = SAMPLING_BEARINGS.map((bearing) =>
    roundPoint(destinationPoint(origin, radiusKm * SAMPLING_RING_FACTOR, bearing)),
  );
  return [origin, ...ring];
}

/** "Wien  1.,Innere Stadt" → "Wien 1., Innere Stadt"; "Rust(Stadt)" → "Rust (Stadt)". */
export function normalizeRegionName(name: string): string {
  return name
    .replace(/,(?=\S)/g, ", ")
    .replace(/(\S)\(/g, "$1 (")
    .replace(/\s+/g, " ")
    .trim();
}

export interface MapContext {
  fetchedAt: string;
  /** Distance is computed from here (the API distance is relative to the query point). */
  origin?: GeoPoint;
}

export function mapEcontrolStation(raw: EcontrolStation, ctx: MapContext): Station {
  const name = raw.name.trim();
  const lat = raw.location.latitude;
  const lng = raw.location.longitude;

  const prices: FuelPrice[] = [];
  for (const entry of raw.prices) {
    const fuel = FUEL_BY_CODE[entry.fuelType];
    if (fuel && !prices.some((p) => p.fuel === fuel)) {
      prices.push({ fuel, price: entry.amount > 0 ? entry.amount : null });
    }
  }

  const openingHours = [...raw.openingHours]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(({ day, from, to }) => ({ day, from, to }));

  return {
    id: `${STATION_ID_PREFIX}${raw.id}`,
    name,
    brand: detectBrand(name),
    address: raw.location.address.trim(),
    postalCode: raw.location.postalCode.trim(),
    city: raw.location.city.trim(),
    lat,
    lng,
    distanceKm: ctx.origin ? haversineKm(ctx.origin, { lat, lng }) : undefined,
    isOpen: typeof raw.open === "boolean" ? raw.open : null,
    openingHours: openingHours.length > 0 ? openingHours : undefined,
    prices,
    country: "AT",
    source: "e-control",
    fetchedAt: ctx.fetchedAt,
  };
}

/** Adds a `price: null` entry for the queried fuel when the API listed the station without one. */
function withQueriedFuel(station: Station, fuel: FuelType): Station {
  if (station.prices.some((p) => p.fuel === fuel)) return station;
  return { ...station, prices: [...station.prices, { fuel, price: null }] };
}

export function mapRegions(raw: z.infer<typeof econtrolRegionsSchema>): Region[] {
  return raw
    .filter((state) => state.type === "BL")
    .map((state) => ({
      id: `${REGION_ID_PREFIX}bl-${state.code}`,
      name: normalizeRegionName(state.name),
      kind: "state" as const,
      children: state.subRegions
        .filter((d) => d.type === "PB")
        .map((district) => ({
          id: `${REGION_ID_PREFIX}pb-${district.code}`,
          name: normalizeRegionName(district.name),
          kind: "district" as const,
          children: [],
        })),
    }));
}

/** A municipality from /regions/units. */
export interface Place {
  postalCode: string;
  name: string;
  district: string;
  districtCode: number;
  state: string;
  stateCode: number;
  lat: number;
  lng: number;
}

export function flattenUnits(units: EcontrolRegionUnits): Place[] {
  return units.flatMap((state) =>
    state.b.flatMap((district) =>
      district.g.map((place) => ({
        postalCode: place.p,
        name: place.n.trim(),
        district: normalizeRegionName(district.n),
        districtCode: district.c,
        state: normalizeRegionName(state.n),
        stateCode: state.c,
        lat: place.b,
        lng: place.l,
      })),
    ),
  );
}

export interface TouchedRegions {
  stateCodes: number[];
  /** Nearest first, capped at MAX_SUPPLEMENT_DISTRICTS. */
  districtCodes: number[];
}

/**
 * States and districts the search circle touches, approximated by their
 * municipalities' coordinates (within radius + 2 km margin).
 */
export function touchedRegions(places: readonly Place[], center: GeoPoint, radiusKm: number): TouchedRegions {
  const states = new Set<number>();
  const districtDistance = new Map<number, number>();
  for (const place of places) {
    const distance = haversineKm(center, place);
    if (distance > radiusKm + REGION_MARGIN_KM) continue;
    states.add(place.stateCode);
    const known = districtDistance.get(place.districtCode);
    if (known === undefined || distance < known) districtDistance.set(place.districtCode, distance);
  }
  return {
    stateCodes: [...states].sort((a, b) => a - b),
    districtCodes: [...districtDistance]
      .sort(([, a], [, b]) => a - b)
      .slice(0, MAX_SUPPLEMENT_DISTRICTS)
      .map(([code]) => code),
  };
}

// ---------------------------------------------------------------------------
// Upstream access
// ---------------------------------------------------------------------------

function toIssue(error: unknown, what: string): Issue {
  if (error instanceof SchemaError) {
    const summary = error.error.issues
      .slice(0, 5)
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    console.warn(`[e-control] ${what}: unexpected response shape – ${summary}`);
    return issue("upstream-invalid");
  }
  if (error instanceof UpstreamError) {
    console.warn(`[e-control] ${what}: ${error.message}`);
    return issue("upstream-unavailable");
  }
  console.error(`[e-control] ${what}: unexpected error`, error);
  return issue("upstream-unavailable");
}

async function loadValidated<T>(
  path: string,
  params: Record<string, string>,
  schema: z.ZodType<T>,
): Promise<T> {
  const query = new URLSearchParams(params).toString();
  const raw = await fetchJson(`${ECONTROL_BASE_URL}${path}${query ? `?${query}` : ""}`);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new SchemaError(parsed.error);
  return parsed.data;
}

interface StationList {
  stations: EcontrolStation[];
  fetchedAt: string;
}

type ListOutcome = { ok: true; list: StationList } | { ok: false; issue: Issue };

async function loadStationList(
  path: string,
  params: Record<string, string>,
): Promise<ListOutcome> {
  const cacheKey = `e-control:${path}:${new URLSearchParams(params).toString()}`;
  try {
    const list = await cached(cacheKey, TTL.prices, async () => ({
      stations: await loadValidated(path, params, econtrolStationListSchema),
      fetchedAt: new Date().toISOString(),
    }));
    return { ok: true, list };
  } catch (error) {
    return { ok: false, issue: toIssue(error, path) };
  }
}

function loadByAddress(point: GeoPoint, fuel: FuelType, includeClosed: boolean) {
  const p = roundPoint(point);
  return loadStationList("/search/gas-stations/by-address", {
    latitude: String(p.lat),
    longitude: String(p.lng),
    fuelType: FUEL_CODES[fuel],
    includeClosed: String(includeClosed),
  });
}

function loadByRegion(type: RegionType, code: string, fuel: FuelType, includeClosed: boolean) {
  return loadStationList("/search/gas-stations/by-region", {
    code,
    type,
    fuelType: FUEL_CODES[fuel],
    includeClosed: String(includeClosed),
  });
}

async function loadPlaces(): Promise<{ places: Place[]; issues: Issue[] }> {
  try {
    const places = await cached("e-control:/regions/units", TTL.masterData, async () =>
      flattenUnits(await loadValidated("/regions/units", {}, econtrolRegionUnitsSchema)),
    );
    return { places, issues: [] };
  } catch (error) {
    return { places: [], issues: [toIssue(error, "/regions/units")] };
  }
}

function mapLists(
  outcomes: readonly ListOutcome[],
  fuel: FuelType,
  origin: GeoPoint | undefined,
): { stations: Station[]; failures: Issue[] } {
  const stations: Station[] = [];
  const failures: Issue[] = [];
  for (const outcome of outcomes) {
    if (!outcome.ok) {
      failures.push(outcome.issue);
      continue;
    }
    const { list } = outcome;
    for (const raw of list.stations) {
      stations.push(withQueriedFuel(mapEcontrolStation(raw, { fetchedAt: list.fetchedAt, origin }), fuel));
    }
  }
  return { stations, failures };
}

function resultFrom(
  outcomeCount: number,
  stations: Station[],
  failures: Issue[],
  fuel: FuelType,
): SearchResult {
  if (failures.length === outcomeCount) return { stations: [], issues: failures.slice(0, 1) };
  return {
    stations: sortStations(stations, fuel, "price"),
    issues: failures.length > 0 ? [issue("partial-results")] : [],
  };
}

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

async function searchRadius(query: RadiusQuery): Promise<SearchResult> {
  const includeClosed = !query.openOnly;
  const { places } = await loadPlaces(); // on failure: no region supplement, sampling still works
  const regions = touchedRegions(places, query.center, query.radiusKm);

  const requests: (() => Promise<ListOutcome>)[] = [
    ...samplePoints(query.center, query.radiusKm).map(
      (point) => () => loadByAddress(point, query.fuel, includeClosed),
    ),
    ...regions.stateCodes.map(
      (code) => () => loadByRegion("BL", String(code), query.fuel, includeClosed),
    ),
    ...regions.districtCodes.map(
      (code) => () => loadByRegion("PB", String(code), query.fuel, includeClosed),
    ),
  ];
  const outcomes = await mapLimited(requests, MAX_CONCURRENT_REQUESTS, (load) => load());

  const { stations, failures } = mapLists(outcomes, query.fuel, query.center);
  const inRadius = mergeStationRecords(stations).filter(
    (s) =>
      s.distanceKm !== undefined &&
      s.distanceKm <= query.radiusKm &&
      (!query.openOnly || s.isOpen !== false),
  );
  return resultFrom(outcomes.length, inRadius, failures, query.fuel);
}

async function searchRegion(query: RegionQuery): Promise<SearchResult> {
  const match = REGION_ID_PATTERN.exec(query.regionId);
  if (!match) return { stations: [], issues: [issue("bad-request", "Unbekannte Region.")] };
  const [, type = "", code = ""] = match;

  const outcome = await loadByRegion(
    type.toUpperCase() as RegionType,
    code,
    query.fuel,
    !query.openOnly,
  );
  const { stations, failures } = mapLists([outcome], query.fuel, query.origin);
  const visible = stations.filter((s) => !query.openOnly || s.isOpen !== false);
  return resultFrom(1, visible, failures, query.fuel);
}

async function listRegions(): Promise<RegionsResult> {
  try {
    const regions = await cached("e-control:/regions", TTL.masterData, async () =>
      mapRegions(await loadValidated("/regions", {}, econtrolRegionsSchema)),
    );
    return { regions, issues: [] };
  } catch (error) {
    return { regions: [], issues: [toIssue(error, "/regions")] };
  }
}

/**
 * There is no lookup-by-id endpoint: per fuel, query by-address at the
 * station's own coordinates (it is then among the 10 nearest) plus the
 * station's district (its 5 cheapest, all priced), and merge. A price can
 * still be missing – E-Control only publishes the cheaper stations' prices.
 */
async function getStation(query: StationQuery): Promise<StationResult> {
  const numericId = Number(query.stationId.slice(STATION_ID_PREFIX.length));
  const { places } = await loadPlaces();
  const [districtCode] = touchedRegions(places, query.location, 1).districtCodes;

  const requests = ECONTROL_FUELS.flatMap((fuel) => [
    { fuel, load: () => loadByAddress(query.location, fuel, true) },
    ...(districtCode === undefined
      ? []
      : [{ fuel, load: () => loadByRegion("PB", String(districtCode), fuel, true) }]),
  ]);
  const outcomes = await mapLimited(requests, MAX_CONCURRENT_REQUESTS, async ({ fuel, load }) => ({
    fuel,
    outcome: await load(),
  }));

  const records: Station[] = [];
  const failures: Issue[] = [];
  for (const { fuel, outcome } of outcomes) {
    if (!outcome.ok) {
      failures.push(outcome.issue);
      continue;
    }
    const raw = outcome.list.stations.find((s) => s.id === numericId);
    if (raw) {
      const mapped = mapEcontrolStation(raw, { fetchedAt: outcome.list.fetchedAt, origin: query.origin });
      records.push(withQueriedFuel(mapped, fuel));
    }
  }

  const [station] = mergeStationRecords(records);
  if (failures.length === outcomes.length) return { station: null, issues: failures.slice(0, 1) };
  if (!station) return { station: null, issues: [issue("not-found", "Tankstelle nicht gefunden.")] };
  const order = (fuel: FuelType) => ECONTROL_FUELS.indexOf(fuel);
  return {
    station: { ...station, prices: [...station.prices].sort((a, b) => order(a.fuel) - order(b.fuel)) },
    issues: failures.length > 0 ? [issue("partial-results", "Nicht alle Preise konnten abgefragt werden.")] : [],
  };
}

export const econtrolProvider: FuelProvider = {
  source: "e-control",
  country: "AT",
  stationIdPrefix: STATION_ID_PREFIX,
  regionIdPrefix: REGION_ID_PREFIX,
  fuels: ECONTROL_FUELS,
  covers: (center, radiusKm) => bboxIntersects(boundingBox(center, radiusKm), AUSTRIA_BBOX),
  searchRadius,
  searchRegion,
  listRegions,
  getStation,
};

// ---------------------------------------------------------------------------
// Postal codes (used by the geocode route)
// ---------------------------------------------------------------------------

export async function lookupPostalCode(postalCode: string): Promise<{ places: Place[]; issues: Issue[] }> {
  const { places, issues } = await loadPlaces();
  return { places: places.filter((p) => p.postalCode === postalCode), issues };
}
