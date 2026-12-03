import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as getGeocode } from "@/app/api/geocode/route";
import { GET as getRegion } from "@/app/api/region/route";
import { GET as getStations } from "@/app/api/stations/route";
import { GET as getStation } from "@/app/api/stations/[id]/route";
import { parseRegionQuery, parseStationsQuery, RADIUS_KM } from "@/lib/api/params";
import { statusFor } from "@/lib/api/respond";
import type { GeocodeResponse, StationResponse, StationsResponse } from "@/lib/api/types";
import { issue } from "@/lib/providers/issues";
import { econtrolFixtureHandler, stubFetch } from "./helpers";

const request = (path: string) => new NextRequest(new URL(path, "http://localhost"));

describe("query parsing", () => {
  const parse = (query: string) => parseStationsQuery(new URLSearchParams(query));

  it("parses a valid radius query with defaults", () => {
    const result = parse("lat=48.2082&lng=16.3738&fuel=diesel");
    expect(result.success && result.data).toEqual({
      center: { lat: 48.2082, lng: 16.3738 },
      fuel: "diesel",
      radiusKm: RADIUS_KM.default,
      openOnly: false,
    });
  });

  it("accepts openOnly and radius", () => {
    const result = parse("lat=48&lng=16&fuel=cng&radius=25&openOnly=1");
    expect(result.success && result.data).toMatchObject({ radiusKm: 25, openOnly: true, fuel: "cng" });
  });

  it.each([
    "lng=16&fuel=diesel",
    "lat=&lng=16&fuel=diesel",
    "lat=abc&lng=16&fuel=diesel",
    "lat=91&lng=16&fuel=diesel",
    "lat=48&lng=16&fuel=e10",
    "lat=48&lng=16&fuel=diesel&radius=1",
    "lat=48&lng=16&fuel=diesel&radius=26",
    "lat=48&lng=16&fuel=diesel&openOnly=yes",
  ])("rejects %s", (query) => {
    expect(parse(query).success).toBe(false);
  });

  it("parses region queries with optional origin", () => {
    const withOrigin = parseRegionQuery(new URLSearchParams("id=at-pb-901&fuel=super&lat=48.2&lng=16.3"));
    expect(withOrigin.success && withOrigin.data.origin).toEqual({ lat: 48.2, lng: 16.3 });
    const without = parseRegionQuery(new URLSearchParams("id=at-bl-9&fuel=super"));
    expect(without.success && without.data.origin).toBeUndefined();
    expect(parseRegionQuery(new URLSearchParams("id=9&fuel=super")).success).toBe(false);
  });
});

describe("statusFor", () => {
  it("maps issues to HTTP status codes", () => {
    expect(statusFor([], true)).toBe(200);
    expect(statusFor([], false)).toBe(200);
    expect(statusFor([issue("bad-request")], false)).toBe(400);
    expect(statusFor([issue("not-found")], false)).toBe(404);
    expect(statusFor([issue("rate-limited")], false)).toBe(429);
    expect(statusFor([issue("upstream-unavailable")], false)).toBe(502);
    expect(statusFor([issue("partial-results")], true)).toBe(200);
    expect(statusFor([issue("upstream-unavailable")], true)).toBe(200);
    expect(statusFor([issue("outside-coverage")], false)).toBe(200);
  });
});

describe("GET /api/stations", () => {
  it("returns stations with pricesAsOf", async () => {
    stubFetch(econtrolFixtureHandler);
    const response = await getStations(request("/api/stations?lat=48.2082&lng=16.3738&fuel=diesel&radius=3"));
    const body = (await response.json()) as StationsResponse;
    expect(response.status).toBe(200);
    expect(body.stations.length).toBeGreaterThanOrEqual(10);
    expect(body.pricesAsOf).toBe(body.stations.map((s) => s.fetchedAt).sort()[0]);
    expect(body.issues).toEqual([]);
  });

  it("returns 400 with the invalid field names", async () => {
    const response = await getStations(request("/api/stations?lng=16&fuel=petrol"));
    const body = (await response.json()) as StationsResponse;
    expect(response.status).toBe(400);
    expect(body).toEqual({
      stations: [],
      pricesAsOf: null,
      issues: [{ code: "bad-request", message: "Ungültige Parameter: lat, fuel" }],
    });
  });

  it("returns 502 with a typed empty body when the upstream fails", async () => {
    stubFetch(() => new Response("", { status: 503 }));
    const response = await getStations(request("/api/stations?lat=48.2082&lng=16.3738&fuel=diesel"));
    const body = (await response.json()) as StationsResponse;
    expect(response.status).toBe(502);
    expect(body.stations).toEqual([]);
    expect(body.issues[0]?.code).toBe("upstream-unavailable");
  });
});

describe("GET /api/region", () => {
  it("returns region stations", async () => {
    stubFetch(econtrolFixtureHandler);
    const response = await getRegion(request("/api/region?id=at-bl-9&fuel=super"));
    const body = (await response.json()) as StationsResponse;
    expect(response.status).toBe(200);
    expect(body.stations).toHaveLength(11);
  });
});

describe("GET /api/stations/[id]", () => {
  const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

  it("returns one station with all prices (URL-encoded id)", async () => {
    stubFetch(econtrolFixtureHandler);
    const response = await getStation(
      request("/api/stations/at%3A1476471?lat=48.19633&lng=16.36464&fromLat=48.2082&fromLng=16.3738"),
      ctx("at%3A1476471"),
    );
    const body = (await response.json()) as StationResponse;
    expect(response.status).toBe(200);
    expect(body.station?.prices.map((p) => p.fuel)).toEqual(["diesel", "super"]);
    expect(body.station?.distanceKm).toBeCloseTo(1.49, 1);
  });

  it("returns 404 for unknown stations and 400 for malformed ids", async () => {
    stubFetch(econtrolFixtureHandler);
    const missing = await getStation(request("/api/stations/at:1?lat=48.2&lng=16.3"), ctx("at:1"));
    expect(missing.status).toBe(404);
    const malformed = await getStation(request("/api/stations/x?lat=48.2&lng=16.3"), ctx("%E0%A4%A"));
    expect(malformed.status).toBe(400);
  });
});

describe("GET /api/geocode", () => {
  it("resolves postal codes", async () => {
    stubFetch(econtrolFixtureHandler);
    const response = await getGeocode(request("/api/geocode?q=8010"));
    const body = (await response.json()) as GeocodeResponse;
    expect(response.status).toBe(200);
    expect(body.results[0]).toMatchObject({ kind: "postal-code", label: expect.stringContaining("Graz") });
  });

  it("rejects too short queries", async () => {
    const response = await getGeocode(request("/api/geocode?q=a"));
    expect(response.status).toBe(400);
  });
});
