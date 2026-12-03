"use client";

import { useId } from "react";
import { DETOUR_ASSUMPTIONS, type DetourEstimate } from "@/lib/detour";
import { formatDistance, formatEuro, formatKmRounded } from "@/lib/format";

/** Full sentence explaining the estimate. */
export function detourSentence(estimate: DetourEstimate): string {
  const { reference, grossSavings, extraKm, detourCost, netSavings } = estimate;
  const refText = `${reference.name}${reference.distanceKm !== undefined ? ` (${formatDistance(reference.distanceKm)})` : ""}`;
  if (estimate.verdict === "reference") return "Nächste Tankstelle mit Preis – kein Umweg nötig.";
  if (estimate.verdict === "not-cheaper") return `Nicht günstiger als die nächste Tankstelle mit Preis, ${refText}.`;
  const base =
    `Gegenüber ${refText}: ${formatEuro(grossSavings)} günstiger bei ${DETOUR_ASSUMPTIONS.litres} l, ` +
    `der Umweg (ca. ${formatKmRounded(extraKm)} hin und zurück) kostet ≈ ${formatEuro(detourCost)}`;
  return netSavings > 0 ? `${base} → ≈ ${formatEuro(netSavings)} gespart.` : `${base} → lohnt sich nicht.`;
}

/** Short headline: "Lohnt sich: ≈ 2,23 € gespart". */
export function detourHeadline(estimate: DetourEstimate): string {
  switch (estimate.verdict) {
    case "reference":
      return "Kein Umweg nötig";
    case "worthwhile":
      return `Lohnt sich: ≈ ${formatEuro(estimate.netSavings)} gespart`;
    case "marginal":
      return `Lohnt sich kaum: ≈ ${formatEuro(estimate.netSavings)}`;
    case "not-worthwhile":
      return "Der Umweg lohnt sich nicht";
    case "not-cheaper":
      return "Nicht günstiger als die nächste";
  }
}

/** Assumptions behind every estimate. */
export function DetourAssumptionsText() {
  const a = DETOUR_ASSUMPTIONS;
  return (
    <>
      Annahmen: {a.litres} l tanken, {a.consumptionPer100Km} l/100 km Verbrauch, Hin- und Rückfahrt ab deinem
      Standort, Straße ≈ {String(a.roadFactor).replace(".", ",")} × Luftlinie. Grobe Schätzung.
    </>
  );
}

/**
 * Unobtrusive "ⓘ Lohnt sich der Weg?" link; the explanation opens on demand
 * (native popover – works with tap, keyboard and Esc).
 */
export function DetourInfo({ estimate }: { estimate: DetourEstimate | null }) {
  const id = useId();
  if (!estimate || estimate.verdict === "reference" || estimate.verdict === "not-cheaper") return null;
  const popoverId = `${id}-detour`;
  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        className="inline-flex items-center gap-1 text-sm text-zinc-600 underline decoration-dotted underline-offset-2 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <span aria-hidden="true">ⓘ</span> Lohnt sich der Weg?
      </button>
      <div
        id={popoverId}
        popover="auto"
        aria-label="Lohnt sich der Weg?"
        className="popover-sheet text-sm"
      >
        <p className="text-base font-semibold">{detourHeadline(estimate)}</p>
        <p className="mt-1">{detourSentence(estimate)}</p>
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
          <DetourAssumptionsText />
        </p>
        <button
          type="button"
          popoverTarget={popoverId}
          popoverTargetAction="hide"
          className="mt-4 w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Schließen
        </button>
      </div>
    </>
  );
}
