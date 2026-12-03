"use client";

import { useId } from "react";
import { RADIUS_OPTIONS, UI_FUELS, type Filters, type SearchMode } from "@/hooks/useFilters";
import { FUEL_LABELS } from "@/lib/format";
import type { FuelType } from "@/lib/providers/types";
import { BrandCheckboxes, BrandFilter } from "./BrandFilter";

interface Option<T extends string> {
  value: T;
  label: string;
}

/** Radio group styled as a segmented control (arrow keys work natively). */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  stretch = false,
}: {
  legend: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  stretch?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={stretch ? "w-full" : "shrink-0"}>
      <legend className="sr-only">{legend}</legend>
      <div className={`${stretch ? "flex" : "inline-flex"} rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800`}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`${stretch ? "flex-1" : ""} cursor-pointer rounded-lg px-2.5 py-1.5 md:px-3 text-center text-sm font-semibold whitespace-nowrap text-zinc-600 has-[:checked]:bg-white has-[:checked]:text-zinc-950 has-[:checked]:shadow-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600 dark:text-zinc-400 dark:has-[:checked]:bg-zinc-950 dark:has-[:checked]:text-zinc-50`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const MODE_OPTIONS: readonly Option<SearchMode>[] = [
  { value: "radius", label: "In der Nähe" },
  { value: "region", label: "Nach Region" },
];

const FUEL_OPTIONS: readonly Option<FuelType>[] = UI_FUELS.map((fuel) => ({ value: fuel, label: FUEL_LABELS[fuel] }));

/** Chip look without a display value, so callers can choose (e.g. hidden md:inline-flex). */
const chipLook =
  "min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900";
const chip = `inline-flex ${chipLook}`;

interface FilterChipsProps {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  availableBrands: string[];
}

/**
 * Fuel and radius always visible. Desktop: open-only and brand as chips (wrapping,
 * never cut off). Mobile: those plus the search mode live in one "Filter" sheet,
 * so the header stays a single compact row.
 */
export function FilterChips({ filters, onChange, availableBrands }: FilterChipsProps) {
  const id = useId();
  const sheetId = `${id}-filters`;
  const activeCount =
    Number(filters.openOnly) + Number(filters.brands.length > 0) + Number(filters.mode === "region");

  return (
    <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
      <Segmented legend="Kraftstoff" value={filters.fuel} options={FUEL_OPTIONS} onChange={(fuel) => onChange({ fuel })} />
      {filters.mode === "radius" && (
        <span className={`${chip} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600`}>
          <label htmlFor={`${id}-radius`} className="sr-only text-zinc-600 md:not-sr-only dark:text-zinc-400">
            Umkreis
          </label>
          {/* text-base on phones: iOS zooms into form fields below 16px */}
          <select
            id={`${id}-radius`}
            value={filters.radiusKm}
            onChange={(event) => onChange({ radiusKm: Number(event.target.value) })}
            className="bg-transparent text-base font-semibold focus:outline-none md:text-sm"
          >
            {RADIUS_OPTIONS.map((km) => (
              <option key={km} value={km}>
                {km} km
              </option>
            ))}
          </select>
        </span>
      )}

      {/* Desktop chips */}
      <label
        className={`${chipLook} hidden cursor-pointer has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600 md:inline-flex dark:has-[:checked]:bg-brand-950 dark:has-[:checked]:text-brand-100`}
      >
        <input
          type="checkbox"
          checked={filters.openOnly}
          onChange={(event) => onChange({ openOnly: event.target.checked })}
          className="h-4 w-4 accent-brand-700"
        />
        Nur geöffnete
      </label>
      <span className="hidden md:contents">
        <BrandFilter
          available={availableBrands}
          selected={filters.brands}
          onChange={(brands) => onChange({ brands })}
          className={chip}
        />
      </span>

      {/* Mobile: one button for the rest */}
      <button
        type="button"
        popoverTarget={sheetId}
        className={`${chip} focus-visible:outline-2 focus-visible:outline-brand-600 md:hidden ${
          activeCount > 0 ? "border-brand-700 bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-100" : ""
        }`}
      >
        Filter{activeCount > 0 ? ` (${activeCount})` : ""} <span aria-hidden="true">▾</span>
      </button>
      <div id={sheetId} popover="auto" aria-label="Filter" className="popover-sheet space-y-4 md:hidden">
        <h2 className="text-lg font-semibold">Filter</h2>
        <Segmented
          legend="Suchmodus"
          value={filters.mode}
          options={MODE_OPTIONS}
          onChange={(mode) => onChange({ mode })}
          stretch
        />
        <label className="flex min-h-11 items-center gap-3 text-base">
          <input
            type="checkbox"
            checked={filters.openOnly}
            onChange={(event) => onChange({ openOnly: event.target.checked })}
            className="h-5 w-5 accent-brand-700"
          />
          Nur geöffnete Tankstellen
        </label>
        <BrandCheckboxes available={availableBrands} selected={filters.brands} onChange={(brands) => onChange({ brands })} />
        <button
          type="button"
          popoverTarget={sheetId}
          popoverTargetAction="hide"
          className="w-full rounded-xl bg-brand-700 px-4 py-3 text-base font-semibold text-white"
        >
          Fertig
        </button>
      </div>
    </div>
  );
}
