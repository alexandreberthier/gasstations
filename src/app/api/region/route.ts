import type { NextRequest } from "next/server";
import type { StationsResponse } from "@/lib/api/types";
import { badRequest, json } from "@/lib/api/respond";
import { parseRegionQuery } from "@/lib/api/params";
import { searchRegion } from "@/lib/providers";
import { oldestFetchedAt } from "@/lib/stations";

/**
 * GET /api/region?id=at-bl-9&fuel=diesel&openOnly=false[&lat=..&lng=..]
 * Cheapest stations in a state (at-bl-*) or district (at-pb-*); ids from /api/regions.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const parsed = parseRegionQuery(request.nextUrl.searchParams);
  if (!parsed.success) {
    return badRequest<StationsResponse>({ stations: [], pricesAsOf: null, issues: [] }, parsed.error);
  }

  const { stations, issues } = await searchRegion(parsed.data);
  const body: StationsResponse = { stations, pricesAsOf: oldestFetchedAt(stations), issues };
  return json(body, stations.length > 0);
}
