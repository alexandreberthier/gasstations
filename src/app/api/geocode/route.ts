import type { NextRequest } from "next/server";
import type { GeocodeResponse } from "@/lib/api/types";
import { badRequest, json } from "@/lib/api/respond";
import { parseGeocodeQuery } from "@/lib/api/params";
import { geocode } from "@/lib/geocode";

/**
 * GET /api/geocode?q=1010 | q=Stephansplatz Wien
 * 4-digit Austrian postal codes are resolved via E-Control, everything else via
 * Nominatim (rate-limited to 1 request/s, cached for 24 h).
 */
export async function GET(request: NextRequest): Promise<Response> {
  const parsed = parseGeocodeQuery(request.nextUrl.searchParams);
  if (!parsed.success) return badRequest<GeocodeResponse>({ results: [], issues: [] }, parsed.error);

  const body: GeocodeResponse = await geocode(parsed.data.q);
  return json(body, body.results.length > 0);
}
