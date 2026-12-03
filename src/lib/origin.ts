import type { GeoPoint } from "@/lib/geo";

export type OriginSource = "gps" | "search" | "default";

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

export interface ResolvedOrigin {
  /** null while the first location request is still running. */
  origin: Origin | null;
  notice: string | null;
}

/**
 * Picks the search origin: the most recently *requested* of GPS and manual
 * search wins (a slow automatic GPS fix must not override a later search);
 * without either, Vienna is used – the app never blocks on location.
 */
export function resolveOrigin(geo: GeoSnapshot, manual: Origin | null): ResolvedOrigin {
  const gps: Origin | null =
    geo.status === "granted" && geo.position
      ? { point: geo.position, label: "Dein Standort", source: "gps", at: geo.requestedAt ?? 0 }
      : null;

  if (manual && (!gps || manual.at >= gps.at)) return { origin: manual, notice: null };
  if (gps) return { origin: gps, notice: null };
  if (geo.status === "pending" || geo.status === "requesting") return { origin: null, notice: null };

  const reason =
    geo.status === "denied" ? "Standortfreigabe abgelehnt" : "Standort nicht verfügbar";
  return {
    origin: DEFAULT_ORIGIN,
    notice: `${reason} – es wird Wien angezeigt. Gib oben eine Adresse oder PLZ ein.`,
  };
}
