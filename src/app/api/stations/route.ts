import type { NextRequest } from "next/server";
import type { StationsResponse } from "@/lib/api/types";
import { badRequest, json } from "@/lib/api/respond";
import { parseStationsQuery } from "@/lib/api/params";
import { searchRadius } from "@/lib/providers";
import { oldestFetchedAt } from "@/lib/stations";

/**
 * GET /api/stations?lat=48.2082&lng=16.3738&fuel=diesel&radius=5&openOnly=false
 * Stations within `radius` km (2–25, default 10), sorted by price.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const parsed = parseStationsQuery(request.nextUrl.searchParams);
  if (!parsed.success) {
    return badRequest<StationsResponse>({ stations: [], pricesAsOf: null, issues: [] }, parsed.error);
  }

  const { stations, issues } = await searchRadius(parsed.data);
  const body: StationsResponse = { stations, pricesAsOf: oldestFetchedAt(stations), issues };
  return json(body, stations.length > 0);
}
