"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_FILTERS,
  filtersFromParams,
  hasUrlState,
  locationFromParams,
  parseStoredFilters,
  serializeFilters,
  STORED_FILTERS_KEY,
  type Filters,
  type SharedLocation,
} from "@/lib/filters";

export {
  DEFAULT_FILTERS,
  RADIUS_OPTIONS,
  UI_FUELS,
  type Filters,
  type SearchMode,
  type SharedLocation,
} from "@/lib/filters";

const subscribeUrl = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};
const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readSearch = () => window.location.search;
const readStored = () => {
  try {
    return window.localStorage.getItem(STORED_FILTERS_KEY);
  } catch {
    return null; // storage disabled (privacy mode)
  }
};
const serverSnapshot = () => null;

function store(filters: Filters) {
  try {
    window.localStorage.setItem(STORED_FILTERS_KEY, serializeFilters(filters));
  } catch {
    // storage full or disabled – remembering filters is optional
  }
}

/** True when the page was opened with a searched place in the URL (shared link). */
export function urlHasSharedLocation(): boolean {
  return locationFromParams(new URLSearchParams(window.location.search)) !== null;
}

/**
 * Filter state. Start value: URL (shared link) > localStorage (last visit) >
 * defaults. Changes made by the user are remembered in localStorage; the
 * caller mirrors the state into the URL (see SpritpreisApp).
 */
export function useFilters() {
  const search = useSyncExternalStore(subscribeUrl, readSearch, serverSnapshot);
  const stored = useSyncExternalStore(subscribeStorage, readStored, serverSnapshot);
  const [own, setOwn] = useState<Filters | null>(null);

  const initial = useMemo(() => {
    if (search === null) return DEFAULT_FILTERS; // SSR / hydration
    const params = new URLSearchParams(search);
    if (hasUrlState(params)) return filtersFromParams(params);
    return parseStoredFilters(stored) ?? DEFAULT_FILTERS;
  }, [search, stored]);

  const urlLocation: SharedLocation | null = useMemo(
    () => (search === null ? null : locationFromParams(new URLSearchParams(search))),
    [search],
  );

  const filters = own ?? initial;

  const update = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...filters, ...patch };
      setOwn(next);
      store(next);
    },
    [filters],
  );

  const reset = useCallback(() => {
    setOwn(DEFAULT_FILTERS);
    store(DEFAULT_FILTERS);
  }, []);

  /** False during SSR/hydration: the URL has not been read yet, so it must not be written either. */
  const ready = search !== null;

  return { filters, update, reset, urlLocation, ready };
}
