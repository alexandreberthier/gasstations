import type { NextRequest } from "next/server";
import type { StationResponse } from "@/lib/api/types";
import { badRequest, json } from "@/lib/api/respond";
import { parseStationQuery } from "@/lib/api/params";
import { getStation } from "@/lib/providers";

/**
 * GET /api/stations/at:1476471?lat=48.19633&lng=16.36464[&fromLat=..&fromLng=..]
 * One station with all fuel prices. `lat`/`lng` are the station's coordinates
 * (E-Control has no lookup by id); `fromLat`/`fromLng` set `distanceKm`.
 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/stations/[id]">,
): Promise<Response> {
  const { id } = await ctx.params;
  const parsed = parseStationQuery(safeDecode(id), request.nextUrl.searchParams);
  if (!parsed.success) return badRequest<StationResponse>({ station: null, issues: [] }, parsed.error);

  const body: StationResponse = await getStation(parsed.data);
  return json(body, body.station !== null);
}

/** "at%3A123" → "at:123"; malformed escapes are left as-is (and fail validation). */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
