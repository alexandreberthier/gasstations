"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { RADIUS_OPTIONS, useFilters } from "@/hooks/useFilters";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useStationSearch } from "@/hooks/useStations";
import { FUEL_LABELS, formatClock, formatDistance } from "@/lib/format";
import type { GeocodeResult } from "@/lib/geocode";
import { resolveOrigin, type Origin } from "@/lib/origin";
import { priceRange, priceTier, type PriceRange } from "@/lib/price-tiers";
import type { FuelType, Station } from "@/lib/providers/types";
import {
  availableBrands,
  cheapestStation,
  filterStations,
  priceOf,
  sortStations,
  type SortKey,
} from "@/lib/stations";
import { BottomSheet, type SheetState } from "./BottomSheet";
import { FilterBar } from "./FilterBar";
import { LocationSearch } from "./LocationSearch";
import { OpenState } from "./OpenState";
import { PriceBadge } from "./PriceBadge";
import { PriceLegend } from "./PriceLegend";
import { StationDetail } from "./StationDetail";
import { StationList } from "./StationList";
import { LoadingList, MessagePanel, NoticeList } from "./StatusViews";

// Leaflet touches `window` on import: client-only.
const StationMap = dynamic(() => import("./StationMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-zinc-100 dark:bg-zinc-900" aria-hidden="true" />,
});

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "price", label: "Preis" },
  { value: "distance", label: "Entfernung" },
];

export function SpritpreisApp() {
  const geo = useGeolocation(true);
  const { filters, update, reset } = useFilters();
  const [manualOrigin, setManualOrigin] = useState<Origin | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailStation, setDetailStation] = useState<Station | null>(null);
  const [sheet, setSheet] = useState<SheetState>("peek");
  const [sheetHeight, setSheetHeight] = useState(0);
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const now = useCurrentMinute();

  const { origin, notice: originNotice } = resolveOrigin(geo, manualOrigin);
  const search = useStationSearch(filters, origin?.point ?? null);
  const { fuel } = filters;

  const allStations = useMemo(() => search.data?.stations ?? [], [search.data]);
  const brands = useMemo(() => availableBrands(allStations), [allStations]);
  const hasDistances = allStations.some((s) => s.distanceKm !== undefined);
  const sortBy: SortKey = hasDistances ? filters.sortBy : "price";
  const stations = useMemo(
    () =>
      sortStations(
        filterStations(allStations, { openOnly: filters.openOnly, brands: filters.brands }),
        fuel,
        sortBy,
      ),
    [allStations, filters.openOnly, filters.brands, fuel, sortBy],
  );
  const range = useMemo(() => priceRange(stations, fuel), [stations, fuel]);
  const cheapest = useMemo(() => cheapestStation(stations, fuel), [stations, fuel]);
  const selected = stations.find((s) => s.id === selectedId);
  const peekStation = selected ?? cheapest ?? stations[0];

  const searchKey = [
    filters.mode,
    origin ? `${origin.point.lat.toFixed(4)},${origin.point.lng.toFixed(4)}` : "",
    filters.mode === "radius" ? filters.radiusKm : filters.regionId,
    fuel,
    filters.openOnly,
    filters.brands.join("+"),
  ].join("|");
  const fitKey = search.isSuccess && !search.isPlaceholderData ? searchKey : null;

  const selectStation = useCallback((id: string) => {
    setSelectedId(id);
    // Mobile: a full-height list hides the map – drop to peek to show the marker.
    setSheet((s) => (s === "full" ? "peek" : s));
  }, []);
  const openDetails = useCallback(
    (id: string) => setDetailStation(stations.find((s) => s.id === id) ?? null),
    [stations],
  );
  const chooseLocation = (result: GeocodeResult) =>
    setManualOrigin({
      point: { lat: result.lat, lng: result.lng },
      label: result.label,
      source: "search",
      at: Date.now(),
    });

  const notices = [
    ...(originNotice ? [originNotice] : []),
    ...(search.data?.issues ?? []).filter((i) => i.code !== "bad-request"),
  ];
  const countLabel =
    search.isSuccess && stations.length > 0
      ? `${stations.length} Tankstelle${stations.length === 1 ? "" : "n"} · ${FUEL_LABELS[fuel]}`
      : "Tankstellen";

  const nextRadius = RADIUS_OPTIONS.find((km) => km > filters.radiusKm);

  let content;
  if (filters.mode === "radius" && !origin) {
    content = <LoadingList label="Standort wird ermittelt … Du kannst auch oben eine Adresse oder PLZ eingeben." />;
  } else if (filters.mode === "region" && !filters.regionId) {
    content = <MessagePanel title="Region wählen">Wähle oben ein Bundesland und optional einen Bezirk.</MessagePanel>;
  } else if (search.isPending) {
    content = <LoadingList />;
  } else if (search.isError) {
    content = (
      <MessagePanel
        tone="error"
        title="Preise konnten nicht geladen werden"
        action={{ label: "Erneut versuchen", onClick: () => void search.refetch() }}
      >
        {search.error.message}
      </MessagePanel>
    );
  } else if (allStations.length === 0) {
    const outside = search.data?.issues.some((i) => i.code === "outside-coverage");
    content = (
      <MessagePanel
        title={
          filters.mode === "radius"
            ? `Keine Tankstellen im Umkreis von ${filters.radiusKm} km`
            : "Keine Tankstellen in dieser Region gefunden"
        }
        action={
          filters.mode === "radius" && nextRadius && !outside
            ? { label: `Umkreis auf ${nextRadius} km erweitern`, onClick: () => update({ radiusKm: nextRadius }) }
            : undefined
        }
      >
        {outside
          ? "Die App deckt derzeit nur Österreich ab."
          : `Für ${FUEL_LABELS[fuel]} wurden hier keine Tankstellen gemeldet. Die App deckt derzeit nur Österreich ab.`}
      </MessagePanel>
    );
  } else if (stations.length === 0) {
    content = (
      <MessagePanel
        title="Keine Tankstelle passt zu den Filtern"
        action={{ label: "Filter zurücksetzen", onClick: () => update({ brands: [], openOnly: false }) }}
      >
        {allStations.length} Tankstellen sind durch „Nur geöffnete“ oder die Markenauswahl ausgeblendet.
      </MessagePanel>
    );
  } else {
    content = (
      <StationList
        stations={stations}
        fuel={fuel}
        range={range}
        cheapestId={cheapest?.id}
        selectedId={selected?.id ?? null}
        onSelect={selectStation}
        onOpenDetails={openDetails}
        now={now}
      />
    );
  }

  return (
    <div className="grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[minmax(340px,420px)_1fr]">
      {/* Header: title, location, filters (mobile: top bar; desktop: top of sidebar) */}
      <header className="relative z-20 col-start-1 row-start-1 space-y-2 border-b border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold">
            <span aria-hidden="true">⛽ </span>Spritpreis-Finder
          </h1>
          <button
            type="button"
            onClick={geo.request}
            disabled={geo.status === "requesting"}
            className="ml-auto rounded-md border border-zinc-300 px-2.5 py-1 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            <span aria-hidden="true">◎ </span>
            {geo.status === "requesting" ? "Standort wird ermittelt …" : "Mein Standort"}
          </button>
        </div>
        <LocationSearch onSelect={chooseLocation} />
        {origin && (
          <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
            {filters.mode === "radius" ? "Suche um: " : "Entfernungen ab: "}
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{origin.label}</span>
          </p>
        )}
        <FilterBar filters={filters} onChange={update} availableBrands={brands} />
      </header>

      {/* Map */}
      <div className="relative isolate col-start-1 row-start-2 md:col-start-2 md:row-span-2 md:row-start-1">
        <StationMap
          stations={stations}
          fuel={fuel}
          range={range}
          cheapestId={cheapest?.id}
          selectedId={selected?.id ?? null}
          onSelect={selectStation}
          origin={origin?.point ?? null}
          radiusKm={filters.mode === "radius" ? filters.radiusKm : undefined}
          fitIncludesOrigin={filters.mode === "radius"}
          fitKey={fitKey}
          bottomInset={isDesktop ? 0 : sheetHeight}
        />
        <div className="pointer-events-none absolute left-14 top-2 z-[1000] md:left-auto md:right-2">
          <PriceLegend />
        </div>
      </div>

      {/* Results: bottom sheet on mobile, sidebar list on desktop */}
      <BottomSheet
        state={sheet}
        onStateChange={setSheet}
        label={countLabel}
        onHeightChange={setSheetHeight}
        scrollKey={searchKey}
        className="relative z-10 col-start-1 row-start-2 self-end md:self-stretch md:border-r md:border-zinc-200 md:dark:border-zinc-800"
        peek={
          <PeekCard
            station={peekStation}
            isCheapest={peekStation !== undefined && peekStation.id === cheapest?.id}
            fuel={fuel}
            range={range}
            now={now}
            loading={search.isPending || (filters.mode === "radius" && !origin)}
            error={search.isError ? search.error.message : null}
            onOpenDetails={openDetails}
          />
        }
      >
        <section aria-labelledby="results-heading" className="flex flex-col">
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-950">
            <h2 id="results-heading" className="font-semibold">
              {countLabel}
            </h2>
            {search.data?.pricesAsOf && (
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Preise Stand: {formatClock(search.data.pricesAsOf)}
                {search.isFetching && " · wird aktualisiert …"}
              </p>
            )}
            <fieldset className="ml-auto flex items-center gap-1 text-xs" disabled={!hasDistances}>
              <legend className="sr-only">Sortierung</legend>
              <span aria-hidden="true">Sortieren:</span>
              {SORT_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="cursor-pointer rounded px-1.5 py-0.5 has-[:checked]:bg-zinc-200 has-[:checked]:font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-blue-600 dark:has-[:checked]:bg-zinc-700"
                >
                  <input
                    type="radio"
                    name="sort"
                    value={option.value}
                    checked={sortBy === option.value}
                    onChange={() => update({ sortBy: option.value })}
                    className="sr-only"
                  />
                  {option.label}
                </label>
              ))}
            </fieldset>
          </div>
          <NoticeList notices={notices} />
          <div>{content}</div>
          <footer className="space-y-1 border-t border-zinc-200 px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            <p>Entfernungen sind Luftlinie. Nicht für jede Tankstelle meldet die E-Control einen Preis – diese sind mit „kein Preis gemeldet“ markiert.</p>
            <p>
              Preisdaten:{" "}
              <a href="https://www.e-control.at/spritpreisrechner" className="underline" target="_blank" rel="noopener noreferrer">
                E-Control Spritpreisrechner
              </a>
              {" · "}
              <button type="button" onClick={reset} className="underline">
                Filter zurücksetzen
              </button>
            </p>
          </footer>
        </section>
      </BottomSheet>

      <StationDetail
        station={detailStation}
        origin={origin?.point ?? null}
        now={now}
        onClose={() => setDetailStation(null)}
      />
    </div>
  );
}

function PeekCard({
  station,
  isCheapest,
  fuel,
  range,
  now,
  loading,
  error,
  onOpenDetails,
}: {
  station: Station | undefined;
  isCheapest: boolean;
  fuel: FuelType;
  range: PriceRange | null;
  now: number | null;
  loading: boolean;
  error: string | null;
  onOpenDetails: (id: string) => void;
}) {
  if (error) return <p className="px-4 text-sm text-red-700 dark:text-red-400">{error}</p>;
  if (loading) return <p className="px-4 text-sm text-zinc-600 dark:text-zinc-400">Preise werden geladen …</p>;
  if (!station) return <p className="px-4 text-sm text-zinc-600 dark:text-zinc-400">Keine Tankstellen gefunden.</p>;
  const price = priceOf(station, fuel);
  return (
    <div className="flex items-center gap-3 px-4">
      <PriceBadge price={price} tier={priceTier(price, range)} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">
          {isCheapest && <span className="text-emerald-700 dark:text-emerald-400">★ Günstigste: </span>}
          {station.name}
        </p>
        <p className="truncate text-sm">
          {station.distanceKm !== undefined && `${formatDistance(station.distanceKm)} Luftlinie · `}
          <OpenState station={station} now={now} />
        </p>
      </div>
      <button
        type="button"
        onClick={() => onOpenDetails(station.id)}
        className="rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Details
      </button>
    </div>
  );
}
