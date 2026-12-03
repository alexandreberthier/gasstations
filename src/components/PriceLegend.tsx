import { PRICE_TIER_COUNT } from "@/lib/price-tiers";

const TIERS = Array.from({ length: PRICE_TIER_COUNT }, (_, i) => i);

/** Explains the marker colours; the price itself is always printed on the marker. */
export function PriceLegend() {
  return (
    <div className="flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-xs text-zinc-800 shadow dark:bg-zinc-900/90 dark:text-zinc-100">
      <span>günstig</span>
      <span className="flex" aria-hidden="true">
        {TIERS.map((tier) => (
          <span key={tier} className="map-swatch h-3 w-4 first:rounded-l last:rounded-r" data-tier={tier} />
        ))}
      </span>
      <span>teurer</span>
      <span className="map-swatch ml-1 inline-block h-3 w-4 rounded border border-dashed border-zinc-500" aria-hidden="true" />
      <span>kein Preis</span>
    </div>
  );
}
