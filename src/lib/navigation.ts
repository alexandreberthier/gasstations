import type { GeoPoint } from "@/lib/geo";

export interface RouteLink {
  id: "google" | "apple" | "osm";
  label: string;
  href: string;
}

const coords = (p: GeoPoint) => `${p.lat},${p.lng}`;

/**
 * Directions links to a destination. Google and Apple start from the device's
 * current location; OSM needs an explicit start, so without one it shows the spot.
 */
export function routeLinks(destination: GeoPoint, origin?: GeoPoint): RouteLink[] {
  const google = new URL("https://www.google.com/maps/dir/");
  google.searchParams.set("api", "1");
  google.searchParams.set("destination", coords(destination));

  const apple = new URL("https://maps.apple.com/");
  apple.searchParams.set("daddr", coords(destination));
  apple.searchParams.set("dirflg", "d");

  const osm = new URL("https://www.openstreetmap.org/");
  if (origin) {
    osm.pathname = "/directions";
    osm.searchParams.set("engine", "fossgis_osrm_car");
    osm.searchParams.set("route", `${coords(origin)};${coords(destination)}`);
  } else {
    osm.searchParams.set("mlat", String(destination.lat));
    osm.searchParams.set("mlon", String(destination.lng));
    osm.hash = `map=17/${destination.lat}/${destination.lng}`;
  }

  return [
    { id: "google", label: "Google Maps", href: google.toString() },
    { id: "apple", label: "Apple Karten", href: apple.toString() },
    { id: "osm", label: "OpenStreetMap", href: osm.toString() },
  ];
}
