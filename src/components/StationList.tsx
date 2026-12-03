"use client";

import { useEffect, useRef } from "react";
import { detourEstimate } from "@/lib/detour";
import { formatDistance } from "@/lib/format";
import { priceTier, type PriceRange } from "@/lib/price-tiers";
import type { FuelType, Station } from "@/lib/providers/types";
import { priceOf } from "@/lib/stations";
import { DetourNote } from "./DetourNote";
import { OpenState } from "./OpenState";
import { PriceBadge } from "./PriceBadge";

interface StationListProps {
  stations: Station[];
  fuel: FuelType;
  range: PriceRange | null;
  cheapestId: string | undefined;
  /** Nearest station with a published price – baseline for the detour estimate. */
  reference?: Station;
  /** Station shown in the detail view (highlighted on return). */
  selectedId: string | null;
  /** Row to focus and scroll to (e.g. after closing the detail view). */
  focusId: string | null;
  onOpen: (id: string) => void;
  label: string;
}

/** One tap target per station: tap opens the details and highlights it on the map. */
export function StationList({
  stations,
  fuel,
  range,
  cheapestId,
  reference,
  selectedId,
  focusId,
  onOpen,
  label,
}: StationListProps) {
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!focusId) return;
    const row = rowRefs.current.get(focusId);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [focusId]);

  return (
    <ol className="divide-y divide-zinc-100 dark:divide-zinc-800/80" aria-label={label}>
      {stations.map((station) => {
        const price = priceOf(station, fuel);
        const cheapest = station.id === cheapestId;
        const selected = station.id === selectedId;
        return (
          <li key={station.id} className="scroll-mt-24">
            <button
              type="button"
              ref={(el) => {
                if (el) rowRefs.current.set(station.id, el);
                else rowRefs.current.delete(station.id);
              }}
              onClick={() => onOpen(station.id)}
              aria-current={selected ? "true" : undefined}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 dark:hover:bg-zinc-900 ${
                selected ? "bg-amber-50 dark:bg-amber-950/40" : ""
              }`}
            >
              <span className="w-[5.75rem] shrink-0">
                <PriceBadge price={price} tier={priceTier(price, range)} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-semibold">{station.name}</span>
                  {cheapest && (
                    <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
                      <span aria-hidden="true">★ </span>Günstigste
                    </span>
                  )}
                </span>
                <span className="block truncate text-sm text-zinc-600 dark:text-zinc-400">
                  {station.distanceKm !== undefined && `${formatDistance(station.distanceKm)} · `}
                  {station.address}, {station.city}
                </span>
                <span className="block text-xs">
                  <OpenState station={station} now={null} compact />
                </span>
                <DetourNote estimate={detourEstimate(station, reference, fuel)} />
              </span>
              <span aria-hidden="true" className="text-xl text-zinc-400">
                ›
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
