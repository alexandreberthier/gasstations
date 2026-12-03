import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import type { FuelPrice, Station } from "@/lib/providers/types";

const fixturePath = (name: string) => join(__dirname, "..", "fixtures", "econtrol", name);

export function fixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(fixturePath(name), "utf8")) as T;
}

export type FetchHandler = (url: URL, init?: RequestInit) => Response | Promise<Response>;

/** Replaces global fetch; the returned mock records every call. */
export function stubFetch(handler: FetchHandler) {
  const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return handler(new URL(href, "http://localhost"), init);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

export const jsonResponse = (body: unknown, status = 200) => Response.json(body, { status });

/** URLs of all recorded fetch calls, optionally only those whose path ends with `pathSuffix`. */
export const calledUrls = (mock: ReturnType<typeof stubFetch>, pathSuffix = "") =>
  mock.mock.calls
    .map(([input]) => new URL(String(input)))
    .filter((url) => url.pathname.endsWith(pathSuffix));

export const BY_ADDRESS = "/by-address";
export const BY_REGION = "/by-region";

/**
 * Serves recorded E-Control fixtures: Vienna by-address per fuel, by-region
 * where recorded (other regions: empty list), regions, units.
 */
export const econtrolFixtureHandler: FetchHandler = (url) => {
  const fuel = url.searchParams.get("fuelType");
  if (url.pathname.endsWith("/search/gas-stations/by-address")) {
    return jsonResponse(fixture(`by-address-vienna-${fuel}.json`));
  }
  if (url.pathname.endsWith("/search/gas-stations/by-region")) {
    const code = url.searchParams.get("code");
    const type = url.searchParams.get("type");
    const openOnly = url.searchParams.get("includeClosed") === "false" ? "-open-only" : "";
    const name = `by-region-${code}-${type}-${fuel}${openOnly}.json`;
    return jsonResponse(existsSync(fixturePath(name)) ? fixture(name) : []);
  }
  if (url.pathname.endsWith("/regions/units")) return jsonResponse(fixture("regions-units.json"));
  if (url.pathname.endsWith("/regions")) return jsonResponse(fixture("regions.json"));
  return new Response("not found", { status: 404 });
};

let counter = 0;

/** Minimal valid Station for logic tests. */
export function station(overrides: Partial<Station> & { prices?: FuelPrice[] } = {}): Station {
  counter += 1;
  return {
    id: `at:${counter}`,
    name: `Station ${counter}`,
    address: "Teststraße 1",
    postalCode: "1010",
    city: "Wien",
    lat: 48.2,
    lng: 16.37,
    isOpen: true,
    prices: [{ fuel: "diesel", price: 1.5 }],
    country: "AT",
    source: "e-control",
    fetchedAt: "2026-12-03T08:00:00.000Z",
    ...overrides,
  };
}

export const VIENNA = { lat: 48.2082, lng: 16.3738 } as const;
