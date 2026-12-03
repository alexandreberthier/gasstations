import { z } from "zod";
import type { GeoPoint } from "@/lib/geo";
import { FUEL_TYPES } from "@/lib/providers/types";
import { RADIUS_KM } from "@/lib/search-limits";

/*
 * Query parameter parsing for the route handlers. All parsers take the raw
 * URLSearchParams and return a Zod SafeParseResult.
 */

export { RADIUS_KM };

const numberParam = (min: number, max: number) =>
  z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(max));

const latParam = numberParam(-90, 90);
const lngParam = numberParam(-180, 180);
const fuelParam = z.enum(FUEL_TYPES);
const boolParam = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1");

const toObject = (params: URLSearchParams) => Object.fromEntries(params.entries());

const optionalOrigin = (lat?: number, lng?: number): GeoPoint | undefined =>
  lat !== undefined && lng !== undefined ? { lat, lng } : undefined;

const stationsQuerySchema = z
  .object({
    lat: latParam,
    lng: lngParam,
    fuel: fuelParam,
    radius: numberParam(RADIUS_KM.min, RADIUS_KM.max).optional(),
    openOnly: boolParam,
  })
  .transform(({ lat, lng, fuel, radius, openOnly }) => ({
    center: { lat, lng },
    fuel,
    radiusKm: radius ?? RADIUS_KM.default,
    openOnly,
  }));

export const parseStationsQuery = (params: URLSearchParams) =>
  stationsQuerySchema.safeParse(toObject(params));

const regionQuerySchema = z
  .object({
    id: z.string().regex(/^[a-z]{2}-[a-z]{2}-\d{1,4}$/),
    fuel: fuelParam,
    openOnly: boolParam,
    lat: latParam.optional(),
    lng: lngParam.optional(),
  })
  .transform(({ id, fuel, openOnly, lat, lng }) => ({
    regionId: id,
    fuel,
    openOnly,
    origin: optionalOrigin(lat, lng),
  }));

export const parseRegionQuery = (params: URLSearchParams) =>
  regionQuerySchema.safeParse(toObject(params));

/** Station detail: `lat`/`lng` = station location, `fromLat`/`fromLng` = optional origin. */
const stationQuerySchema = z
  .object({
    id: z.string().regex(/^[a-z]{2}:\d{1,12}$/),
    lat: latParam,
    lng: lngParam,
    fromLat: latParam.optional(),
    fromLng: lngParam.optional(),
  })
  .transform(({ id, lat, lng, fromLat, fromLng }) => ({
    stationId: id,
    location: { lat, lng },
    origin: optionalOrigin(fromLat, fromLng),
  }));

export const parseStationQuery = (id: string, params: URLSearchParams) =>
  stationQuerySchema.safeParse({ ...toObject(params), id });

const geocodeQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
});

export const parseGeocodeQuery = (params: URLSearchParams) =>
  geocodeQuerySchema.safeParse(toObject(params));

/** "Ungültige Parameter: lat, fuel" – names only, never echoes values. */
export function describeInvalidParams(error: z.ZodError): string {
  const fields = [...new Set(error.issues.map((i) => String(i.path[0] ?? "?")))];
  return `Ungültige Parameter: ${fields.join(", ")}`;
}
