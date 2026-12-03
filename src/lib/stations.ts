import type { FuelPrice, FuelType, Station } from "@/lib/providers/types";

export type SortKey = "price" | "distance";

/** Filter label for stations without a recognised brand. */
export const OTHER_BRAND = "Sonstige";

export interface StationFilter {
  openOnly: boolean;
  /** Empty = all brands. */
  brands: readonly string[];
  maxDistanceKm?: number;
}

/** The reported price, as is (for display). */
export function priceOf(station: Station, fuel: FuelType): number | null {
  return station.prices.find((p) => p.fuel === fuel)?.price ?? null;
}

/**
 * Sources occasionally report obviously wrong prices (E-Control, 2026-12-03:
 * 14.000 €/l diesel in Vienna). Such prices are still shown – marked as
 * implausible – but never ranked, coloured or called "cheapest".
 */
export const PLAUSIBLE_PRICE_EUR = { min: 0.5, max: 4 } as const;

export function isPlausiblePrice(price: number): boolean {
  return price >= PLAUSIBLE_PRICE_EUR.min && price <= PLAUSIBLE_PRICE_EUR.max;
}

/** Price used for ranking: null when missing or implausible. */
export function comparablePrice(station: Station, fuel: FuelType): number | null {
  const price = priceOf(station, fuel);
  return price !== null && isPlausiblePrice(price) ? price : null;
}

export function brandOf(station: Station): string {
  return station.brand ?? OTHER_BRAND;
}

/** Ascending; null/undefined sort last. */
function compareAsc(a: number | null | undefined, b: number | null | undefined): number {
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return Number(aMissing) - Number(bMissing);
  return a - b;
}

/**
 * Returns a new array; ties fall back to the other key, then name.
 * Missing and implausible prices sort last.
 */
export function sortStations(stations: readonly Station[], fuel: FuelType, sortBy: SortKey): Station[] {
  return [...stations].sort((a, b) => {
    const byPrice = compareAsc(comparablePrice(a, fuel), comparablePrice(b, fuel));
    const byDistance = compareAsc(a.distanceKm, b.distanceKm);
    const primary = sortBy === "price" ? byPrice : byDistance;
    const secondary = sortBy === "price" ? byDistance : byPrice;
    return primary || secondary || a.name.localeCompare(b.name, "de");
  });
}

export function filterStations(stations: readonly Station[], filter: StationFilter): Station[] {
  return stations.filter((station) => {
    if (filter.openOnly && station.isOpen === false) return false;
    if (filter.brands.length > 0 && !filter.brands.includes(brandOf(station))) return false;
    if (
      filter.maxDistanceKm !== undefined &&
      station.distanceKm !== undefined &&
      station.distanceKm > filter.maxDistanceKm
    ) {
      return false;
    }
    return true;
  });
}

/** Distinct brands, alphabetical, with OTHER_BRAND last. */
export function availableBrands(stations: readonly Station[]): string[] {
  const brands = new Set(stations.map(brandOf));
  const named = [...brands].filter((b) => b !== OTHER_BRAND).sort((a, b) => a.localeCompare(b, "de"));
  return brands.has(OTHER_BRAND) ? [...named, OTHER_BRAND] : named;
}

/** Cheapest station with a reported, plausible price for `fuel` (ties: nearest). */
export function cheapestStation(stations: readonly Station[], fuel: FuelType): Station | undefined {
  const first = sortStations(stations, fuel, "price")[0];
  return first && comparablePrice(first, fuel) !== null ? first : undefined;
}

/** Oldest fetch time among stations – the honest "Preise Stand" value. */
export function oldestFetchedAt(stations: readonly Station[]): string | null {
  return stations.reduce<string | null>(
    (oldest, s) => (oldest === null || s.fetchedAt < oldest ? s.fetchedAt : oldest),
    null,
  );
}

function mergePrices(a: readonly FuelPrice[], b: readonly FuelPrice[]): FuelPrice[] {
  const merged = new Map<FuelType, number | null>();
  for (const { fuel, price } of [...a, ...b]) {
    merged.set(fuel, merged.get(fuel) ?? price);
  }
  return [...merged].map(([fuel, price]) => ({ fuel, price }));
}

/**
 * Merges records of the same station (same id) from several queries:
 * reported prices win over missing ones, known open state over unknown,
 * and the oldest fetch time is kept.
 */
export function mergeStationRecords(stations: readonly Station[]): Station[] {
  const byId = new Map<string, Station>();
  for (const station of stations) {
    const existing = byId.get(station.id);
    if (!existing) {
      byId.set(station.id, station);
      continue;
    }
    byId.set(station.id, {
      ...existing,
      isOpen: existing.isOpen ?? station.isOpen,
      openingHours: existing.openingHours ?? station.openingHours,
      distanceKm: existing.distanceKm ?? station.distanceKm,
      prices: mergePrices(existing.prices, station.prices),
      fetchedAt: station.fetchedAt < existing.fetchedAt ? station.fetchedAt : existing.fetchedAt,
    });
  }
  return [...byId.values()];
}

const FUEL_ORDER: readonly FuelType[] = ["diesel", "super", "cng"];

/**
 * Detail view: combines the freshly loaded station (all fuels) with what the
 * list already knew, so a price shown in the list never turns into
 * "not published" in the detail view. Prices in a fixed fuel order.
 */
export function withKnownPrices(detail: Station | null | undefined, known: Station): Station {
  const [merged = known] = detail ? mergeStationRecords([detail, known]) : [known];
  return {
    ...merged,
    prices: [...merged.prices].sort((a, b) => FUEL_ORDER.indexOf(a.fuel) - FUEL_ORDER.indexOf(b.fuel)),
  };
}

/** Splits into stations with a usable (published, plausible) price and the rest. */
export function partitionByPrice(
  stations: readonly Station[],
  fuel: FuelType,
): { priced: Station[]; unpriced: Station[] } {
  const priced: Station[] = [];
  const unpriced: Station[] = [];
  for (const station of stations) {
    (comparablePrice(station, fuel) === null ? unpriced : priced).push(station);
  }
  return { priced, unpriced };
}
