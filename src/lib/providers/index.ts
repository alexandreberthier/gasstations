import { sortStations } from "@/lib/stations";
import { econtrolProvider } from "./econtrol";
import { issue, uniqueIssues } from "./issues";
import type {
  FuelProvider,
  RadiusQuery,
  RegionQuery,
  RegionsResult,
  SearchResult,
  StationQuery,
  StationResult,
} from "./types";

/**
 * Provider selection. A new country = a new FuelProvider in this list
 * (e.g. Tankerkönig for DE in phase 2); routes only talk to this module.
 */
const PROVIDERS: readonly FuelProvider[] = [econtrolProvider];

export async function searchRadius(query: RadiusQuery): Promise<SearchResult> {
  const active = PROVIDERS.filter(
    (p) => p.fuels.includes(query.fuel) && p.covers(query.center, query.radiusKm),
  );
  if (active.length === 0) return { stations: [], issues: [issue("outside-coverage")] };

  const results = await Promise.all(active.map((p) => p.searchRadius(query)));
  return {
    stations: sortStations(
      results.flatMap((r) => r.stations),
      query.fuel,
      "price",
    ),
    issues: uniqueIssues(results.flatMap((r) => r.issues)),
  };
}

export async function searchRegion(query: RegionQuery): Promise<SearchResult> {
  const provider = PROVIDERS.find((p) => query.regionId.startsWith(p.regionIdPrefix));
  if (!provider) return { stations: [], issues: [issue("bad-request", "Unbekannte Region.")] };
  return provider.searchRegion(query);
}

export async function listRegions(): Promise<RegionsResult> {
  const results = await Promise.all(PROVIDERS.map((p) => p.listRegions()));
  return {
    regions: results.flatMap((r) => r.regions),
    issues: uniqueIssues(results.flatMap((r) => r.issues)),
  };
}

export async function getStation(query: StationQuery): Promise<StationResult> {
  const provider = PROVIDERS.find((p) => query.stationId.startsWith(p.stationIdPrefix));
  if (!provider) {
    return { station: null, issues: [issue("not-found", "Tankstelle nicht gefunden.")] };
  }
  return provider.getStation(query);
}
