"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import {
  AttributionControl,
  getVersion,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { formatPriceNumber } from "@/lib/format";
import { STAR_SVG, WARNING_SVG } from "./icons";
import { destinationPoint, type GeoPoint } from "@/lib/geo";
import { priceTier, type PriceRange } from "@/lib/price-tiers";
import type { FuelType, Station } from "@/lib/providers/types";
import { comparablePrice, isPlausiblePrice, priceOf, sortStations } from "@/lib/stations";

export interface StationMapProps {
  /** Stations to draw (the caller decides whether unpriced ones are included). */
  stations: Station[];
  fuel: FuelType;
  range: PriceRange | null;
  cheapestId: string | undefined;
  selectedId: string | null;
  onSelect: (id: string) => void;
  origin: GeoPoint | null;
  /** Radius circle (radius mode only). */
  radiusKm?: number;
  /** Include the origin when fitting (radius mode); region mode fits the stations only. */
  fitIncludesOrigin: boolean;
  /** Changes whenever the map should re-fit to the results; null while results are pending. */
  fitKey: string | null;
  /** Pixels covered at the bottom (mobile bottom sheet). */
  bottomInset: number;
  dark: boolean;
}

// The bundler does not emit MapLibre's worker; scripts/copy-maplibre-worker.mjs
// copies the matching version into public/vendor.
setWorkerUrl(`/vendor/maplibre-gl-worker-${getVersion()}.mjs`);

/** German labels for MapLibre's own controls (screen readers, tooltips). */
const MAP_LOCALE: Record<string, string> = {
  "Map.Title": "Karte",
  "NavigationControl.ZoomIn": "Vergrößern",
  "NavigationControl.ZoomOut": "Verkleinern",
  "NavigationControl.ResetBearing": "Nach Norden ausrichten",
  "AttributionControl.ToggleAttribution": "Quellenangabe ein- oder ausblenden",
  "AttributionControl.MapFeedback": "Kartenfehler melden",
  "Marker.Title": "Markierung",
  "Popup.Close": "Schließen",
};

/** OpenFreeMap: free vector tiles, no key, no cookies (see AGENTS.md). */
const STYLE_URL = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;
/** Before the location is known: all of Austria (zooming in later feels natural, a jump from Vienna does not). */
const AUSTRIA_VIEW = { center: [13.35, 47.65] as [number, number], zoom: 6 };
const AUSTRIA_BOUNDS: [[number, number], [number, number]] = [
  [9.53, 46.37],
  [17.17, 49.03],
];
/** Price pins only for the cheapest few (plus the selected one) – the rest are dots. */
const PIN_COUNT = { narrow: 5, wide: 8 } as const;
/** Same ramp as --map-tier-* in globals.css (cheapest = light orange … most expensive = dark red). */
const TIER_COLORS = ["#fb923c", "#ea580c", "#dc2626", "#b91c1c", "#7f1d1d"] as const;
const NO_PRICE_COLOR = "#a1a1aa";
/** "You are here" in the familiar map blue – deliberately not the orange accent. */
const ORIGIN_COLOR = "#2563eb";
/** Radius circle: graphite on the light basemap, light grey on the dark one. */
const RADIUS_COLOR = { light: "#52525b", dark: "#a1a1aa" } as const;
const PADDING = { top: 64, left: 48, right: 48, bottom: 48 };

type Properties = Record<string, string | number | boolean>;
interface Feature<G> {
  type: "Feature";
  geometry: G;
  properties: Properties;
}
interface Collection<G> {
  type: "FeatureCollection";
  features: Feature<G>[];
}
type PointGeometry = { type: "Point"; coordinates: [number, number] };
type PolygonGeometry = { type: "Polygon"; coordinates: [number, number][][] };

const emptyCollection = <G,>(): Collection<G> => ({ type: "FeatureCollection", features: [] });

function stationsData(stations: readonly Station[], fuel: FuelType, range: PriceRange | null) {
  const collection = emptyCollection<PointGeometry>();
  collection.features = stations.map((station) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [station.lng, station.lat] },
    properties: { id: station.id, tier: priceTier(priceOf(station, fuel), range) ?? -1 },
  }));
  return collection;
}

function circleData(center: GeoPoint | null, radiusKm: number | undefined) {
  const collection = emptyCollection<PolygonGeometry>();
  if (!center || radiusKm === undefined) return collection;
  const ring = Array.from({ length: 73 }, (_, i) => {
    const p = destinationPoint(center, radiusKm, (i / 72) * 360);
    return [p.lng, p.lat] as [number, number];
  });
  collection.features = [{ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: {} }];
  return collection;
}

function originData(origin: GeoPoint | null) {
  const collection = emptyCollection<PointGeometry>();
  if (origin) {
    collection.features = [
      { type: "Feature", geometry: { type: "Point", coordinates: [origin.lng, origin.lat] }, properties: {} },
    ];
  }
  return collection;
}

interface MapData {
  stations: Collection<PointGeometry>;
  circle: Collection<PolygonGeometry>;
  origin: Collection<PointGeometry>;
}

/** OpenFreeMap styles label in English ("Vienna"); prefer German names where OSM has them. */
function localizeLabels(map: MapLibreMap) {
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== "symbol") continue;
    const field: unknown = map.getLayoutProperty(layer.id, "text-field");
    if (field && JSON.stringify(field).includes('"name')) {
      map.setLayoutProperty(layer.id, "text-field", ["coalesce", ["get", "name:de"], ["get", "name"]]);
    }
  }
}

/** (Re-)adds our sources and layers; runs on every style load (also after a style switch). */
function addOverlay(map: MapLibreMap, data: MapData, dark: boolean) {
  const radiusColor = dark ? RADIUS_COLOR.dark : RADIUS_COLOR.light;
  if (map.getSource("stations")) return;
  localizeLabels(map);
  map.addSource("radius", { type: "geojson", data: data.circle });
  map.addSource("origin", { type: "geojson", data: data.origin });
  map.addSource("stations", { type: "geojson", data: data.stations });
  map.addLayer({
    id: "radius-fill",
    type: "fill",
    source: "radius",
    paint: { "fill-color": radiusColor, "fill-opacity": 0.05 },
  });
  map.addLayer({
    id: "radius-line",
    type: "line",
    source: "radius",
    paint: { "line-color": radiusColor, "line-width": 1.5, "line-dasharray": [3, 3], "line-opacity": 0.8 },
  });
  map.addLayer({
    id: "station-dots",
    type: "circle",
    source: "stations",
    paint: {
      "circle-radius": ["case", ["<", ["get", "tier"], 0], 4.5, 7],
      "circle-color": [
        "match",
        ["get", "tier"],
        0, TIER_COLORS[0],
        1, TIER_COLORS[1],
        2, TIER_COLORS[2],
        3, TIER_COLORS[3],
        4, TIER_COLORS[4],
        NO_PRICE_COLOR,
      ],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "origin-dot",
    type: "circle",
    source: "origin",
    paint: {
      "circle-radius": 8,
      "circle-color": ORIGIN_COLOR,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 3,
    },
  });
}

function setSourceData(map: MapLibreMap | null, id: string, data: Collection<unknown>) {
  (map?.getSource(id) as GeoJSONSource | undefined)?.setData(data as Parameters<GeoJSONSource["setData"]>[0]);
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pinLabel(station: Station, price: number | null, cheapest: boolean) {
  const priceText =
    price === null
      ? "kein Preis veröffentlicht"
      : `${formatPriceNumber(price)} Euro${isPlausiblePrice(price) ? "" : " (unplausibel)"}`;
  return `${cheapest ? "Günstigste: " : ""}${station.name}, ${priceText}`;
}

/** Bottom padding that still leaves room for the map (fitBounds fails otherwise). */
function bottomPadding(map: MapLibreMap, inset: number) {
  const height = map.getContainer().clientHeight;
  return Math.max(PADDING.bottom, Math.min(inset + PADDING.bottom, height - PADDING.top - 120));
}

export default function StationMap(props: StationMapProps) {
  const { stations, fuel, range, cheapestId, selectedId, origin, radiusKm, fitKey, bottomInset, dark } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pinsRef = useRef(new Map<string, { marker: Marker; button: HTMLButtonElement }>());
  const onSelectRef = useRef(props.onSelect);
  const dataRef = useRef<MapData>({
    stations: emptyCollection(),
    circle: emptyCollection(),
    origin: emptyCollection(),
  });
  const [webgl] = useState(supportsWebGL);
  const [initial] = useState(() => ({
    center: origin ? ([origin.lng, origin.lat] as [number, number]) : AUSTRIA_VIEW.center,
    // Phones need one zoom level less to fit all of Austria.
    zoom: origin ? 12 : AUSTRIA_VIEW.zoom - (window.innerWidth < 600 ? 1 : 0),
    dark,
  }));
  const styleDarkRef = useRef(initial.dark);
  const lastOriginRef = useRef<string | null>(null);

  useEffect(() => {
    onSelectRef.current = props.onSelect;
  });

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !webgl) return;
    const map = new MapLibreMap({
      container,
      style: initial.dark ? STYLE_URL.dark : STYLE_URL.light,
      center: initial.center,
      zoom: initial.zoom,
      attributionControl: false,
      locale: MAP_LOCALE,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-left");
    // Attribution always visible – on phones at the top, as the bottom sheet covers the bottom.
    const narrow = container.clientWidth < 768;
    map.addControl(new AttributionControl({ compact: false }), narrow ? "top-right" : "bottom-right");
    map.on("style.load", () => addOverlay(map, dataRef.current, styleDarkRef.current));
    map.on("click", "station-dots", (event) => {
      const id = event.features?.[0]?.properties?.id;
      if (typeof id === "string") onSelectRef.current(id);
    });
    map.on("mouseenter", "station-dots", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "station-dots", () => (map.getCanvas().style.cursor = ""));
    map.on("error", (event) => console.warn("[map]", event.error?.message));
    mapRef.current = map;
    const pins = pinsRef.current;
    return () => {
      pins.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [webgl, initial]);

  // Light/dark basemap follows the system setting.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleDarkRef.current === dark) return;
    styleDarkRef.current = dark;
    map.setStyle(dark ? STYLE_URL.dark : STYLE_URL.light);
  }, [dark]);

  // Data layers.
  useEffect(() => {
    dataRef.current.stations = stationsData(stations, fuel, range);
    setSourceData(mapRef.current, "stations", dataRef.current.stations);
  }, [stations, fuel, range]);

  useEffect(() => {
    dataRef.current.circle = circleData(origin, radiusKm);
    dataRef.current.origin = originData(origin);
    setSourceData(mapRef.current, "radius", dataRef.current.circle);
    setSourceData(mapRef.current, "origin", dataRef.current.origin);
  }, [origin?.lat, origin?.lng, radiusKm]); // eslint-disable-line react-hooks/exhaustive-deps

  // Price pins (HTML buttons → keyboard accessible) for the cheapest + selected station.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pinCount = map.getContainer().clientWidth < 600 ? PIN_COUNT.narrow : PIN_COUNT.wide;
    const pinned = sortStations(
      stations.filter((s) => comparablePrice(s, fuel) !== null),
      fuel,
      "price",
    ).slice(0, pinCount);
    const selected = stations.find((s) => s.id === selectedId);
    if (selected && !pinned.includes(selected)) pinned.push(selected);

    const pins = pinsRef.current;
    const wanted = new Set(pinned.map((s) => s.id));
    for (const [id, pin] of pins) {
      if (!wanted.has(id)) {
        pin.marker.remove();
        pins.delete(id);
      }
    }

    for (const station of pinned) {
      const price = priceOf(station, fuel);
      const cheapest = station.id === cheapestId;
      const isSelected = station.id === selectedId;
      let pin = pins.get(station.id);
      if (!pin) {
        const element = document.createElement("div");
        element.className = "price-pin";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "price-pill";
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          onSelectRef.current(station.id);
        });
        element.append(button);
        const marker = new Marker({ element, anchor: "bottom" }).setLngLat([station.lng, station.lat]).addTo(map);
        pin = { marker, button };
        pins.set(station.id, pin);
      }
      const label = pinLabel(station, price, cheapest);
      // Static icon markup plus a formatted number only – no user-provided text.
      const icon = cheapest ? STAR_SVG : price !== null && !isPlausiblePrice(price) ? WARNING_SVG : "";
      pin.button.innerHTML = `${icon}<span>${price === null ? "–" : formatPriceNumber(price)}</span>`;
      pin.button.dataset.tier = String(priceTier(price, range) ?? "none");
      pin.button.dataset.cheapest = String(cheapest);
      pin.button.dataset.selected = String(isSelected);
      pin.button.setAttribute("aria-label", label);
      pin.button.setAttribute("aria-pressed", String(isSelected));
      pin.button.title = label;
      pin.marker.getElement().style.zIndex = isSelected ? "3" : cheapest ? "2" : "1";
    }
  }, [stations, fuel, range, cheapestId, selectedId]);

  // Fit to new results; without results, at least show a new origin.
  const originLat = origin?.lat;
  const originLng = origin?.lng;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const originKey = originLat === undefined ? null : `${originLat},${originLng}`;
    const originChanged = originKey !== lastOriginRef.current;
    lastOriginRef.current = originKey;
    const duration = prefersReducedMotion() ? 0 : 600;
    const padding = { ...PADDING, bottom: bottomPadding(map, bottomInset) };

    const bounds = new LngLatBounds();
    if (fitKey !== null) {
      for (const s of stations) bounds.extend([s.lng, s.lat]);
      if (props.fitIncludesOrigin && originLat !== undefined && originLng !== undefined) {
        bounds.extend([originLng, originLat]);
      }
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding, maxZoom: 15, duration });
    } else if (originChanged && originLat !== undefined && originLng !== undefined) {
      map.easeTo({ center: [originLng, originLat], zoom: Math.max(map.getZoom(), 12), padding, duration });
    }
    // Re-fit only for new results or a new origin – not on selection or sheet changes.
  }, [fitKey, originLat, originLng]); // eslint-disable-line react-hooks/exhaustive-deps

  // Waiting for the location: keep all of Austria in the part not covered by the bottom sheet.
  const waitingForOrigin = originLat === undefined;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !waitingForOrigin) return;
    map.fitBounds(AUSTRIA_BOUNDS, { padding: { ...PADDING, bottom: bottomPadding(map, bottomInset) }, duration: 0 });
  }, [waitingForOrigin, bottomInset]);

  // Bring the selected station into the visible part of the map.
  useEffect(() => {
    const map = mapRef.current;
    const station = stations.find((s) => s.id === selectedId);
    if (!map || !station) return;
    const point = map.project([station.lng, station.lat]);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const visible =
      point.x > PADDING.left &&
      point.x < width - PADDING.right &&
      point.y > PADDING.top &&
      point.y < height - bottomPadding(map, bottomInset);
    if (!visible) {
      map.easeTo({
        center: [station.lng, station.lat],
        padding: { ...PADDING, bottom: bottomPadding(map, bottomInset) },
        duration: prefersReducedMotion() ? 0 : 500,
      });
    }
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!webgl) {
    return (
      <div className="flex h-full items-center justify-center bg-zinc-100 p-6 text-center text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
        Die Karte kann in diesem Browser nicht angezeigt werden (WebGL fehlt). Die Liste funktioniert weiterhin.
      </div>
    );
  }
  return <div ref={containerRef} className="h-full w-full" aria-label="Karte der Tankstellen" role="region" />;
}
