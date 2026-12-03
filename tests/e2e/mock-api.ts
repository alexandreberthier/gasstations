import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import type { StationsResponse } from "@/lib/api/types";
import { mapEcontrolStation } from "@/lib/providers/econtrol";
import type { EcontrolStation } from "@/lib/providers/econtrol.schema";

/*
 * E2E tests never reach external services: /api/* is answered in the browser
 * from recorded E-Control fixtures and the OpenFreeMap basemap is replaced by
 * an empty local style.
 */

export const VIENNA = { latitude: 48.2082, longitude: 16.3738 };
export const FETCHED_AT = "2026-12-03T08:35:00.000Z";

const FUEL_CODES = { diesel: "DIE", super: "SUP", cng: "GAS" } as const;

const EMPTY_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#eeeeee" } }],
};

function fixture(name: string): EcontrolStation[] {
  return JSON.parse(readFileSync(join(__dirname, "..", "fixtures", "econtrol", name), "utf8")) as EcontrolStation[];
}

/** Vienna by-address fixture for a fuel, mapped like the real route would. */
export function viennaStations(fuel: keyof typeof FUEL_CODES): StationsResponse {
  const origin = { lat: VIENNA.latitude, lng: VIENNA.longitude };
  const stations = fixture(`by-address-vienna-${FUEL_CODES[fuel]}.json`).map((raw) => {
    const station = mapEcontrolStation(raw, { fetchedAt: FETCHED_AT, origin });
    return station.prices.length > 0 ? station : { ...station, prices: [{ fuel, price: null }] };
  });
  return { stations, pricesAsOf: FETCHED_AT, issues: [] };
}

export async function mockApi(page: Page) {
  // Playwright tries the most recently registered route first: catch-all before the style.
  await page.route(/openfreemap\.org|openstreetmap\.org/, (route) => route.fulfill({ status: 204 }));
  await page.route(/tiles\.openfreemap\.org\/styles\//, (route) => route.fulfill({ json: EMPTY_STYLE }));
  await page.route("**/api/stations?*", (route) => {
    const fuel = (new URL(route.request().url()).searchParams.get("fuel") ?? "diesel") as keyof typeof FUEL_CODES;
    return route.fulfill({ json: viennaStations(fuel) });
  });
  await page.route("**/api/stations/*", (route) => route.fulfill({ json: { station: null, issues: [] } }));
  await page.route("**/api/regions", (route) => route.fulfill({ json: { regions: [], issues: [] } }));
  await page.route("**/api/geocode?*", (route) => route.fulfill({ json: { results: [], issues: [] } }));
}
