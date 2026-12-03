"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  parseRememberedOrigin,
  REMEMBERED_ORIGIN_KEYS,
  serializeOrigin,
  type Origin,
  type RememberedOrigins,
} from "@/lib/origin";

/** Raw stored value, or null when missing, unreadable or expired (checked outside render). */
function readFresh(key: string): string | null {
  try {
    const raw = window.localStorage.getItem(key);
    return parseRememberedOrigin(raw, "", Date.now()) ? raw : null;
  } catch {
    return null; // storage disabled (privacy mode)
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};
const readGps = () => readFresh(REMEMBERED_ORIGIN_KEYS.gps);
const readSearch = () => readFresh(REMEMBERED_ORIGIN_KEYS.search);
const serverSnapshot = () => null;

/**
 * Last GPS position / last searched place from localStorage, so the app can
 * start immediately instead of waiting for the browser. null during SSR.
 */
export function useRememberedOrigins(): {
  remembered: RememberedOrigins;
  remember: (origin: Origin) => void;
} {
  const rawGps = useSyncExternalStore(subscribe, readGps, serverSnapshot);
  const rawSearch = useSyncExternalStore(subscribe, readSearch, serverSnapshot);
  const remembered = useMemo(
    () => ({
      gps: parseRememberedOrigin(rawGps, "Dein letzter Standort"),
      search: parseRememberedOrigin(rawSearch, "Zuletzt gesuchter Ort"),
    }),
    [rawGps, rawSearch],
  );

  const remember = useCallback((origin: Origin) => {
    if (origin.source !== "gps" && origin.source !== "search") return;
    try {
      window.localStorage.setItem(REMEMBERED_ORIGIN_KEYS[origin.source], serializeOrigin(origin, Date.now()));
    } catch {
      // storage full or disabled – remembering is optional
    }
  }, []);

  return { remembered, remember };
}
