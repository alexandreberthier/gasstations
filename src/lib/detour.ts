import { TANK_LITRES } from "@/lib/price-stats";
import type { FuelType, Station } from "@/lib/providers/types";
import { comparablePrice } from "@/lib/stations";

/**
 * "Is the detour worth it?" – rough estimate, assumptions shown in the UI.
 * Compares a station with the nearest station that has a published price:
 * price advantage for a tank fill minus the fuel burnt on the extra distance
 * (there and back from the search origin; roads ≈ 1.3 × straight line).
 */
export const DETOUR_ASSUMPTIONS = {
  litres: TANK_LITRES,
  consumptionPer100Km: 7,
  roadFactor: 1.3,
  /** Net savings below this are "hardly worth it". */
  worthwhileFromEur: 0.5,
} as const;

export type DetourAssumptions = typeof DETOUR_ASSUMPTIONS;

export type DetourVerdict =
  | "reference" // this is the nearest station with a price
  | "worthwhile"
  | "marginal"
  | "not-worthwhile" // cheaper, but the detour costs more than it saves
  | "not-cheaper";

export interface DetourEstimate {
  verdict: DetourVerdict;
  reference: Station;
  /** (reference price − price) × litres, in euro. */
  grossSavings: number;
  /** Extra road kilometres, there and back (estimate). */
  extraKm: number;
  /** Fuel burnt on the extra kilometres, in euro. */
  detourCost: number;
  /** grossSavings − detourCost, in euro. */
  netSavings: number;
}

/** Nearest station with a published, plausible price (needs distances). */
export function nearestPriced(stations: readonly Station[], fuel: FuelType): Station | undefined {
  let nearest: Station | undefined;
  for (const station of stations) {
    if (station.distanceKm === undefined || comparablePrice(station, fuel) === null) continue;
    if (!nearest || station.distanceKm < (nearest.distanceKm ?? Infinity)) nearest = station;
  }
  return nearest;
}

export function detourEstimate(
  station: Station,
  reference: Station | undefined,
  fuel: FuelType,
  assumptions: DetourAssumptions = DETOUR_ASSUMPTIONS,
): DetourEstimate | null {
  if (!reference) return null;
  const price = comparablePrice(station, fuel);
  const referencePrice = comparablePrice(reference, fuel);
  if (
    price === null ||
    referencePrice === null ||
    station.distanceKm === undefined ||
    reference.distanceKm === undefined
  ) {
    return null;
  }
  if (station.id === reference.id) {
    return { verdict: "reference", reference, grossSavings: 0, extraKm: 0, detourCost: 0, netSavings: 0 };
  }

  const grossSavings = (referencePrice - price) * assumptions.litres;
  const extraKm = Math.max(0, station.distanceKm - reference.distanceKm) * 2 * assumptions.roadFactor;
  const detourCost = ((extraKm * assumptions.consumptionPer100Km) / 100) * price;
  const netSavings = grossSavings - detourCost;

  let verdict: DetourVerdict;
  if (grossSavings <= 0) verdict = "not-cheaper";
  else if (netSavings >= assumptions.worthwhileFromEur) verdict = "worthwhile";
  else if (netSavings > 0) verdict = "marginal";
  else verdict = "not-worthwhile";

  return { verdict, reference, grossSavings, extraKm, detourCost, netSavings };
}
