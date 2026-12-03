import type { GeoPoint } from "@/lib/geo";
import { issue } from "@/lib/providers/issues";
import type { FuelType, Issue } from "@/lib/providers/types";

/*
 * Browser-side access to our own route handlers (never to external APIs).
 */

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly issues: Issue[],
  ) {
    super(issues[0]?.message ?? `HTTP ${status}`);
    this.name = "ApiRequestError";
  }
}

const OFFLINE_ISSUE = issue(
  "upstream-unavailable",
  "Keine Verbindung zum Server. Bitte Internetverbindung prüfen und erneut versuchen.",
);

/** Fetches one of our JSON endpoints; throws ApiRequestError with user-facing issues. */
export async function fetchApi<T extends { issues: Issue[] }>(
  url: string,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiRequestError(0, [OFFLINE_ISSUE]);
  }

  let body: T | null = null;
  try {
    body = (await response.json()) as T;
  } catch {
    body = null;
  }
  if (!response.ok || body === null) {
    throw new ApiRequestError(response.status, body?.issues?.length ? body.issues : [issue("upstream-unavailable")]);
  }
  return body;
}

const fixed = (n: number) => n.toFixed(4);

export interface RadiusParams {
  center: GeoPoint;
  fuel: FuelType;
  radiusKm: number;
  openOnly: boolean;
}

export function stationsUrl({ center, fuel, radiusKm, openOnly }: RadiusParams): string {
  const params = new URLSearchParams({
    lat: fixed(center.lat),
    lng: fixed(center.lng),
    fuel,
    radius: String(radiusKm),
    openOnly: String(openOnly),
  });
  return `/api/stations?${params}`;
}

export interface RegionParams {
  regionId: string;
  fuel: FuelType;
  openOnly: boolean;
  origin?: GeoPoint;
}

export function regionUrl({ regionId, fuel, openOnly, origin }: RegionParams): string {
  const params = new URLSearchParams({ id: regionId, fuel, openOnly: String(openOnly) });
  if (origin) {
    params.set("lat", fixed(origin.lat));
    params.set("lng", fixed(origin.lng));
  }
  return `/api/region?${params}`;
}

export function stationDetailUrl(stationId: string, location: GeoPoint, origin?: GeoPoint): string {
  const params = new URLSearchParams({ lat: String(location.lat), lng: String(location.lng) });
  if (origin) {
    params.set("fromLat", fixed(origin.lat));
    params.set("fromLng", fixed(origin.lng));
  }
  return `/api/stations/${encodeURIComponent(stationId)}?${params}`;
}

export function geocodeUrl(query: string): string {
  return `/api/geocode?${new URLSearchParams({ q: query })}`;
}
