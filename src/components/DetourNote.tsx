import { DETOUR_ASSUMPTIONS, type DetourEstimate } from "@/lib/detour";
import { formatDistance, formatEuro, formatKmRounded } from "@/lib/format";

/** Full sentence explaining the estimate (also used as accessible description). */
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

/** Short verdict for list rows: "✓ Lohnt sich: ≈ 2,23 € gespart". */
export function DetourNote({ estimate }: { estimate: DetourEstimate | null }) {
  if (!estimate || estimate.verdict === "not-cheaper") return null;
  const { verdict, netSavings } = estimate;
  const text =
    verdict === "reference"
      ? "Nächste mit Preis"
      : verdict === "worthwhile"
        ? `Lohnt sich: ≈ ${formatEuro(netSavings)} gespart`
        : verdict === "marginal"
          ? `Lohnt sich kaum: ≈ ${formatEuro(netSavings)}`
          : "Umweg kostet mehr, als du sparst";
  const tone =
    verdict === "worthwhile"
      ? "text-emerald-700 dark:text-emerald-400"
      : verdict === "reference"
        ? "text-blue-800 dark:text-blue-300"
        : "text-zinc-600 dark:text-zinc-400";
  const icon = verdict === "worthwhile" ? "✓ " : verdict === "reference" ? "◎ " : "";

  return (
    <span className={`block text-xs font-medium ${tone}`} title={detourSentence(estimate)}>
      <span aria-hidden="true">{icon}</span>
      {text}
      <span className="sr-only">. {detourSentence(estimate)}</span>
    </span>
  );
}

/** Assumptions behind every estimate, shown once. */
export function DetourAssumptionsText() {
  const a = DETOUR_ASSUMPTIONS;
  return (
    <>
      Annahmen: {a.litres} l tanken, {a.consumptionPer100Km} l/100 km Verbrauch, Hin- und Rückfahrt ab deinem
      Standort, Straße ≈ {String(a.roadFactor).replace(".", ",")} × Luftlinie. Grobe Schätzung.
    </>
  );
}
