"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { formatPriceNumber } from "@/lib/format";
import type { GeoPoint } from "@/lib/geo";
import { priceTier, type PriceRange } from "@/lib/price-tiers";
import type { FuelType, Station } from "@/lib/providers/types";
import { comparablePrice, isPlausiblePrice, priceOf } from "@/lib/stations";

export interface StationMapProps {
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
}

const VIENNA: L.LatLngTuple = [48.2082, 16.3738];
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende';

function markerIcon(text: string, tier: number | null, cheapest: boolean, selected: boolean) {
  const html =
    `<span class="price-marker" data-tier="${tier ?? "none"}" data-cheapest="${cheapest}" ` +
    `data-selected="${selected}">${cheapest ? "★ " : ""}${text}</span>`;
  return L.divIcon({ className: "price-marker-icon", html, iconSize: [0, 0], iconAnchor: [0, 0] });
}

function markerTitle(station: Station, price: number | null, cheapest: boolean) {
  const priceText =
    price === null
      ? "kein Preis gemeldet"
      : `${formatPriceNumber(price)} Euro${isPlausiblePrice(price) ? "" : " (unplausibel, vermutlich Meldefehler)"}`;
  return `${cheapest ? "Günstigste: " : ""}${station.name}, ${priceText}`;
}

function FitToResults({
  stations,
  origin,
  fitKey,
  bottomInset,
  fitIncludesOrigin,
}: Pick<StationMapProps, "stations" | "origin" | "fitKey" | "bottomInset" | "fitIncludesOrigin">) {
  const map = useMap();
  const lastOrigin = useRef<string | null>(null);
  const originLat = origin?.lat;
  const originLng = origin?.lng;

  useEffect(() => {
    const originKey = originLat === undefined ? null : `${originLat},${originLng}`;
    const originChanged = originKey !== lastOrigin.current;
    lastOrigin.current = originKey;

    if (fitKey === null) {
      // No (new) results yet: at least show the new search location.
      if (originChanged && originLat !== undefined && originLng !== undefined) {
        map.setView([originLat, originLng], Math.max(map.getZoom(), 12));
      }
      return;
    }
    const points: L.LatLngTuple[] = stations.map((s) => [s.lat, s.lng]);
    if ((fitIncludesOrigin || points.length === 0) && originLat !== undefined && originLng !== undefined) {
      points.push([originLat, originLng]);
    }
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0] as L.LatLngTuple, 14);
      return;
    }
    map.fitBounds(L.latLngBounds(points), {
      paddingTopLeft: [32, 48],
      paddingBottomRight: [32, 32 + bottomInset],
      maxZoom: 15,
    });
    // Re-fit only for new results or a new origin – not on selection or sheet changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, originLat, originLng, map]);
  return null;
}

function RevealSelected({
  station,
  bottomInset,
}: {
  station: Station | undefined;
  bottomInset: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!station) return;
    map.panInside([station.lat, station.lng], {
      paddingTopLeft: [48, 64],
      paddingBottomRight: [48, 48 + bottomInset],
    });
  }, [station, map, bottomInset]);
  return null;
}

export default function StationMap(props: StationMapProps) {
  const { stations, fuel, range, cheapestId, selectedId, onSelect, origin, radiusKm } = props;

  const markers = useMemo(
    () =>
      stations.map((station) => {
        const price = priceOf(station, fuel);
        const comparable = comparablePrice(station, fuel);
        const cheapest = station.id === cheapestId;
        const selected = station.id === selectedId;
        const text =
          price === null ? "–" : `${comparable === null ? "⚠ " : ""}${formatPriceNumber(price)}`;
        return {
          station,
          icon: markerIcon(text, priceTier(price, range), cheapest, selected),
          title: markerTitle(station, price, cheapest),
          zIndexOffset: selected ? 2000 : cheapest ? 1000 : comparable === null ? -1000 : 0,
        };
      }),
    [stations, fuel, range, cheapestId, selectedId],
  );

  const selectedStation = stations.find((s) => s.id === selectedId);

  return (
    <MapContainer
      center={origin ? [origin.lat, origin.lng] : VIENNA}
      zoom={13}
      className="h-full w-full"
      attributionControl
      zoomControl
    >
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={OSM_ATTRIBUTION} maxZoom={19} />
      {origin && radiusKm !== undefined && (
        <Circle
          center={[origin.lat, origin.lng]}
          radius={radiusKm * 1000}
          interactive={false}
          pathOptions={{ color: "#1b64be", weight: 1.5, dashArray: "6 6", fillOpacity: 0.04 }}
        />
      )}
      {origin && (
        <CircleMarker
          center={[origin.lat, origin.lng]}
          radius={7}
          interactive={false}
          pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#f59e0b", fillOpacity: 1 }}
        />
      )}
      {markers.map(({ station, icon, title, zIndexOffset }) => (
        <Marker
          key={station.id}
          position={[station.lat, station.lng]}
          icon={icon}
          title={title}
          zIndexOffset={zIndexOffset}
          keyboard
          eventHandlers={{ click: () => onSelect(station.id) }}
        />
      ))}
      <FitToResults
        stations={stations}
        origin={origin}
        fitKey={props.fitKey}
        bottomInset={props.bottomInset}
        fitIncludesOrigin={props.fitIncludesOrigin}
      />
      <RevealSelected station={selectedStation} bottomInset={props.bottomInset} />
    </MapContainer>
  );
}
