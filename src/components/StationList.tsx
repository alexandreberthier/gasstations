"use client";

import { useEffect, useRef } from "react";
import { formatDistance } from "@/lib/format";
import { priceTier, type PriceRange } from "@/lib/price-tiers";
import type { FuelType, Station } from "@/lib/providers/types";
import { priceOf } from "@/lib/stations";
import { OpenState } from "./OpenState";
import { PriceBadge } from "./PriceBadge";

interface StationListProps {
  stations: Station[];
  fuel: FuelType;
  range: PriceRange | null;
  cheapestId: string | undefined;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDetails: (id: string) => void;
  now: number | null;
}

export function StationList(props: StationListProps) {
  const { stations, selectedId } = props;
  const itemRefs = useRef(new Map<string, HTMLLIElement>());

  useEffect(() => {
    if (!selectedId) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    itemRefs.current.get(selectedId)?.scrollIntoView({
      block: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [selectedId]);

  return (
    <ol className="divide-y divide-zinc-200 dark:divide-zinc-800" aria-label="Tankstellen">
      {stations.map((station, index) => (
        <li
          key={station.id}
          // keep scrolled-to items clear of the sticky list header
          className="scroll-mt-24"
          ref={(el) => {
            if (el) itemRefs.current.set(station.id, el);
            else itemRefs.current.delete(station.id);
          }}
        >
          <StationListItem {...props} station={station} rank={index + 1} />
        </li>
      ))}
    </ol>
  );
}

interface ItemProps extends StationListProps {
  station: Station;
  rank: number;
}

function StationListItem({
  station,
  fuel,
  range,
  cheapestId,
  selectedId,
  onSelect,
  onOpenDetails,
  now,
}: ItemProps) {
  const price = priceOf(station, fuel);
  const selected = station.id === selectedId;
  const cheapest = station.id === cheapestId;
  const headingId = `station-${station.id}`;

  return (
    <article
      aria-labelledby={headingId}
      className={`flex items-stretch gap-2 px-3 py-2 transition-colors ${
        selected ? "bg-amber-50 ring-2 ring-inset ring-amber-500 dark:bg-amber-950/40" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(station.id)}
        aria-pressed={selected}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-md p-1 text-left hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:hover:bg-zinc-900"
      >
        <span className="w-[5.5rem] shrink-0 pt-0.5">
          <PriceBadge price={price} tier={priceTier(price, range)} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2">
            <span id={headingId} className="truncate font-semibold">
              {station.name}
            </span>
            {cheapest && (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
                <span aria-hidden="true">★ </span>Günstigste
              </span>
            )}
          </span>
          <span className="block truncate text-sm text-zinc-700 dark:text-zinc-300">
            {station.address}, {station.postalCode} {station.city}
          </span>
          <span className="mt-0.5 block text-sm">
            {station.distanceKm !== undefined && (
              <span className="text-zinc-700 dark:text-zinc-300">
                {formatDistance(station.distanceKm)} Luftlinie ·{" "}
              </span>
            )}
            <OpenState station={station} now={now} />
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpenDetails(station.id)}
        className="self-center rounded-md border border-zinc-300 px-2.5 py-1.5 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:hover:bg-zinc-800"
      >
        Details<span className="sr-only"> zu {station.name}</span>
      </button>
    </article>
  );
}
