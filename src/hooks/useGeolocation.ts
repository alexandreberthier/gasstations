"use client";

import { useCallback, useEffect, useState } from "react";
import type { GeoPoint } from "@/lib/geo";

export type GeolocationStatus =
  | "pending" // not asked yet (initial render, SSR)
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable" // no API, no fix, or timeout
  | "error";

export interface GeolocationState {
  status: GeolocationStatus;
  position: GeoPoint | null;
  /** When the request that produced the current state was started (ms epoch). */
  requestedAt: number | null;
}

const OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 10_000,
  maximumAge: 5 * 60 * 1000,
};

/**
 * Browser geolocation. Asks once on mount (if `auto` – or a predicate
 * evaluated at mount returns true), `request()` asks again.
 * Never blocks: callers fall back to a default location on any failure.
 * Pass a stable (module-level) predicate, not an inline function.
 */
export function useGeolocation(auto: boolean | (() => boolean) = true): GeolocationState & { request: () => void } {
  const [state, setState] = useState<GeolocationState>({
    status: "pending",
    position: null,
    requestedAt: null,
  });

  const request = useCallback(() => {
    const requestedAt = Date.now();
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setState({ status: "unavailable", position: null, requestedAt });
      return;
    }
    setState((prev) => ({ ...prev, status: "requesting", requestedAt }));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        setState({
          status: "granted",
          position: { lat: coords.latitude, lng: coords.longitude },
          requestedAt,
        }),
      (error) =>
        setState((prev) => ({
          ...prev,
          status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable",
          requestedAt,
        })),
      OPTIONS,
    );
  }, []);

  useEffect(() => {
    if (!(typeof auto === "function" ? auto() : auto)) return;
    // Defer to a task so the initial request does not set state during the effect.
    const id = setTimeout(request, 0);
    return () => clearTimeout(id);
  }, [auto, request]);

  return { ...state, request };
}
