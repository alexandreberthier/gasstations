"use client";

import { useEffect, useRef } from "react";
import { useStationDetail } from "@/hooks/useStations";
import { FUEL_LABELS, formatClock, formatDistance, formatPrice } from "@/lib/format";
import type { GeoPoint } from "@/lib/geo";
import { routeLinks } from "@/lib/navigation";
import { dayLabel, formatHours, weekdayCode } from "@/lib/opening-hours";
import type { Station } from "@/lib/providers/types";
import { isPlausiblePrice } from "@/lib/stations";
import { OpenState } from "./OpenState";

interface StationDetailProps {
  station: Station | null;
  origin: GeoPoint | null;
  now: number | null;
  onClose: () => void;
}

/** Modal detail view (native <dialog>: focus trap, Esc and focus return built in). */
export function StationDetail({ station, origin, now, onClose }: StationDetailProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (station && !dialog.open) dialog.showModal();
    if (!station && dialog.open) dialog.close();
  }, [station]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="station-detail-title"
      onClose={onClose}
      onClick={(event) => {
        // Click on the backdrop (outside the content box) closes the dialog.
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
      className="m-0 h-full max-h-none w-full max-w-none bg-white p-0 text-zinc-900 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl dark:bg-zinc-950 dark:text-zinc-100"
    >
      {station && <DetailContent station={station} origin={origin} now={now} onClose={() => dialogRef.current?.close()} />}
    </dialog>
  );
}

function DetailContent({
  station: listStation,
  origin,
  now,
  onClose,
}: {
  station: Station;
  origin: GeoPoint | null;
  now: number | null;
  onClose: () => void;
}) {
  const detail = useStationDetail(listStation, origin);
  // Show what the list already knows immediately; replace with full data when loaded.
  const station = detail.data?.station ?? listStation;
  const today = now === null ? null : weekdayCode(new Date(now));
  const links = routeLinks(station, origin ?? undefined);

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
        <div className="min-w-0 flex-1">
          <h2 id="station-detail-title" className="text-lg font-semibold">
            {station.name}
          </h2>
          {station.brand && <p className="text-sm text-zinc-600 dark:text-zinc-400">Marke: {station.brand}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md px-2 py-1 text-2xl leading-none hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-zinc-800"
          aria-label="Details schließen"
        >
          ×
        </button>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <section aria-labelledby="detail-address">
          <h3 id="detail-address" className="sr-only">
            Adresse
          </h3>
          <p>
            {station.address}
            <br />
            {station.postalCode} {station.city}
          </p>
          <p className="mt-1 text-sm">
            {station.distanceKm !== undefined && (
              <span className="text-zinc-700 dark:text-zinc-300">{formatDistance(station.distanceKm)} Luftlinie · </span>
            )}
            <OpenState station={station} now={now} />
          </p>
        </section>

        <section aria-labelledby="detail-prices">
          <h3 id="detail-prices" className="mb-2 font-semibold">
            Preise
          </h3>
          <dl className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {station.prices.map(({ fuel, price }) => (
              <div key={fuel} className="flex items-baseline justify-between px-3 py-2">
                <dt>{FUEL_LABELS[fuel]}</dt>
                <dd className={price === null ? "text-sm text-zinc-600 dark:text-zinc-400" : "font-semibold tabular-nums"}>
                  {price === null ? "kein Preis gemeldet" : formatPrice(price)}
                  {price !== null && !isPlausiblePrice(price) && (
                    <span className="block text-xs font-normal text-zinc-600 dark:text-zinc-400">
                      <span aria-hidden="true">⚠ </span>unplausibel – vermutlich Meldefehler
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400" aria-live="polite">
            {detail.isPending
              ? "Weitere Kraftstoffe werden geladen …"
              : detail.isError
                ? `Weitere Preise konnten nicht geladen werden: ${detail.error.message}`
                : `Preise Stand: ${formatClock(station.fetchedAt)} · Quelle: E-Control`}
          </p>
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

        <section aria-labelledby="detail-route">
          <h3 id="detail-route" className="mb-2 font-semibold">
            Route starten
          </h3>
          <ul className="flex flex-wrap gap-2">
            {links.map((link) => (
              <li key={link.id}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {link.label}
                  <span className="sr-only"> (öffnet in neuem Tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
