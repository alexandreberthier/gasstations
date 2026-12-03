"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCurrentMinute } from "@/hooks/useCurrentMinute";
import { RADIUS_OPTIONS, urlHasSharedLocation, useFilters, type Filters } from "@/hooks/useFilters";
import { toSearchParams } from "@/lib/filters";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useRememberedOrigins } from "@/hooks/useRememberedOrigin";
import { useRegions, useStationSearch } from "@/hooks/useStations";
import { FUEL_LABELS, formatPrice } from "@/lib/format";
import type { GeocodeResult } from "@/lib/geocode";
import { resolveOrigin, type Origin } from "@/lib/origin";
import { nearestPriced } from "@/lib/detour";
import { priceStats } from "@/lib/price-stats";
import { priceRange } from "@/lib/price-tiers";
import type { Region, Station } from "@/lib/providers/types";
import {
  availableBrands,
  cheapestStation,
  filterStations,
  partitionByPrice,
  priceOf,
  sortStations,
  type SortKey,
} from "@/lib/stations";
import { BottomSheet, type SheetState } from "./BottomSheet";
import { FilterChips, MODE_OPTIONS, Segmented } from "./FilterBar";
import { LocationSearch } from "./LocationSearch";
import { PriceLegend } from "./PriceLegend";
import { RegionPicker } from "./RegionPicker";
import { StationDetail } from "./StationDetail";
import { StationList } from "./StationList";
import { LoadingList, MessagePanel, NoticeList } from "./StatusViews";
import { CompactStation, SummaryCard } from "./SummaryCard";
import { ChevronRightIcon, FuelPumpIcon, LocateIcon } from "./icons";

// MapLibre needs `window`/WebGL: client-only.
const StationMap = dynamic(() => import("./StationMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-zinc-100 dark:bg-zinc-900" aria-hidden="true" />,
});

const SORT_OPTIONS = [
  { value: "price", label: "Preis" },
  { value: "distance", label: "Entfernung" },
] as const satisfies readonly { value: SortKey; label: string }[];

/** Below this many published prices we suggest a larger radius (rural areas). */
const FEW_PRICES = 3;

/** Filter changes that start a new search close the detail view. */
const NEW_SEARCH_KEYS: readonly (keyof Filters)[] = ["mode", "radiusKm", "regionId"];

function regionName(regions: readonly Region[] | undefined, id: string | null): string | undefined {
  for (const state of regions ?? []) {
    if (state.id === id) return state.name;
    const district = state.children.find((d) => d.id === id);
    if (district) return district.name;
  }
  return undefined;
}

/** A shared link with a place must not be overridden by an automatic GPS fix. */
const shouldAutoLocate = () => !urlHasSharedLocation();

export function SpritpreisApp() {
  const geo = useGeolocation(shouldAutoLocate);
  const { filters, update, reset, urlLocation, ready } = useFilters();
  const [manualOrigin, setManualOrigin] = useState<Origin | null>(null);
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const [focusRequest, setFocusRequest] = useState<string | null>(null);
  const [showUnpriced, setShowUnpriced] = useState(false);
  const [sheet, setSheet] = useState<SheetState>("half");
  const [sheetHeight, setSheetHeight] = useState(0);
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  const now = useCurrentMinute();

  const { remembered, remember } = useRememberedOrigins();
  const urlOrigin = useMemo<Origin | null>(
    () => (urlLocation ? { point: urlLocation.point, label: urlLocation.label, source: "search", at: 0 } : null),
    [urlLocation],
  );
  const { origin, notice: originNotice } = resolveOrigin(geo, manualOrigin ?? urlOrigin, remembered);

  // Mirror filters (and a searched place – never the GPS position) into the URL for shareable links.
  const sharedLocation = origin?.source === "search" ? { point: origin.point, label: origin.label } : null;
  const urlQuery = toSearchParams(filters, sharedLocation).toString();
  useEffect(() => {
    if (!ready) return;
    const target = urlQuery ? `?${urlQuery}` : "";
    if (window.location.search !== target) {
      window.history.replaceState(null, "", `${window.location.pathname}${target}`);
    }
  }, [ready, urlQuery]);

  // Remember GPS / searched locations on the device for a fast next start.
  const originKey = origin ? `${origin.source}|${origin.point.lat}|${origin.point.lng}` : null;
  useEffect(() => {
    if (origin) remember(origin);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the location itself changes
  }, [originKey, remember]);
  const search = useStationSearch(filters, origin?.point ?? null);
  const regions = useRegions(filters.mode === "region");
  const { fuel } = filters;

  const allStations = useMemo(() => search.data?.stations ?? [], [search.data]);
  const brands = useMemo(() => availableBrands(allStations), [allStations]);
  const visible = useMemo(
    () => filterStations(allStations, { openOnly: filters.openOnly, brands: filters.brands }),
    [allStations, filters.openOnly, filters.brands],
  );
  const hasDistances = visible.some((s) => s.distanceKm !== undefined);
  const sortBy: SortKey = hasDistances ? filters.sortBy : "price";
  const { priced, unpriced } = useMemo(() => {
    const parts = partitionByPrice(visible, fuel);
    return { priced: sortStations(parts.priced, fuel, sortBy), unpriced: sortStations(parts.unpriced, fuel, "distance") };
  }, [visible, fuel, sortBy]);
  const range = useMemo(() => priceRange(priced, fuel), [priced, fuel]);
  const cheapest = useMemo(() => cheapestStation(priced, fuel), [priced, fuel]);
  const stats = useMemo(() => priceStats(priced, fuel), [priced, fuel]);
  const reference = useMemo(() => nearestPriced(priced, fuel), [priced, fuel]);

  const mapStations = useMemo(() => {
    if (showUnpriced) return [...priced, ...unpriced];
    const extra = selectedStation && unpriced.some((s) => s.id === selectedStation.id) ? [selectedStation] : [];
    return [...priced, ...extra];
  }, [priced, unpriced, showUnpriced, selectedStation]);

  const searchKey = [
    filters.mode,
    origin ? `${origin.point.lat.toFixed(4)},${origin.point.lng.toFixed(4)}` : "",
    filters.mode === "radius" ? filters.radiusKm : filters.regionId,
    fuel,
    filters.openOnly,
    filters.brands.join("+"),
  ].join("|");
  const fitKey = search.isSuccess && !search.isPlaceholderData ? searchKey : null;

  const scopeLabel =
    filters.mode === "radius"
      ? `im Umkreis von ${filters.radiusKm} km`
      : `in ${regionName(regions.data?.regions, filters.regionId) ?? "der Region"}`;

  /*
   * The detail view gets its own browser history entry, so the phone's back
   * button / back gesture returns to the list instead of leaving the app.
   */
  const detailInHistory = useRef(false);
  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedStation?.id ?? null;
  }, [selectedStation]);
  useEffect(() => {
    const onPopState = () => {
      if (!detailInHistory.current) return;
      detailInHistory.current = false;
      setFocusRequest(selectedIdRef.current);
      setSelectedStation(null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const leaveDetailHistory = () => {
    if (!detailInHistory.current) return;
    detailInHistory.current = false;
    window.history.back();
  };

  const openStation = useCallback(
    (id: string) => {
      const station = visible.find((s) => s.id === id);
      if (!station) return;
      if (!detailInHistory.current) {
        window.history.pushState(null, "", window.location.href);
        detailInHistory.current = true;
      }
      setSelectedStation(station);
      setSheet((s) => (s === "peek" ? "half" : s));
    },
    [visible],
  );
  const closeDetail = () => {
    leaveDetailHistory();
    setFocusRequest(selectedStation?.id ?? null);
    setSelectedStation(null);
  };
  /** A new search drops the open detail view and any pending focus return. */
  const startNewSearch = () => {
    leaveDetailHistory();
    setSelectedStation(null);
    setFocusRequest(null);
  };
  const updateFilters = (patch: Partial<Filters>) => {
    update(patch);
    if (NEW_SEARCH_KEYS.some((key) => key in patch)) startNewSearch();
  };
  const chooseLocation = (result: GeocodeResult) => {
    startNewSearch();
    setManualOrigin({ point: { lat: result.lat, lng: result.lng }, label: result.label, source: "search", at: Date.now() });
  };
  const locateMe = () => {
    startNewSearch();
    geo.request();
  };

  const notices = [
    ...(originNotice ? [originNotice] : []),
    ...(search.data?.issues ?? []).filter((i) => i.code !== "bad-request"),
  ];
  const countLabel = search.isSuccess
    ? `${priced.length} ${priced.length === 1 ? "Preis" : "Preise"}${unpriced.length > 0 ? ` · ${unpriced.length} ohne` : ""}`
    : "Tankstellen";
  const nextRadius = RADIUS_OPTIONS.find((km) => km > filters.radiusKm);
  const cheapestPrice = cheapest ? priceOf(cheapest, fuel) : null;
  const announcement =
    filters.mode === "radius" && !origin
      ? "Standort wird ermittelt."
      : search.isError
        ? `Preise konnten nicht geladen werden: ${search.error.message}`
        : search.isSuccess && !search.isPlaceholderData
          ? cheapest && cheapestPrice !== null
            ? `${priced.length} Tankstellen mit Preis gefunden. Günstigster ${FUEL_LABELS[fuel]}: ${formatPrice(cheapestPrice)} bei ${cheapest.name}.`
            : "Keine Tankstelle mit veröffentlichtem Preis gefunden."
          : "";

  let results;
  if (filters.mode === "radius" && !origin) {
    results = <LoadingList label="Standort wird ermittelt … Du kannst oben auch eine Adresse oder PLZ eingeben." />;
  } else if (filters.mode === "region" && !filters.regionId) {
    results = <MessagePanel title="Region wählen">Wähle oben ein Bundesland und optional einen Bezirk.</MessagePanel>;
  } else if (search.isPending) {
    results = <LoadingList />;
  } else if (search.isError) {
    results = (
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
    results = (
      <MessagePanel
        title={
          filters.mode === "radius"
            ? `Keine Tankstellen im Umkreis von ${filters.radiusKm} km`
            : "Keine Tankstellen in dieser Region gefunden"
        }
        action={
          filters.mode === "radius" && nextRadius && !outside
            ? { label: `Umkreis auf ${nextRadius} km erweitern`, onClick: () => updateFilters({ radiusKm: nextRadius }) }
            : undefined
        }
      >
        Die App deckt derzeit nur Österreich ab.
      </MessagePanel>
    );
  } else if (visible.length === 0) {
    results = (
      <MessagePanel
        title="Keine Tankstelle passt zu den Filtern"
        action={{ label: "Filter zurücksetzen", onClick: () => updateFilters({ brands: [], openOnly: false }) }}
      >
        {allStations.length} Tankstellen sind durch „Nur geöffnete“ oder die Markenauswahl ausgeblendet.
      </MessagePanel>
    );
  } else {
    results = (
      <>
        <SummaryCard
          cheapest={cheapest}
          reference={reference}
          stats={stats}
          fuel={fuel}
          scopeLabel={scopeLabel}
          pricesAsOf={search.data?.pricesAsOf ?? null}
          refreshing={search.isFetching}
          now={now}
          onOpenDetails={openStation}
        />
        {filters.mode === "radius" && priced.length < FEW_PRICES && nextRadius && (
          <div
            role="status"
            className="mx-3 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-zinc-100 px-3 py-2.5 text-sm text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
          >
            <span>
              Nur {priced.length === 1 ? "ein veröffentlichter Preis" : `${priced.length} veröffentlichte Preise`} im
              Umkreis von {filters.radiusKm} km.
            </span>
            <button
              type="button"
              onClick={() => updateFilters({ radiusKm: nextRadius })}
              className="min-h-10 rounded-lg bg-ink px-3 py-1.5 font-semibold text-on-ink hover:bg-ink-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              Auf {nextRadius} km erweitern
            </button>
          </div>
        )}
        {priced.length > 0 && (
          <section aria-labelledby="price-list-heading">
            <div className="sticky top-0 z-10 flex items-center gap-2 border-y border-zinc-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
              <h2 id="price-list-heading" className="font-semibold">
                Alle Preise <span className="font-normal text-zinc-600 dark:text-zinc-400">({priced.length})</span>
              </h2>
              {hasDistances && (
                <div className="ml-auto text-xs">
                  <Segmented
                    legend="Sortierung"
                    value={sortBy}
                    options={SORT_OPTIONS}
                    onChange={(value) => update({ sortBy: value })}
                  />
                </div>
              )}
            </div>
            <StationList
              stations={priced}
              fuel={fuel}
              range={range}
              cheapestId={cheapest?.id}
              selectedId={null}
              focusId={focusRequest}
              onOpen={openStation}
              label={`Tankstellen mit ${FUEL_LABELS[fuel]}-Preis`}
            />
          </section>
        )}
        {unpriced.length > 0 && (
          <section aria-label="Tankstellen ohne veröffentlichten Preis" className="border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              aria-expanded={showUnpriced}
              aria-describedby="unpriced-explainer"
              onClick={() => setShowUnpriced((v) => !v)}
              className="flex w-full items-center gap-2 px-4 pt-3 pb-1 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <ChevronRightIcon size={16} className={showUnpriced ? "rotate-90 transition-transform" : "transition-transform"} />
              {unpriced.length} weitere Tankstelle{unpriced.length === 1 ? "" : "n"} ohne veröffentlichten Preis
            </button>
            <p id="unpriced-explainer" className="px-4 pb-3 pl-9 text-xs text-zinc-600 dark:text-zinc-400">
              {unpriced.length === 1
                ? "Sie gehört nicht zu den günstigsten in ihrer Umgebung – die E-Control veröffentlicht ihren Preis deshalb nicht."
                : "Sie gehören nicht zu den günstigsten in ihrer jeweiligen Umgebung – die E-Control veröffentlicht ihre Preise deshalb nicht."}
            </p>
            {showUnpriced && (
              <StationList
                stations={unpriced}
                fuel={fuel}
                range={range}
                cheapestId={undefined}
                selectedId={null}
                focusId={focusRequest}
                onOpen={openStation}
                label="Tankstellen ohne veröffentlichten Preis"
              />
            )}
          </section>
        )}
      </>
    );
  }

  const locating = geo.status === "requesting" || geo.status === "pending";
  const locateButton = (
    <button
      type="button"
      onClick={locateMe}
      disabled={geo.status === "requesting"}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-ink px-3 text-sm font-semibold text-on-ink hover:bg-ink-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60 md:min-h-9"
    >
      <LocateIcon size={20} className={geo.status === "requesting" ? "animate-pulse" : undefined} />
      {/* Visible text is the accessible name (WCAG 2.5.3); on phones it is screen-reader only. */}
      <span className="sr-only md:not-sr-only">{geo.status === "requesting" ? "Suche Standort …" : "Mein Standort"}</span>
    </button>
  );

  return (
    <div className="grid h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[minmax(360px,420px)_1fr]">
      <header className="relative z-20 col-start-1 row-start-1 space-y-2 border-b border-zinc-200 bg-white px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 md:space-y-2.5 md:pt-3 dark:border-zinc-800 dark:bg-zinc-950">
        <a
          href="#ergebnisse"
          onClick={() => setSheet((s) => (s === "peek" ? "half" : s))}
          className="sr-only rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-on-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
        >
          Zu den Ergebnissen springen
        </a>
        {/* Desktop: title row with location button and the search mode switch */}
        <div className="hidden items-center gap-2 md:flex">
          <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <FuelPumpIcon size={18} />
            </span>
            Spritpreis-Finder
          </h1>
          <span className="ml-auto">{locateButton}</span>
        </div>
        <h1 className="sr-only md:hidden">Spritpreis-Finder</h1>
        <div className="hidden md:block">
          <Segmented
            legend="Suchmodus"
            value={filters.mode}
            options={MODE_OPTIONS}
            onChange={(mode) => updateFilters({ mode })}
            stretch
          />
        </div>
        {/* Mobile: search and location button share one row */}
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {filters.mode === "radius" ? (
              <LocationSearch onSelect={chooseLocation} currentLabel={origin?.label} />
            ) : (
              <RegionPicker regionId={filters.regionId} onChange={(regionId) => updateFilters({ regionId })} />
            )}
          </div>
          {filters.mode === "radius" && <span className="md:hidden">{locateButton}</span>}
        </div>
        <FilterChips filters={filters} onChange={updateFilters} availableBrands={brands} />
      </header>

      <div className="relative isolate col-start-1 row-start-2 md:col-start-2 md:row-span-2 md:row-start-1">
        <StationMap
          stations={mapStations}
          fuel={fuel}
          range={range}
          cheapestId={cheapest?.id}
          selectedId={selectedStation?.id ?? null}
          onSelect={openStation}
          origin={origin?.point ?? null}
          radiusKm={filters.mode === "radius" ? filters.radiusKm : undefined}
          fitIncludesOrigin={filters.mode === "radius"}
          fitKey={fitKey}
          bottomInset={isDesktop ? 0 : sheetHeight}
          dark={dark}
        />
        <div className="pointer-events-none absolute top-2 right-2 z-10 hidden sm:block">
          <PriceLegend />
        </div>
        {filters.mode === "radius" && locating && (!origin || origin.source === "remembered") && (
          <div
            role="status"
            className="pointer-events-none absolute top-12 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium whitespace-nowrap shadow md:top-3 dark:bg-zinc-900/95"
          >
            <LocateIcon size={16} className="mr-1.5 inline animate-pulse align-[-3px]" />
            Standort wird ermittelt …
          </div>
        )}
      </div>

      <BottomSheet
        state={sheet}
        onStateChange={setSheet}
        label={countLabel}
        onHeightChange={setSheetHeight}
        scrollKey={`${searchKey}|${selectedStation?.id ?? "list"}`}
        className="relative z-10 col-start-1 row-start-2 self-end md:self-stretch md:border-r md:border-zinc-200 md:dark:border-zinc-800"
        peek={
          <CompactStation
            station={selectedStation ?? cheapest}
            fuel={fuel}
            label={
              selectedStation
                ? "Ausgewählt"
                : search.isPending
                  ? "Preise werden geladen …"
                  : `Günstigster ${FUEL_LABELS[fuel]}`
            }
            onOpenDetails={openStation}
          />
        }
      >
        <div id="ergebnisse" tabIndex={-1} className="outline-none" />
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        <NoticeList notices={notices} />
        {selectedStation ? (
          <StationDetail
            station={selectedStation}
            fuel={fuel}
            reference={reference}
            origin={origin?.point ?? null}
            now={now}
            onBack={closeDetail}
          />
        ) : (
          results
        )}
        <footer className="mt-auto space-y-1 border-t border-zinc-200 px-4 py-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
          <p>
            Preisdaten:{" "}
            <a href="https://www.e-control.at/spritpreisrechner" className="underline" target="_blank" rel="noopener noreferrer">
              E-Control Spritpreisrechner
            </a>
            {" · "}Karte: OpenFreeMap, © OpenMapTiles, © OpenStreetMap-Mitwirkende
          </p>
          <p>
            <button type="button" onClick={reset} className="underline">
              Filter zurücksetzen
            </button>
          </p>
        </footer>
      </BottomSheet>
    </div>
  );
}
