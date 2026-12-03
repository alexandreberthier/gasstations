"use client";

import { useId } from "react";
import { ChevronDownIcon } from "./icons";

interface BrandProps {
  available: string[];
  selected: string[];
  onChange: (brands: string[]) => void;
}

/** Checkbox list of brands (used in the brand popover and the mobile filter sheet). */
export function BrandCheckboxes({ available, selected, onChange }: BrandProps) {
  // Keep selected brands visible even if the current results don't contain them.
  const options = [...new Set([...available, ...selected])];
  const toggle = (brand: string) =>
    onChange(selected.includes(brand) ? selected.filter((b) => b !== brand) : [...selected, brand]);

  return (
    <fieldset>
      <legend className="mb-2 font-semibold">Marken</legend>
      {options.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Noch keine Tankstellen geladen.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {options.map((brand) => (
            <li key={brand}>
              <label className="flex min-h-11 items-center gap-2.5 text-base md:min-h-8 md:text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(brand)}
                  onChange={() => toggle(brand)}
                  className="h-5 w-5 accent-brand-700 md:h-4 md:w-4"
                />
                {brand}
              </label>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => onChange([])}
        disabled={selected.length === 0}
        className="mt-1 py-1 text-sm underline disabled:no-underline disabled:opacity-50"
      >
        Alle Marken anzeigen
      </button>
    </fieldset>
  );
}

/** Brand chip with a popover (desktop). */
export function BrandFilter({ available, selected, onChange, className = "" }: BrandProps & { className?: string }) {
  const id = useId();
  const popoverId = `${id}-brands`;
  const summary =
    selected.length === 0 ? "Alle Marken" : selected.length === 1 ? selected[0] : `${selected.length} Marken`;

  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        className={`${className} focus-visible:outline-2 focus-visible:outline-brand-600 ${
          selected.length > 0 ? "border-brand-700 bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-100" : ""
        }`}
      >
        <span className="text-zinc-600 dark:text-zinc-400">Marke</span>
        <span className="font-semibold">{summary}</span>
        <ChevronDownIcon size={14} className="text-zinc-500" />
      </button>
      <div id={popoverId} popover="auto" aria-label="Marken filtern" className="popover-sheet">
        <BrandCheckboxes available={available} selected={selected} onChange={onChange} />
        <button
          type="button"
          popoverTarget={popoverId}
          popoverTargetAction="hide"
          className="mt-4 w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-on-ink"
        >
          Fertig
        </button>
      </div>
    </>
  );
}
