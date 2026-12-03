import { afterEach, describe, expect, it, vi } from "vitest";
import {
  geocode,
  NOMINATIM_MIN_INTERVAL_MS,
  reserveNominatimSlot,
} from "@/lib/geocode";
import { calledUrls, econtrolFixtureHandler, jsonResponse, stubFetch } from "./helpers";

const NOMINATIM_HIT = [
  { lat: "48.2085", lon: "16.3731", display_name: "Stephansplatz, Innere Stadt, Wien, 1010, Österreich" },
];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("geocode – postal codes", () => {
  it("resolves 4-digit postal codes via E-Control, not Nominatim", async () => {
    const mock = stubFetch(econtrolFixtureHandler);
    const { results, issues } = await geocode(" 1010 ");
    expect(issues).toEqual([]);
    expect(results).toEqual([
      expect.objectContaining({ label: "1010 Wien (Wien 1., Innere Stadt)", kind: "postal-code" }),
    ]);
    expect(calledUrls(mock).every((u) => u.hostname === "api.e-control.at")).toBe(true);
  });

  it("returns no results for unknown postal codes", async () => {
    stubFetch(econtrolFixtureHandler);
    await expect(geocode("0000")).resolves.toEqual({ results: [], issues: [] });
  });
});

describe("geocode – Nominatim", () => {
  it("queries Nominatim with User-Agent, country filter and German labels", async () => {
    vi.stubEnv("NOMINATIM_USER_AGENT", "Spritpreis-Finder-Test/1.0");
    const mock = stubFetch(() => jsonResponse(NOMINATIM_HIT));
    const { results } = await geocode("Stephansplatz  Wien");

    expect(results).toEqual([
      { label: NOMINATIM_HIT[0]?.display_name, lat: 48.2085, lng: 16.3731, kind: "address" },
    ]);
    const [url] = calledUrls(mock);
    expect(url?.hostname).toBe("nominatim.openstreetmap.org");
    expect(url?.searchParams.get("q")).toBe("Stephansplatz Wien");
    expect(url?.searchParams.get("countrycodes")).toBe("at,de");
    expect(url?.searchParams.get("format")).toBe("jsonv2");
    const headers = mock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe("Spritpreis-Finder-Test/1.0");
  });

  it("falls back to a generic User-Agent when none is configured", async () => {
    vi.stubEnv("NOMINATIM_USER_AGENT", "");
    const mock = stubFetch(() => jsonResponse([]));
    await geocode("Graz");
    const headers = mock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers["User-Agent"]).toMatch(/^Spritpreis-Finder\//);
  });

  it("caches results (case-insensitive)", async () => {
    const mock = stubFetch(() => jsonResponse(NOMINATIM_HIT));
    await geocode("Stephansplatz Wien");
    await geocode("stephansplatz wien");
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("reports unavailability without throwing", async () => {
    stubFetch(() => new Response("", { status: 500 }));
    const { results, issues } = await geocode("Linz");
    expect(results).toEqual([]);
    expect(issues[0]?.code).toBe("upstream-unavailable");
  });

  it("reports unexpected shapes as upstream-invalid", async () => {
    stubFetch(() => jsonResponse({ error: "nope" }));
    const { issues } = await geocode("Linz");
    expect(issues[0]?.code).toBe("upstream-invalid");
  });
});

describe("reserveNominatimSlot", () => {
  it("spaces requests at least 1 s apart and rejects long queues", () => {
    const now = 1_000_000;
    expect(reserveNominatimSlot(now)).toBe(0);
    expect(reserveNominatimSlot(now)).toBe(NOMINATIM_MIN_INTERVAL_MS);
    expect(reserveNominatimSlot(now)).toBe(2 * NOMINATIM_MIN_INTERVAL_MS);
    expect(reserveNominatimSlot(now)).toBe(3 * NOMINATIM_MIN_INTERVAL_MS);
    expect(reserveNominatimSlot(now)).toBeNull();
    // Once time has passed, slots free up again.
    expect(reserveNominatimSlot(now + 10_000)).toBe(0);
  });
});
