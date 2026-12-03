"use client";

import { useId, type ReactNode } from "react";
import { detourEstimate } from "@/lib/detour";
import { FUEL_LABELS, formatClock, formatDistance, formatEuro, formatPrice, formatPriceNumber } from "@/lib/format";
import { routeLinks } from "@/lib/navigation";
import { TANK_LITRES, type PriceStats } from "@/lib/price-stats";
import type { FuelType, Station } from "@/lib/providers/types";
import { priceOf } from "@/lib/stations";
import { DetourAssumptionsText, detourSentence } from "./DetourNote";
import { OpenState } from "./OpenState";

const primaryButton =
  "inline-flex items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600";
const secondaryButton =
  "inline-flex items-center justify-center rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";

interface SummaryCardProps {
  cheapest: Station | undefined;
  /** Nearest station with a published price – baseline for "is the detour worth it?". */
  reference: Station | undefined;
  stats: PriceStats | null;
  fuel: FuelType;
  /** "im Umkreis von 5 km" / "in Steiermark" */
  scopeLabel: string;
  pricesAsOf: string | null;
  refreshing: boolean;
  now: number | null;
  onOpenDetails: (id: string) => void;
}

/** The answer first: cheapest station, then the live price overview. */
export function SummaryCard({
  cheapest,
  reference,
  stats,
  fuel,
  scopeLabel,
  pricesAsOf,
  refreshing,
  now,
  onOpenDetails,
}: SummaryCardProps) {
  const price = cheapest ? priceOf(cheapest, fuel) : null;
  const route = cheapest ? routeLinks(cheapest)[0] : undefined;
  const detour = cheapest ? detourEstimate(cheapest, reference, fuel) : null;

  return (
    <div className="space-y-3 p-3">
      <section
        aria-labelledby="summary-title"
        className="rounded-2xl bg-blue-50 p-4 text-zinc-900 dark:bg-blue-950/50 dark:text-zinc-50"
      >
        <h2 id="summary-title" className="text-xs font-semibold tracking-wide text-blue-900 uppercase dark:text-blue-200">
          Günstigster {FUEL_LABELS[fuel]} {scopeLabel}
        </h2>
        {cheapest && price !== null ? (
          <>
            <p className="mt-1 text-4xl font-bold tabular-nums">{formatPrice(price)}</p>
            <p className="mt-1 text-lg leading-snug font-semibold">{cheapest.name}</p>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              {cheapest.distanceKm !== undefined && `${formatDistance(cheapest.distanceKm)} Luftlinie · `}
              <OpenState station={cheapest} now={now} compact />
            </p>
            <div className="mt-3 flex gap-2">
              {route && (
                <a href={route.href} target="_blank" rel="noopener noreferrer" className={primaryButton}>
                  Route starten<span className="sr-only"> mit {route.label} (neuer Tab)</span>
                </a>
              )}
              <button type="button" onClick={() => onOpenDetails(cheapest.id)} className={secondaryButton}>
                Details
              </button>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm">Hier wurde für {FUEL_LABELS[fuel]} gerade kein Preis veröffentlicht.</p>
        )}
      </section>

      {detour && detour.verdict !== "not-cheaper" && (
        <section
          aria-labelledby="detour-title"
          className={`rounded-2xl border p-3 text-sm ${
            detour.verdict === "worthwhile" || detour.verdict === "reference"
              ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-50"
              : "border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          }`}
        >
          <h3 id="detour-title" className="font-semibold">
            {detour.verdict === "reference"
              ? "Kein Umweg nötig"
              : detour.verdict === "worthwhile"
                ? `Lohnt sich: ≈ ${formatEuro(detour.netSavings)} gespart`
                : detour.verdict === "marginal"
                  ? `Lohnt sich kaum: ≈ ${formatEuro(detour.netSavings)} gespart`
                  : "Der Umweg lohnt sich nicht"}
          </h3>
          <p className="mt-0.5">
            {detour.verdict === "reference"
              ? "Die günstigste ist auch die nächstgelegene Tankstelle mit veröffentlichtem Preis."
              : detourSentence(detour)}
          </p>
          {detour.verdict !== "reference" && (
            <p className="mt-1 text-xs opacity-80">
              <DetourAssumptionsText />
            </p>
          )}
        </section>
      )}

      {stats && (
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Preisspanne">
            {formatPriceNumber(stats.min)}–{formatPriceNumber(stats.max)}
          </Stat>
          <Stat label="Ø veröffentlicht">{formatPrice(stats.mean)}</Stat>
          <Stat label={`Unterschied / ${TANK_LITRES} l`}>bis {formatEuro(stats.savingsPerTank)}</Stat>
        </dl>
      )}

      <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-600 dark:text-zinc-400">
        {pricesAsOf && (
          <span>
            Preise Stand {formatClock(pricesAsOf)}
            {refreshing && " · wird aktualisiert …"}
          </span>
        )}
        <span aria-hidden="true">·</span>
        <PriceInfo />
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-zinc-100 px-2 py-2 dark:bg-zinc-900">
      <dt className="text-[11px] text-zinc-600 dark:text-zinc-400">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

/** Explains the data's limits once, instead of on every row. */
export function PriceInfo() {
  const id = useId();
  const popoverId = `${id}-price-info`;
  return (
    <>
      <button type="button" popoverTarget={popoverId} className="underline underline-offset-2">
        Warum fehlen manche Preise?
      </button>
      <div
        id={popoverId}
        popover="auto"
        aria-label="So funktionieren die Preisdaten"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-900 shadow-xl backdrop:bg-black/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <h3 className="mb-2 text-base font-semibold">So funktionieren die Preisdaten</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Die E-Control veröffentlicht je Abfrage nur die Preise der 5 günstigsten von 10 nahen Tankstellen.
            Tankstellen ohne Preis gehören also nicht zu den günstigsten in ihrer Umgebung.
          </li>
          <li>
            Preisspanne und Durchschnitt beziehen sich nur auf veröffentlichte Preise – der tatsächliche Durchschnitt
            liegt eher höher.
          </li>
          <li>Preise dürfen in Österreich nur einmal täglich um 12 Uhr erhöht werden, Senkungen jederzeit.</li>
          <li>Entfernungen sind Luftlinie.</li>
        </ul>
        <button
          type="button"
          popoverTarget={popoverId}
          popoverTargetAction="hide"
          className="mt-4 rounded-xl bg-zinc-900 px-4 py-2 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Verstanden
        </button>
      </div>
    </>
  );
}

/** One-line version for the collapsed bottom sheet. */
export function CompactStation({
  station,
  fuel,
  label,
  onOpenDetails,
}: {
  station: Station | undefined;
  fuel: FuelType;
  label: string;
  onOpenDetails: (id: string) => void;
}) {
  if (!station) return <p className="px-4 text-sm text-zinc-600 dark:text-zinc-400">{label}</p>;
  const price = priceOf(station, fuel);
  return (
    <button
      type="button"
      onClick={() => onOpenDetails(station.id)}
      className="flex w-full items-center gap-3 px-4 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold tracking-wide text-blue-900 uppercase dark:text-blue-200">
          {label}
        </span>
        <span className="block truncate font-semibold">{station.name}</span>
        {station.distanceKm !== undefined && (
          <span className="block text-sm text-zinc-600 dark:text-zinc-400">
            {formatDistance(station.distanceKm)} Luftlinie
          </span>
        )}
      </span>
      <span className="text-2xl font-bold tabular-nums">{price === null ? "–" : formatPrice(price)}</span>
      <span aria-hidden="true" className="text-xl text-zinc-400">
        ›
      </span>
    </button>
  );
}
