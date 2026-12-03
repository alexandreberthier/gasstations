"use client";

import { useId } from "react";
import { RADIUS_OPTIONS, type Filters, type SearchMode } from "@/hooks/useFilters";
import { FUEL_LABELS } from "@/lib/format";
import { FUEL_TYPES, type FuelType } from "@/lib/providers/types";
import { BrandFilter } from "./BrandFilter";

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
            className={`${stretch ? "flex-1" : ""} cursor-pointer rounded-lg px-3 py-1.5 text-center text-sm font-semibold whitespace-nowrap text-zinc-600 has-[:checked]:bg-white has-[:checked]:text-zinc-950 has-[:checked]:shadow-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 dark:text-zinc-400 dark:has-[:checked]:bg-zinc-950 dark:has-[:checked]:text-zinc-50`}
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

const FUEL_OPTIONS: readonly Option<FuelType>[] = FUEL_TYPES.map((fuel) => ({ value: fuel, label: FUEL_LABELS[fuel] }));

const chip =
  "inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900";

interface FilterChipsProps {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  availableBrands: string[];
}

/** Fuel, radius, open-only and brand in one row (scrolls horizontally on small screens). */
export function FilterChips({ filters, onChange, availableBrands }: FilterChipsProps) {
  const id = useId();
  return (
    <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
      <Segmented legend="Kraftstoff" value={filters.fuel} options={FUEL_OPTIONS} onChange={(fuel) => onChange({ fuel })} />
      {filters.mode === "radius" && (
        <span className={`${chip} has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600`}>
          <label htmlFor={`${id}-radius`} className="text-zinc-600 dark:text-zinc-400">
            Umkreis
          </label>
          <select
            id={`${id}-radius`}
            value={filters.radiusKm}
            onChange={(event) => onChange({ radiusKm: Number(event.target.value) })}
            className="bg-transparent font-semibold focus:outline-none"
          >
            {RADIUS_OPTIONS.map((km) => (
              <option key={km} value={km}>
                {km} km
              </option>
            ))}
          </select>
        </span>
      )}
      <label
        className={`${chip} cursor-pointer has-[:checked]:border-blue-700 has-[:checked]:bg-blue-50 has-[:checked]:text-blue-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 dark:has-[:checked]:bg-blue-950 dark:has-[:checked]:text-blue-100`}
      >
        <input
          type="checkbox"
          checked={filters.openOnly}
          onChange={(event) => onChange({ openOnly: event.target.checked })}
          className="h-4 w-4 accent-blue-700"
        />
        Nur geöffnete
      </label>
      <BrandFilter
        available={availableBrands}
        selected={filters.brands}
        onChange={(brands) => onChange({ brands })}
        className={chip}
      />
    </div>
  );
}
