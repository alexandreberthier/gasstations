"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  fetchApi,
  geocodeUrl,
  regionUrl,
  stationDetailUrl,
  stationsUrl,
  type ApiRequestError,
} from "@/lib/api/client";
import type {
  GeocodeResponse,
  RegionsResponse,
  StationResponse,
  StationsResponse,
} from "@/lib/api/types";
import type { GeoPoint } from "@/lib/geo";
import type { Station } from "@/lib/providers/types";
import type { Filters } from "./useFilters";

const PRICE_STALE_MS = 5 * 60 * 1000;
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Stations for the current mode. Brand filter and sorting happen on the
 * client; fuel, radius, region and openOnly are server parameters.
 */
export function useStationSearch(filters: Filters, origin: GeoPoint | null) {
  const { mode, fuel, radiusKm, openOnly, regionId } = filters;
  const originKey = origin ? [round4(origin.lat), round4(origin.lng)] : null;

  const url =
    mode === "radius"
      ? origin && stationsUrl({ center: origin, fuel, radiusKm, openOnly })
      : regionId && regionUrl({ regionId, fuel, openOnly, origin: origin ?? undefined });

  return useQuery<StationsResponse, ApiRequestError>({
    queryKey:
      mode === "radius"
        ? ["stations", "radius", originKey, fuel, radiusKm, openOnly]
        : ["stations", "region", regionId, fuel, openOnly, originKey],
    queryFn: ({ signal }) => fetchApi<StationsResponse>(url as string, signal),
    enabled: Boolean(url),
    staleTime: PRICE_STALE_MS,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** One station with all fuel prices (for the detail view). */
export function useStationDetail(station: Station | null, origin: GeoPoint | null) {
  return useQuery<StationResponse, ApiRequestError>({
    queryKey: ["station", station?.id, origin ? [round4(origin.lat), round4(origin.lng)] : null],
    queryFn: ({ signal }) =>
      fetchApi<StationResponse>(
        stationDetailUrl(
          station?.id ?? "",
          { lat: station?.lat ?? 0, lng: station?.lng ?? 0 },
          origin ?? undefined,
        ),
        signal,
      ),
    enabled: station !== null,
    staleTime: PRICE_STALE_MS,
    retry: false,
  });
}

export function useRegions(enabled: boolean) {
  return useQuery<RegionsResponse, ApiRequestError>({
    queryKey: ["regions"],
    queryFn: ({ signal }) => fetchApi<RegionsResponse>("/api/regions", signal),
    enabled,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  });
}

export const MIN_GEOCODE_QUERY_LENGTH = 3;

/** Address/postal code suggestions; pass an already debounced query. */
export function useGeocode(query: string) {
  const q = query.trim();
  const enabled = q.length >= MIN_GEOCODE_QUERY_LENGTH;
  return useQuery<GeocodeResponse, ApiRequestError>({
    queryKey: ["geocode", q.toLowerCase()],
    queryFn: ({ signal }) => fetchApi<GeocodeResponse>(geocodeUrl(q), signal),
    enabled,
    staleTime: Infinity,
    retry: false,
  });
}
