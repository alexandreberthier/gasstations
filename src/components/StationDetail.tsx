"use client";

import { useEffect, useRef } from "react";
import { useStationDetail } from "@/hooks/useStations";
import { detourEstimate } from "@/lib/detour";
import { FUEL_LABELS, formatClock, formatDistance, formatPrice } from "@/lib/format";
import type { GeoPoint } from "@/lib/geo";
import { routeLinks } from "@/lib/navigation";
import { dayLabel, formatHours, weekdayCode } from "@/lib/opening-hours";
import type { FuelType, Station } from "@/lib/providers/types";
import { isPlausiblePrice, withKnownPrices } from "@/lib/stations";
import { DetourAssumptionsText, detourHeadline, detourSentence } from "./DetourNote";
import { ArrowLeftIcon, ChevronRightIcon, WarningIcon } from "./icons";
import { OpenState } from "./OpenState";
import { PriceInfo } from "./SummaryCard";

interface StationDetailProps {
  /** The station as known from the list (shown immediately). */
  station: Station;
  /** Fuel currently searched for – highlighted in the price table. */
  fuel: FuelType;
  /** Nearest station with a published price – baseline for the detour estimate. */
  reference: Station | undefined;
  origin: GeoPoint | null;
  now: number | null;
  onBack: () => void;
}

/** Detail panel inside the sidebar / bottom sheet; the map stays visible. */
export function StationDetail({ station: listStation, fuel, reference, origin, now, onBack }: StationDetailProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const detail = useStationDetail(listStation, origin);
  // Never lose a price the list already showed (E-Control answers per query point).
  const station = withKnownPrices(detail.data?.station, listStation);
  const today = now === null ? null : weekdayCode(new Date(now));
  const [primaryRoute, ...otherRoutes] = routeLinks(station, origin ?? undefined);
  // Based on the list record: its distance is from the search origin, like the reference's.
  const detour = detourEstimate(listStation, reference, fuel);
  const hasUnpublished = station.prices.some((p) => p.price === null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [listStation.id]);

  return (
    <article aria-labelledby="station-detail-title" className="space-y-5 p-4">
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-zinc-900 hover:underline focus-visible:outline-2 focus-visible:outline-brand-600 md:min-h-0 dark:text-zinc-100"
      >
        <ArrowLeftIcon size={16} />
        Zurück zur Liste
      </button>

      <header>
        <h2 id="station-detail-title" ref={headingRef} tabIndex={-1} className="text-xl font-bold outline-none">
          {station.name}
        </h2>
        <p className="text-zinc-700 dark:text-zinc-300">
          {station.address}, {station.postalCode} {station.city}
        </p>
        <p className="mt-1 text-sm">
          {station.distanceKm !== undefined && (
            <span className="text-zinc-700 dark:text-zinc-300">{formatDistance(station.distanceKm)} Luftlinie · </span>
          )}
          <OpenState station={station} now={now} />
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {primaryRoute && (
          <a
            href={primaryRoute.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-on-ink hover:bg-ink-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            Route starten<span className="sr-only"> mit {primaryRoute.label} (neuer Tab)</span>
          </a>
        )}
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          oder mit{" "}
          {otherRoutes.map((link, i) => (
            <span key={link.id}>
              {i > 0 && " · "}
              <a href={link.href} target="_blank" rel="noopener noreferrer" className="underline">
                {link.label}
              </a>
            </span>
          ))}
        </span>
      </div>

      {detour && detour.verdict !== "not-cheaper" && detour.verdict !== "reference" && (
        <details className="group rounded-xl bg-zinc-50 text-sm dark:bg-zinc-900">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-brand-600 [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon size={16} className="transition-transform group-open:rotate-90" />
            <span>
              Lohnt sich der Umweg?{" "}
              <span className="font-normal text-zinc-600 dark:text-zinc-400">{detourHeadline(detour)}</span>
            </span>
          </summary>
          <div className="px-3 pb-3">
            <p>{detourSentence(detour)}</p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              <DetourAssumptionsText />
            </p>
          </div>
        </details>
      )}

      <section aria-labelledby="detail-prices">
        <h3 id="detail-prices" className="mb-2 font-semibold">
          Preise
        </h3>
        <dl className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {station.prices.map(({ fuel: f, price }) => (
            <div
              key={f}
              className={`flex items-baseline justify-between gap-3 px-3 py-2.5 ${
                f === fuel ? "bg-zinc-100 dark:bg-zinc-800" : ""
              }`}
            >
              <dt className={f === fuel ? "font-semibold" : undefined}>{FUEL_LABELS[f]}</dt>
              <dd className="text-right">
                {price === null ? (
                  <span className="text-sm text-zinc-600 dark:text-zinc-400">nicht veröffentlicht</span>
                ) : (
                  <span className="font-semibold tabular-nums">{formatPrice(price)}</span>
                )}
                {price !== null && !isPlausiblePrice(price) && (
                  <span className="block text-xs text-zinc-600 dark:text-zinc-400">
                    <WarningIcon size={12} className="mr-1 inline align-[-1px]" />
                    unplausibel – vermutlich Meldefehler
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {hasUnpublished && (
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
            „Nicht veröffentlicht“ heißt: Die Tankstelle gehört bei diesem Kraftstoff nicht zu den günstigsten in ihrer
            Umgebung, deshalb zeigt die E-Control den Preis nicht an.
          </p>
        )}
        <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
          <span aria-live="polite">
            {detail.isPending
              ? "Weitere Kraftstoffe werden geladen …"
              : detail.isError
                ? `Weitere Preise konnten nicht geladen werden: ${detail.error.message}`
                : `Preise Stand ${formatClock(station.fetchedAt)} · Quelle: E-Control · `}
          </span>
          {!detail.isPending && !detail.isError && <PriceInfo />}
        </div>
      </section>

      <section aria-labelledby="detail-hours">
        <h3 id="detail-hours" className="mb-2 font-semibold">
          Öffnungszeiten
        </h3>
        {station.openingHours ? (
          <table className="w-full text-sm">
            <tbody>
              {station.openingHours.map((hours) => {
                const isToday = hours.day === today;
                return (
                  <tr key={hours.day} className={isToday ? "font-semibold" : undefined}>
                    <th scope="row" className="py-0.5 pr-4 text-left font-normal">
                      {dayLabel(hours.day)}
                      {isToday && <span className="font-semibold"> (heute)</span>}
                    </th>
                    <td className="py-0.5 tabular-nums">{formatHours(hours)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Keine Öffnungszeiten gemeldet.</p>
        )}
      </section>
    </article>
  );
}
