"use client";

import { useCallback, useState } from "react";
import { RADIUS_KM } from "@/lib/search-limits";
import type { FuelType } from "@/lib/providers/types";
import type { SortKey } from "@/lib/stations";

export type SearchMode = "radius" | "region";

export interface Filters {
  mode: SearchMode;
  fuel: FuelType;
  radiusKm: number;
  openOnly: boolean;
  /** Empty = all brands. */
  brands: string[];
  sortBy: SortKey;
  /** Region mode: "at-bl-9" (state) or "at-pb-901" (district); null = not chosen yet. */
  regionId: string | null;
}

export const RADIUS_OPTIONS = [2, 5, 10, 15, 25] as const;

/**
 * Fuels offered in the UI. CNG is still supported by the API but hidden on
 * user request (2026-12-03): hardly any CNG stations, results were mostly empty.
 */
export const UI_FUELS = ["super", "diesel"] as const satisfies readonly FuelType[];

export const DEFAULT_FILTERS: Filters = {
  mode: "radius",
  fuel: "super",
  radiusKm: RADIUS_KM.default,
  openOnly: false,
  brands: [],
  sortBy: "price",
  regionId: null,
};

/** Filter state. (Step 5 adds URL query + localStorage persistence here.) */
export function useFilters(initial: Filters = DEFAULT_FILTERS) {
  const [filters, setFilters] = useState<Filters>(initial);
  const update = useCallback((patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);
  const reset = useCallback(() => setFilters(DEFAULT_FILTERS), []);
  return { filters, update, reset };
}
