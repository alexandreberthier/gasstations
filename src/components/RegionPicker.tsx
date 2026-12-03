"use client";

import { useId } from "react";
import { useRegions } from "@/hooks/useStations";
import type { Region } from "@/lib/providers/types";

interface RegionPickerProps {
  regionId: string | null;
  onChange: (regionId: string) => void;
}

function stateOf(regions: readonly Region[], regionId: string | null): Region | undefined {
  if (!regionId) return undefined;
  return regions.find((s) => s.id === regionId || s.children.some((d) => d.id === regionId));
}

const selectClass =
  "w-full rounded-xl border border-zinc-300 bg-white px-2 py-2 text-base focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-60 md:py-1.5 md:text-sm dark:border-zinc-700 dark:bg-zinc-900";

/** State, then optionally a district within it. */
export function RegionPicker({ regionId, onChange }: RegionPickerProps) {
  const id = useId();
  const query = useRegions(true);
  const regions = query.data?.regions ?? [];
  const state = stateOf(regions, regionId);
  const districtId = state && regionId !== state.id ? regionId : "";

  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-red-700 dark:text-red-400">
        Regionen konnten nicht geladen werden: {query.error.message}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      <div>
        <label htmlFor={`${id}-state`} className="text-xs font-medium">
          Bundesland
        </label>
        <select
          id={`${id}-state`}
          className={selectClass}
          value={state?.id ?? ""}
          disabled={query.isPending}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="" disabled>
            {query.isPending ? "Wird geladen …" : "Bitte wählen"}
          </option>
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-district`} className="text-xs font-medium">
          Bezirk
        </label>
        <select
          id={`${id}-district`}
          className={selectClass}
          value={districtId ?? ""}
          disabled={!state}
          onChange={(event) => onChange(event.target.value || (state?.id ?? ""))}
        >
          <option value="">Ganzes Bundesland</option>
          {state?.children.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
