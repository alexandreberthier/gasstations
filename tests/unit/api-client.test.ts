import { describe, expect, it } from "vitest";
import {
  ApiRequestError,
  fetchApi,
  geocodeUrl,
  regionUrl,
  stationDetailUrl,
  stationsUrl,
} from "@/lib/api/client";
import type { StationsResponse } from "@/lib/api/types";
import { jsonResponse, stubFetch, VIENNA } from "./helpers";

describe("URL builders", () => {
  it("builds the radius search URL", () => {
    expect(stationsUrl({ center: VIENNA, fuel: "diesel", radiusKm: 5, openOnly: false })).toBe(
      "/api/stations?lat=48.2082&lng=16.3738&fuel=diesel&radius=5&openOnly=false",
    );
  });

  it("builds region URLs with and without origin", () => {
    expect(regionUrl({ regionId: "at-bl-9", fuel: "super", openOnly: true })).toBe(
      "/api/region?id=at-bl-9&fuel=super&openOnly=true",
    );
    expect(regionUrl({ regionId: "at-pb-901", fuel: "cng", openOnly: false, origin: VIENNA })).toContain(
      "&lat=48.2082&lng=16.3738",
    );
  });

  it("encodes station ids and adds the origin", () => {
    expect(stationDetailUrl("at:1476471", { lat: 48.19633, lng: 16.36464 }, VIENNA)).toBe(
      "/api/stations/at%3A1476471?lat=48.19633&lng=16.36464&fromLat=48.2082&fromLng=16.3738",
    );
  });

  it("encodes geocode queries", () => {
    expect(geocodeUrl("Stephansplatz 1, Wien")).toBe("/api/geocode?q=Stephansplatz+1%2C+Wien");
  });
});

describe("fetchApi", () => {
  const ok: StationsResponse = { stations: [], pricesAsOf: null, issues: [] };

  it("returns the parsed body", async () => {
    stubFetch(() => jsonResponse(ok));
    await expect(fetchApi<StationsResponse>("/api/stations")).resolves.toEqual(ok);
  });

  it("throws the server's user-facing issue on error status", async () => {
    stubFetch(() =>
      jsonResponse({ ...ok, issues: [{ code: "upstream-unavailable", message: "Gerade nicht erreichbar." }] }, 502),
    );
    const error = await fetchApi("/api/stations").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status: 502, message: "Gerade nicht erreichbar." });
  });

  it("reports a friendly message when the network fails", async () => {
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(fetchApi("/api/stations")).rejects.toMatchObject({
      status: 0,
      message: expect.stringContaining("Keine Verbindung"),
    });
  });

  it("handles non-JSON error bodies", async () => {
    stubFetch(() => new Response("<html>", { status: 500 }));
    await expect(fetchApi("/api/stations")).rejects.toMatchObject({ status: 500 });
  });
});
