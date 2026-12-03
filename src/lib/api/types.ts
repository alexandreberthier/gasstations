import type { GeocodeResult } from "@/lib/geocode";
import type { Issue, Region, Station } from "@/lib/providers/types";

/*
 * JSON response shapes of our route handlers (shared with the client).
 * Every response carries `issues` – empty when all went well.
 */

export interface StationsResponse {
  stations: Station[];
  /** Oldest fetch time among the returned stations ("Preise Stand"). */
  pricesAsOf: string | null;
  issues: Issue[];
}

export interface StationResponse {
  station: Station | null;
  issues: Issue[];
}

export interface RegionsResponse {
  regions: Region[];
  issues: Issue[];
}

export interface GeocodeResponse {
  results: GeocodeResult[];
  issues: Issue[];
}
