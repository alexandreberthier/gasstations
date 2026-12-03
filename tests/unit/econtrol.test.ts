import { describe, expect, it } from "vitest";
import { haversineKm } from "@/lib/geo";
import {
  econtrolProvider,
  flattenUnits,
  lookupPostalCode,
  mapEcontrolStation,
  mapRegions,
  MAX_SUPPLEMENT_DISTRICTS,
  normalizeRegionName,
  samplePoints,
  touchedRegions,
} from "@/lib/providers/econtrol";
import {
  econtrolRegionsSchema,
  econtrolRegionUnitsSchema,
  econtrolStationListSchema,
  type EcontrolStation,
} from "@/lib/providers/econtrol.schema";
import { searchRadius } from "@/lib/providers";
import { priceOf } from "@/lib/stations";
import {
  BY_ADDRESS,
  BY_REGION,
  calledUrls,
  econtrolFixtureHandler,
  fixture,
  jsonResponse,
  stubFetch,
  VIENNA,
} from "./helpers";

const FETCHED_AT = "2026-12-03T08:35:00.000Z";
const MUNICH = { lat: 48.1351, lng: 11.582 };
const parseList = (name: string): EcontrolStation[] => econtrolStationListSchema.parse(fixture(name));
const places = flattenUnits(econtrolRegionUnitsSchema.parse(fixture("regions-units.json")));

describe("Zod schemas accept every recorded fixture", () => {
  it.each([
    "by-address-vienna-DIE.json",
    "by-address-vienna-SUP.json",
    "by-address-vienna-GAS.json",
    "by-address-munich-DIE.json",
    "by-region-7-BL-DIE.json",
    "by-region-9-BL-GAS.json",
  ])("%s", (name) => {
    expect(econtrolStationListSchema.safeParse(fixture(name)).success).toBe(true);
  });

  it("regions and units", () => {
    expect(econtrolRegionsSchema.safeParse(fixture("regions.json")).success).toBe(true);
    expect(econtrolRegionUnitsSchema.safeParse(fixture("regions-units.json")).success).toBe(true);
  });
});

describe("mapEcontrolStation", () => {
  const diesel = parseList("by-address-vienna-DIE.json").map((raw) =>
    mapEcontrolStation(raw, { fetchedAt: FETCHED_AT, origin: VIENNA }),
  );

  it("maps ids, location and provider metadata", () => {
    const turmoel = diesel.find((s) => s.id === "at:1476471");
    expect(turmoel).toMatchObject({
      name: "Turmöl",
      brand: "Turmöl",
      address: "Margaretenstraße 28",
      postalCode: "1040",
      city: "Wien",
      lat: 48.19633,
      lng: 16.36464,
      isOpen: true,
      country: "AT",
      source: "e-control",
      fetchedAt: FETCHED_AT,
      prices: [{ fuel: "diesel", price: 2.054 }],
    });
  });

  it("keeps stations without price with an empty price list (never invents prices)", () => {
    expect(diesel.filter((s) => s.prices.length > 0)).toHaveLength(5);
    expect(diesel.filter((s) => s.prices.length === 0)).toHaveLength(5);
  });

  it("computes the straight-line distance from the origin", () => {
    for (const s of diesel) {
      expect(s.distanceKm).toBeCloseTo(haversineKm(VIENNA, s), 10);
    }
    const raw = parseList("by-address-vienna-DIE.json")[0];
    expect(Math.abs((diesel[0]?.distanceKm ?? 0) - (raw?.distance ?? 0))).toBeLessThan(0.01);
  });

  it("leaves distance empty without origin", () => {
    const [raw] = parseList("by-region-9-BL-DIE.json");
    expect(raw && mapEcontrolStation(raw, { fetchedAt: FETCHED_AT }).distanceKm).toBeUndefined();
  });

  it("maps opening hours in order, including 24 h and closed days", () => {
    const tmc = diesel.find((s) => s.id === "at:1494440");
    expect(tmc?.openingHours?.map((h) => h.day)).toEqual(["MO", "DI", "MI", "DO", "FR", "SA", "SO", "FE"]);
    expect(tmc?.openingHours?.[6]).toEqual({ day: "SO", from: "00:00", to: "00:00" });
    const shell = diesel.find((s) => s.id === "at:427017");
    expect(shell?.openingHours?.[0]).toEqual({ day: "MO", from: "00:00", to: "24:00" });
  });

  it("maps closed stations without opening hours", () => {
    const closed = parseList("by-region-7-BL-DIE.json")
      .map((raw) => mapEcontrolStation(raw, { fetchedAt: FETCHED_AT }))
      .find((s) => s.isOpen === false);
    expect(closed).toMatchObject({ id: "at:1492625", name: "Not Public", isOpen: false });
    expect(closed?.openingHours).toBeUndefined();
  });

  it("maps CNG (GAS) prices", () => {
    const [cng] = parseList("by-address-vienna-GAS.json").map((raw) =>
      mapEcontrolStation(raw, { fetchedAt: FETCHED_AT }),
    );
    expect(cng?.prices).toEqual([{ fuel: "cng", price: 1.5 }]);
  });

  it("trims names", () => {
    const avia = parseList("by-address-vienna-GAS.json")
      .map((raw) => mapEcontrolStation(raw, { fetchedAt: FETCHED_AT }))
      .find((s) => s.id === "at:33596");
    expect(avia).toMatchObject({ name: "AVIA", brand: "AVIA" });
  });
});

describe("samplePoints", () => {
  it("uses only the rounded center below 5 km", () => {
    expect(samplePoints(VIENNA, 2)).toEqual([{ lat: 48.208, lng: 16.374 }]);
  });

  it("adds a ring of six points at 60 % of the radius from 5 km on", () => {
    const points = samplePoints(VIENNA, 10);
    expect(points).toHaveLength(7);
    for (const p of points.slice(1)) {
      expect(haversineKm(points[0] ?? VIENNA, p)).toBeCloseTo(6, 0);
    }
  });
});

describe("regions", () => {
  it("normalizes region names", () => {
    expect(normalizeRegionName("Wien  1.,Innere Stadt")).toBe("Wien 1., Innere Stadt");
    expect(normalizeRegionName("Eisenstadt(Stadt)")).toBe("Eisenstadt (Stadt)");
    expect(normalizeRegionName("Graz-Umgebung")).toBe("Graz-Umgebung");
  });

  it("maps 9 states with districts", () => {
    const regions = mapRegions(econtrolRegionsSchema.parse(fixture("regions.json")));
    expect(regions).toHaveLength(9);
    const wien = regions.find((r) => r.id === "at-bl-9");
    expect(wien).toMatchObject({ name: "Wien", kind: "state" });
    expect(wien?.children[1]).toEqual({
      id: "at-pb-901",
      name: "Wien 1., Innere Stadt",
      kind: "district",
      children: [],
    });
    expect(regions.flatMap((r) => r.children)).toHaveLength(117);
  });
});

describe("places (/regions/units)", () => {
  it("flattens municipalities with district and state codes", () => {
    expect(places.filter((p) => p.postalCode === "1010")).toEqual([
      {
        postalCode: "1010",
        name: "Wien",
        district: "Wien 1., Innere Stadt",
        districtCode: 901,
        state: "Wien",
        stateCode: 9,
        lat: expect.closeTo(48.21, 1),
        lng: expect.closeTo(16.37, 1),
      },
    ]);
  });

  it("looks up postal codes via the cached units endpoint", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    await expect(lookupPostalCode("6020")).resolves.toMatchObject({
      places: [expect.objectContaining({ name: "Innsbruck" })],
      issues: [],
    });
    await lookupPostalCode("8010");
    expect(mock).toHaveBeenCalledTimes(1);
  });
});

describe("touchedRegions", () => {
  it("finds the state and the nearest districts for a small radius", () => {
    const touched = touchedRegions(places, VIENNA, 2);
    expect(touched.stateCodes).toEqual([9]);
    expect(touched.districtCodes[0]).toBe(901); // Innere Stadt contains the center
    expect(touched.districtCodes.length).toBeLessThanOrEqual(MAX_SUPPLEMENT_DISTRICTS);
  });

  it("includes neighbouring states for larger radii", () => {
    expect(touchedRegions(places, VIENNA, 25).stateCodes).toEqual([3, 9]); // NÖ + Wien
  });

  it("finds nothing far outside Austria", () => {
    expect(touchedRegions(places, MUNICH, 25)).toEqual({ stateCodes: [], districtCodes: [] });
  });
});

describe("econtrolProvider.searchRadius", () => {
  it("queries one by-address point for small radii with rounded coordinates", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const result = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 2,
      fuel: "diesel",
      openOnly: false,
    });
    const byAddress = calledUrls(mock, BY_ADDRESS);
    expect(byAddress).toHaveLength(1);
    expect(byAddress[0]?.origin + (byAddress[0]?.pathname ?? "")).toBe(
      "https://api.e-control.at/sprit/1.0/search/gas-stations/by-address",
    );
    expect(Object.fromEntries(byAddress[0]?.searchParams ?? [])).toEqual({
      latitude: "48.208",
      longitude: "16.374",
      fuelType: "DIE",
      includeClosed: "true",
    });
    // The by-address station at 2.109 km is outside the 2 km radius.
    expect(result.stations.some((s) => s.id === "at:35631")).toBe(false);
    expect(result.stations.every((s) => (s.distanceKm ?? Infinity) <= 2)).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("supplements with by-region queries for the touched state and nearest districts", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    await econtrolProvider.searchRadius({ center: VIENNA, radiusKm: 2, fuel: "diesel", openOnly: false });
    const regionParams = calledUrls(mock, BY_REGION).map((u) => Object.fromEntries(u.searchParams));
    expect(regionParams).toContainEqual({ code: "9", type: "BL", fuelType: "DIE", includeClosed: "true" });
    expect(regionParams).toContainEqual({ code: "901", type: "PB", fuelType: "DIE", includeClosed: "true" });
    expect(regionParams.filter((p) => p.type === "PB").length).toBeLessThanOrEqual(MAX_SUPPLEMENT_DISTRICTS);
  });

  it("finds the region's cheapest stations that by-address sampling misses (regression)", async () => {
    stubFetch(econtrolFixtureHandler);
    const radiusKm = 10;
    const { stations } = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm,
      fuel: "super",
      openOnly: false,
    });
    const ids = new Set(stations.map((s) => s.id));
    const regionInRadius = parseList("by-region-9-BL-SUP.json").filter(
      (raw) => haversineKm(VIENNA, { lat: raw.location.latitude, lng: raw.location.longitude }) <= radiusKm,
    );
    expect(regionInRadius.length).toBeGreaterThan(0);
    for (const raw of regionInRadius) expect(ids.has(`at:${raw.id}`)).toBe(true);
    const cheapestInRegion = Math.min(...regionInRadius.flatMap((r) => r.prices.map((p) => p.amount)));
    expect(stations[0] && priceOf(stations[0], "super")).toBe(cheapestInRegion);
  });

  it("lists every station with exactly one entry for the queried fuel, missing prices last", async () => {
    stubFetch(econtrolFixtureHandler);
    const { stations } = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 3,
      fuel: "diesel",
      openOnly: false,
    });
    expect(stations.every((s) => s.prices.length === 1 && s.prices[0]?.fuel === "diesel")).toBe(true);
    const prices = stations.map((s) => priceOf(s, "diesel"));
    const firstMissing = prices.indexOf(null);
    expect(firstMissing).toBeGreaterThan(0);
    expect(prices.slice(firstMissing).every((p) => p === null)).toBe(true);
    const reported = prices.slice(0, firstMissing) as number[];
    expect(reported).toEqual([...reported].sort((a, b) => a - b));
  });

  it("samples 7 by-address points for larger radii and de-duplicates stations", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const { stations } = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 10,
      fuel: "super",
      openOnly: false,
    });
    expect(calledUrls(mock, BY_ADDRESS)).toHaveLength(7);
    expect(new Set(stations.map((s) => s.id)).size).toBe(stations.length);
  });

  it("passes includeClosed=false and drops closed stations when openOnly", async () => {
    const raw = fixture<EcontrolStation[]>("by-address-vienna-DIE.json");
    const withClosed = raw.map((s, i) => (i === 0 ? { ...s, open: false } : s));
    const mock = stubFetch((url) =>
      url.pathname.endsWith(BY_ADDRESS) ? jsonResponse(withClosed) : econtrolFixtureHandler(url),
    );
    const { stations } = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 3,
      fuel: "diesel",
      openOnly: true,
    });
    const stationCalls = [...calledUrls(mock, BY_ADDRESS), ...calledUrls(mock, BY_REGION)];
    expect(stationCalls.every((u) => u.searchParams.get("includeClosed") === "false")).toBe(true);
    expect(stations.some((s) => s.id === "at:1494440")).toBe(false);
    expect(stations.every((s) => s.isOpen !== false)).toBe(true);
  });

  it("caches by rounded coordinates, fuel and filter", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const query = { center: VIENNA, radiusKm: 2, fuel: "diesel" as const, openOnly: false };
    await econtrolProvider.searchRadius(query);
    const callsAfterFirst = mock.mock.calls.length;
    await econtrolProvider.searchRadius({ ...query, center: { lat: 48.20801, lng: 16.37402 } });
    expect(mock.mock.calls.length).toBe(callsAfterFirst);
    await econtrolProvider.searchRadius({ ...query, fuel: "super" });
    await econtrolProvider.searchRadius({ ...query, openOnly: true });
    expect(calledUrls(mock, BY_ADDRESS)).toHaveLength(3);
  });

  it("reports partial results when some requests fail", async () => {
    // The center point fails persistently (incl. the retry), everything else succeeds.
    stubFetch((url) =>
      url.searchParams.get("latitude") === "48.208"
        ? new Response("", { status: 503 })
        : econtrolFixtureHandler(url),
    );
    const result = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 10,
      fuel: "diesel",
      openOnly: false,
    });
    expect(result.stations.length).toBeGreaterThan(0);
    expect(result.issues.map((i) => i.code)).toEqual(["partial-results"]);
  });

  it("still searches by address when the units (region supplement) are unavailable", async () => {
    const mock = stubFetch((url) =>
      url.pathname.endsWith("/regions/units") ? new Response("", { status: 500 }) : econtrolFixtureHandler(url),
    );
    const result = await econtrolProvider.searchRadius({ center: VIENNA, radiusKm: 2, fuel: "diesel", openOnly: false });
    expect(result.stations.length).toBeGreaterThan(0);
    expect(result.issues).toEqual([]);
    expect(calledUrls(mock, BY_REGION)).toHaveLength(0);
  });

  it("returns an empty result with an issue when the API is down", async () => {
    stubFetch(() => new Response("", { status: 500 }));
    const result = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 2,
      fuel: "diesel",
      openOnly: false,
    });
    expect(result).toEqual({
      stations: [],
      issues: [expect.objectContaining({ code: "upstream-unavailable" })],
    });
  });

  it("returns an empty result with an issue on unexpected response shapes", async () => {
    stubFetch(() => jsonResponse({ unexpected: true }));
    const result = await econtrolProvider.searchRadius({
      center: VIENNA,
      radiusKm: 2,
      fuel: "diesel",
      openOnly: false,
    });
    expect(result.stations).toEqual([]);
    expect(result.issues[0]?.code).toBe("upstream-invalid");
  });

  it("finds nothing for a point in Munich within 25 km (API returns AT stations ~75 km away)", async () => {
    stubFetch((url) =>
      url.pathname.endsWith(BY_ADDRESS)
        ? jsonResponse(fixture("by-address-munich-DIE.json"))
        : econtrolFixtureHandler(url),
    );
    const result = await econtrolProvider.searchRadius({
      center: MUNICH,
      radiusKm: 25,
      fuel: "diesel",
      openOnly: false,
    });
    expect(result).toEqual({ stations: [], issues: [] });
  });
});

describe("econtrolProvider.searchRegion", () => {
  it("queries by state code and keeps closed stations unless openOnly", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const all = await econtrolProvider.searchRegion({ regionId: "at-bl-7", fuel: "diesel", openOnly: false });
    expect(Object.fromEntries(calledUrls(mock)[0]?.searchParams ?? [])).toEqual({
      code: "7",
      type: "BL",
      fuelType: "DIE",
      includeClosed: "true",
    });
    expect(all.stations).toHaveLength(10);
    expect(all.stations.some((s) => s.isOpen === false)).toBe(true);
    expect(all.stations.every((s) => s.distanceKm === undefined)).toBe(true);

    const open = await econtrolProvider.searchRegion({ regionId: "at-bl-7", fuel: "diesel", openOnly: true });
    expect(open.stations.every((s) => s.isOpen === true)).toBe(true);
  });

  it("queries districts and computes distance from an optional origin", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const result = await econtrolProvider.searchRegion({
      regionId: "at-pb-601",
      fuel: "diesel",
      openOnly: false,
      origin: VIENNA,
    });
    expect(calledUrls(mock)[0]?.searchParams.get("type")).toBe("PB");
    expect(result.stations).toHaveLength(5);
    expect(result.stations.every((s) => (s.distanceKm ?? 0) > 100)).toBe(true);
  });

  it("rejects malformed region ids without calling the API", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const result = await econtrolProvider.searchRegion({ regionId: "at-xx-1", fuel: "diesel", openOnly: false });
    expect(result.issues[0]?.code).toBe("bad-request");
    expect(mock).not.toHaveBeenCalled();
  });
});

describe("econtrolProvider.getStation", () => {
  it("merges all fuel prices for one station", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const { station, issues } = await econtrolProvider.getStation({
      stationId: "at:1476471",
      location: { lat: 48.19633, lng: 16.36464 },
    });
    expect(calledUrls(mock, BY_ADDRESS)).toHaveLength(3);
    expect(issues).toEqual([]);
    // Listed for diesel and super, not offered for CNG.
    expect(station?.prices).toEqual([
      { fuel: "diesel", price: 2.054 },
      { fuel: "super", price: 1.684 },
    ]);
  });

  it("also asks the station's district, whose cheapest stations always carry prices", async () => {
    // by-address at the station lists it without price; the district list has it with price.
    const raw = fixture<EcontrolStation[]>("by-address-vienna-DIE.json");
    const shell = raw.find((s) => s.id === 427017);
    expect(shell?.prices).toEqual([]);
    const mock = stubFetch((url) => {
      if (url.pathname.endsWith(BY_REGION) && url.searchParams.get("fuelType") === "DIE") {
        return jsonResponse([{ ...shell, prices: [{ fuelType: "DIE", amount: 1.959, label: "Diesel" }] }]);
      }
      return econtrolFixtureHandler(url);
    });
    const { station } = await econtrolProvider.getStation({
      stationId: "at:427017",
      location: { lat: shell?.location.latitude ?? 0, lng: shell?.location.longitude ?? 0 },
    });
    const districtCalls = calledUrls(mock, BY_REGION);
    expect(districtCalls.length).toBe(3);
    expect(districtCalls.every((u) => u.searchParams.get("type") === "PB")).toBe(true);
    expect(station?.prices.find((p) => p.fuel === "diesel")?.price).toBe(1.959);
  });

  it("returns not-found when the station is in none of the lists", async () => {
    stubFetch(econtrolFixtureHandler);
    const result = await econtrolProvider.getStation({ stationId: "at:999", location: VIENNA });
    expect(result).toEqual({ station: null, issues: [expect.objectContaining({ code: "not-found" })] });
  });
});

describe("provider selection", () => {
  it("reports outside-coverage without calling any API", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const result = await searchRadius({
      center: { lat: 52.52, lng: 13.405 }, // Berlin
      radiusKm: 25,
      fuel: "diesel",
      openOnly: false,
    });
    expect(result).toEqual({
      stations: [],
      issues: [expect.objectContaining({ code: "outside-coverage" })],
    });
    expect(mock).not.toHaveBeenCalled();
  });
});
