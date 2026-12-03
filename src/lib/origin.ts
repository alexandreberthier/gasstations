import type { GeoPoint } from "@/lib/geo";

export type OriginSource = "gps" | "search" | "remembered" | "default";

export interface Origin {
  point: GeoPoint;
  label: string;
  source: OriginSource;
  /** ms epoch: when the user chose it / when the GPS request started. */
  at: number;
}

export interface GeoSnapshot {
  status: "pending" | "requesting" | "granted" | "denied" | "unavailable" | "error";
  position: GeoPoint | null;
  requestedAt: number | null;
}

export const DEFAULT_ORIGIN: Origin = {
  point: { lat: 48.2082, lng: 16.3738 },
  label: "Wien, Stephansplatz",
  source: "default",
  at: 0,
};

/**
 * Locations remembered on the device (localStorage, never sent anywhere):
 * - gps: shown immediately at start-up while the browser is still locating
 * - search: used only when location access is denied/unavailable
 * (A remembered search must not flash up before the current GPS position.)
 */
export interface RememberedOrigins {
  gps: Origin | null;
  search: Origin | null;
}

export const REMEMBERED_ORIGIN_KEYS = {
  gps: "spritpreis:lastGpsOrigin",
  search: "spritpreis:lastSearchOrigin",
} as const;
const REMEMBER_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Serialises an origin for localStorage. */
export function serializeOrigin(origin: Origin, now: number): string {
  return JSON.stringify({ lat: origin.point.lat, lng: origin.point.lng, label: origin.label, savedAt: now });
}

/**
 * Parses a stored value; ignores anything malformed and – when `now` is
 * given – anything older than 30 days.
 */
export function parseRememberedOrigin(raw: string | null, fallbackLabel: string, now?: number): Origin | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { lat, lng, label, savedAt } = value as Record<string, unknown>;
    if (typeof lat !== "number" || typeof lng !== "number" || typeof savedAt !== "number") return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    if (now !== undefined && now - savedAt > REMEMBER_MAX_AGE_MS) return null;
    return {
      point: { lat, lng },
      label: typeof label === "string" && label !== "Dein Standort" ? label : fallbackLabel,
      source: "remembered",
      at: 0,
    };
  } catch {
    return null;
  }
}

export interface ResolvedOrigin {
  /** null while the first location request is still running and nothing is remembered. */
  origin: Origin | null;
  notice: string | null;
}

const NO_MEMORY: RememberedOrigins = { gps: null, search: null };

/**
 * Picks the search origin: the most recently *requested* of GPS and manual
 * search wins (a slow automatic GPS fix must not override a later search).
 * While GPS is pending, the last GPS position is shown right away; without
 * location access, the last search or finally Vienna – never blocks.
 */
export function resolveOrigin(
  geo: GeoSnapshot,
  manual: Origin | null,
  remembered: RememberedOrigins = NO_MEMORY,
): ResolvedOrigin {
  const gps: Origin | null =
    geo.status === "granted" && geo.position
      ? { point: geo.position, label: "Dein Standort", source: "gps", at: geo.requestedAt ?? 0 }
      : null;

  if (manual && (!gps || manual.at >= gps.at)) return { origin: manual, notice: null };
  if (gps) return { origin: gps, notice: null };
  if (geo.status === "pending" || geo.status === "requesting") return { origin: remembered.gps, notice: null };

  const reason = geo.status === "denied" ? "Standortfreigabe abgelehnt" : "Standort nicht verfügbar";
  const fallback = remembered.search ?? remembered.gps;
  if (fallback) {
    return { origin: fallback, notice: `${reason} – es wird dein zuletzt verwendeter Ort angezeigt.` };
  }
  return {
    origin: DEFAULT_ORIGIN,
    notice: `${reason} – es wird Wien angezeigt. Gib oben eine Adresse oder PLZ ein.`,
  };
}
