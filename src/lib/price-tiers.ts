import type { FuelType, Station } from "@/lib/providers/types";
import { comparablePrice, isPlausiblePrice } from "@/lib/stations";

/**
 * Price tiers for colour coding: 0 = cheapest … PRICE_TIER_COUNT-1 = most
 * expensive, equal-width buckets between the lowest and highest plausible
 * price. Colour is never the only cue – the price is always shown as text.
 */
export const PRICE_TIER_COUNT = 5;

export interface PriceRange {
  min: number;
  max: number;
}

export function priceRange(stations: readonly Station[], fuel: FuelType): PriceRange | null {
  const prices = stations.map((s) => comparablePrice(s, fuel)).filter((p): p is number => p !== null);
  if (prices.length === 0) return null;
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** null when there is no (plausible) price. */
export function priceTier(price: number | null, range: PriceRange | null): number | null {
  if (price === null || range === null || !isPlausiblePrice(price)) return null;
  const span = range.max - range.min;
  if (span < 0.0005) return 0;
  const t = (price - range.min) / span;
  return Math.min(PRICE_TIER_COUNT - 1, Math.max(0, Math.floor(t * PRICE_TIER_COUNT)));
}
