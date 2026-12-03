import { z } from "zod";
import { cached, TTL } from "@/lib/cache";
import { fetchJson, UpstreamError } from "@/lib/http";
import { lookupPostalCode } from "@/lib/providers/econtrol";
import { issue } from "@/lib/providers/issues";
import type { Issue } from "@/lib/providers/types";

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
  kind: "postal-code" | "address";
}

export interface GeocodeOutcome {
  results: GeocodeResult[];
  issues: Issue[];
}

export const POSTAL_CODE_PATTERN = /^\d{4}$/;

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
/** Nominatim usage policy: max. 1 request per second. */
export const NOMINATIM_MIN_INTERVAL_MS = 1000;
/** Requests that would have to wait longer than this are rejected instead of queued. */
const NOMINATIM_MAX_WAIT_MS = 3000;
const DEFAULT_USER_AGENT = "Spritpreis-Finder/0.1";

const nominatimResponseSchema = z.array(
  z.object({
    lat: z.coerce.number(),
    lon: z.coerce.number(),
    display_name: z.string(),
  }),
);

class RateLimitedError extends Error {}

const limiter = globalThis as typeof globalThis & { __nominatimNextSlot?: number };

/**
 * Reserves the next free Nominatim slot. Returns the wait time in ms, or null
 * when the queue is too long (caller should report "rate-limited").
 */
export function reserveNominatimSlot(now: number = Date.now()): number | null {
  const nextSlot = Math.max(now, limiter.__nominatimNextSlot ?? 0);
  const wait = nextSlot - now;
  if (wait > NOMINATIM_MAX_WAIT_MS) return null;
  limiter.__nominatimNextSlot = nextSlot + NOMINATIM_MIN_INTERVAL_MS;
  return wait;
}

export function resetNominatimLimiter(): void {
  limiter.__nominatimNextSlot = undefined;
}

let warnedAboutUserAgent = false;

function nominatimUserAgent(): string {
  const configured = process.env.NOMINATIM_USER_AGENT?.trim();
  if (configured) return configured;
  if (!warnedAboutUserAgent) {
    warnedAboutUserAgent = true;
    console.warn(
      "[geocode] NOMINATIM_USER_AGENT is not set – using a generic User-Agent. Set it in .env.local.",
    );
  }
  return DEFAULT_USER_AGENT;
}

async function searchNominatim(query: string): Promise<GeocodeOutcome> {
  const key = `nominatim:${query.toLowerCase()}`;
  try {
    const results = await cached(key, TTL.masterData, async () => {
      const wait = reserveNominatimSlot();
      if (wait === null) throw new RateLimitedError();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));

      const params = new URLSearchParams({
        q: query,
        format: "jsonv2",
        limit: "5",
        countrycodes: "at,de",
        "accept-language": "de",
      });
      const raw = await fetchJson(`${NOMINATIM_URL}?${params}`, {
        headers: { "User-Agent": nominatimUserAgent() },
      });
      const parsed = nominatimResponseSchema.safeParse(raw);
      if (!parsed.success) {
        // Never log the query itself – it may be a private address.
        console.warn(`[geocode] unexpected Nominatim response shape (${parsed.error.issues.length} issues)`);
        throw new UpstreamError("parse");
      }
      return parsed.data.map(
        (r): GeocodeResult => ({ label: r.display_name, lat: r.lat, lng: r.lon, kind: "address" }),
      );
    });
    return { results, issues: [] };
  } catch (error) {
    if (error instanceof RateLimitedError) return { results: [], issues: [issue("rate-limited")] };
    if (error instanceof UpstreamError) {
      console.warn(`[geocode] Nominatim request failed: ${error.message}`);
      return {
        results: [],
        issues: [
          issue(
            error.kind === "parse" ? "upstream-invalid" : "upstream-unavailable",
            "Die Adresssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.",
          ),
        ],
      };
    }
    console.error("[geocode] unexpected error", error);
    return { results: [], issues: [issue("upstream-unavailable")] };
  }
}

/** 4-digit input → Austrian postal code via E-Control; anything else → Nominatim. */
export async function geocode(input: string): Promise<GeocodeOutcome> {
  const query = input.trim().replace(/\s+/g, " ");
  if (POSTAL_CODE_PATTERN.test(query)) {
    const { places, issues } = await lookupPostalCode(query);
    return {
      results: places.map((p) => ({
        label: `${p.postalCode} ${p.name} (${p.district})`,
        lat: p.lat,
        lng: p.lng,
        kind: "postal-code",
      })),
      issues,
    };
  }
  return searchNominatim(query);
}
