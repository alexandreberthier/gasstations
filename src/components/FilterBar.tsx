"use client";

import { useId, useState } from "react";
import { RADIUS_OPTIONS, type Filters } from "@/hooks/useFilters";
import { FUEL_LABELS } from "@/lib/format";
import { FUEL_TYPES } from "@/lib/providers/types";
import { BrandFilter } from "./BrandFilter";
import { RegionPicker } from "./RegionPicker";

interface FilterBarProps {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  availableBrands: string[];
}

interface Option<T extends string> {
  value: T;
  label: string;
}

/** Radio group styled as segmented control (arrow keys work natively). */
function Segmented<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-md px-2.5 py-1 text-sm font-medium text-zinc-700 has-[:checked]:bg-white has-[:checked]:text-zinc-950 has-[:checked]:shadow has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 dark:text-zinc-300 dark:has-[:checked]:bg-zinc-950 dark:has-[:checked]:text-zinc-50"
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

const FUEL_OPTIONS = FUEL_TYPES.map((fuel) => ({ value: fuel, label: FUEL_LABELS[fuel] }));
const MODE_OPTIONS = [
  { value: "radius", label: "Umkreis" },
  { value: "region", label: "Region" },
] as const;

export function FilterBar({ filters, onChange, availableBrands }: FilterBarProps) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const activeCount = Number(filters.openOnly) + Number(filters.brands.length > 0);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          legend="Kraftstoff"
          name={`${id}-fuel`}
          value={filters.fuel}
          options={FUEL_OPTIONS}
          onChange={(fuel) => onChange({ fuel })}
        />
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`${id}-more`}
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto rounded-md border border-zinc-300 px-2.5 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-blue-600 md:hidden dark:border-zinc-700"
        >
          Filter{activeCount > 0 ? ` (${activeCount})` : ""} <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
        </button>
      </div>

      <div id={`${id}-more`} className={`${expanded ? "block" : "hidden"} space-y-2 md:block`}>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            legend="Suchmodus"
            name={`${id}-mode`}
            value={filters.mode}
            options={MODE_OPTIONS}
            onChange={(mode) => onChange({ mode })}
          />
          {filters.mode === "radius" && (
            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor={`${id}-radius`}>Umkreis</label>
              <select
                id={`${id}-radius`}
                value={filters.radiusKm}
                onChange={(event) => onChange({ radiusKm: Number(event.target.value) })}
                className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900"
              >
                {RADIUS_OPTIONS.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {filters.mode === "region" && (
          <RegionPicker regionId={filters.regionId} onChange={(regionId) => onChange({ regionId })} />
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-2 text-sm">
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
          />
        </div>
      </div>
    </div>
  );
}
