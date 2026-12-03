"use client";

import { useId } from "react";

interface BrandFilterProps {
  available: string[];
  selected: string[];
  onChange: (brands: string[]) => void;
  className?: string;
}

/** Multi-select via the native popover API (light dismiss and Esc built in). */
export function BrandFilter({ available, selected, onChange, className = "" }: BrandFilterProps) {
  const id = useId();
  const popoverId = `${id}-brands`;
  // Keep selected brands visible even if the current results don't contain them.
  const options = [...new Set([...available, ...selected])];
  const summary =
    selected.length === 0 ? "Alle Marken" : selected.length === 1 ? selected[0] : `${selected.length} Marken`;

  const toggle = (brand: string) =>
    onChange(selected.includes(brand) ? selected.filter((b) => b !== brand) : [...selected, brand]);

  return (
    <>
      <button
        type="button"
        popoverTarget={popoverId}
        className={`${className} focus-visible:outline-2 focus-visible:outline-blue-600 ${
          selected.length > 0 ? "border-blue-700 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100" : ""
        }`}
      >
        <span className="text-zinc-600 dark:text-zinc-400">Marke</span>
        <span className="font-semibold">{summary}</span>
        <span aria-hidden="true">▾</span>
      </button>
      <div
        id={popoverId}
        popover="auto"
        aria-label="Marken filtern"
        className="m-auto w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-zinc-200 bg-white p-4 text-zinc-900 shadow-xl backdrop:bg-black/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <fieldset>
          <legend className="mb-2 font-semibold">Marken</legend>
          {options.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Noch keine Tankstellen geladen.</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {options.map((brand) => (
                <li key={brand}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selected.includes(brand)}
                      onChange={() => toggle(brand)}
                      className="h-4 w-4 accent-blue-700"
                    />
                    {brand}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <div className="mt-3 flex justify-between gap-2">
          <button
            type="button"
            onClick={() => onChange([])}
            disabled={selected.length === 0}
            className="rounded-md px-2 py-1 text-sm underline disabled:no-underline disabled:opacity-50"
          >
            Alle anzeigen
          </button>
          <button
            type="button"
            popoverTarget={popoverId}
            popoverTargetAction="hide"
            className="rounded-md bg-zinc-900 px-3 py-1 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Fertig
          </button>
        </div>
      </div>
    </>
  );
}
