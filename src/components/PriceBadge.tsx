import { formatPrice } from "@/lib/format";
import { isPlausiblePrice } from "@/lib/stations";

interface PriceBadgeProps {
  price: number | null;
  tier: number | null;
  size?: "md" | "lg";
}

/**
 * Price with its tier colour. Missing prices are spelled out, implausible
 * ones are shown as reported but marked – never guessed or corrected.
 */
export function PriceBadge({ price, tier, size = "md" }: PriceBadgeProps) {
  const sizing = size === "lg" ? "px-3 py-1.5 text-xl" : "px-2 py-1 text-base";
  if (price === null) {
    return (
      <span className="tier-swatch inline-block rounded-md px-2 py-1 text-xs font-medium leading-tight">
        Preis nicht
        <br />
        veröffentlicht
      </span>
    );
  }
  if (!isPlausiblePrice(price)) {
    return (
      <span
        className="tier-swatch inline-block rounded-md border border-dashed border-zinc-500 px-2 py-1 text-xs leading-tight"
        title="Von der Quelle so gemeldet – vermutlich ein Meldefehler"
      >
        <span className="font-semibold tabular-nums">{formatPrice(price)}</span>
        <br />
        <span aria-hidden="true">⚠ </span>unplausibel
      </span>
    );
  }
  return (
    <span
      className={`tier-swatch inline-block rounded-md font-semibold tabular-nums ${sizing}`}
      data-tier={tier ?? undefined}
    >
      {formatPrice(price)}
    </span>
  );
}
