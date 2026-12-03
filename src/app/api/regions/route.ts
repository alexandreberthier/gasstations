import { connection } from "next/server";
import type { RegionsResponse } from "@/lib/api/types";
import { json } from "@/lib/api/respond";
import { listRegions } from "@/lib/providers";

/**
 * GET /api/regions – states with their districts (server-cached for 24 h).
 */
export async function GET(): Promise<Response> {
  // Run at request time only – never call the upstream API during the build.
  await connection();
  const body: RegionsResponse = await listRegions();
  return json(body, body.regions.length > 0);
}
