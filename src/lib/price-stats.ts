import type { FuelType, Station } from "@/lib/providers/types";
import { comparablePrice } from "@/lib/stations";

/** Litres used for the "savings per tank" figure. */
export const TANK_LITRES = 50;

export interface PriceStats {
  /** Stations with a published, plausible price. */
  count: number;
  min: number;
  max: number;
  /** Mean of the published prices – biased low, as E-Control hides the expensive ones. */
  mean: number;
  /** (max − min) × TANK_LITRES, in euro. */
  savingsPerTank: number;
}

/**
 * Live statistics over the published prices of the given stations.
 * null when fewer than two prices are known (a range needs two).
 */
export function priceStats(stations: readonly Station[], fuel: FuelType): PriceStats | null {
  const prices = stations.map((s) => comparablePrice(s, fuel)).filter((p): p is number => p !== null);
  if (prices.length < 2) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const mean = prices.reduce((sum, p) => sum + p, 0) / prices.length;
  return {
    count: prices.length,
    min,
    max,
    mean,
    savingsPerTank: Math.round((max - min) * TANK_LITRES * 100) / 100,
  };
}
