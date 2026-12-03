import { describe, expect, it } from "vitest";
import { formatClock, formatDistance, formatPrice, formatPriceNumber } from "@/lib/format";
import { routeLinks } from "@/lib/navigation";
import { dayLabel, formatHours, hoursForDay, weekdayCode } from "@/lib/opening-hours";
import {
  DEFAULT_ORIGIN,
  parseRememberedOrigin,
  resolveOrigin,
  serializeOrigin,
  type GeoSnapshot,
  type Origin,
} from "@/lib/origin";
import { priceRange, priceTier } from "@/lib/price-tiers";
import { station, VIENNA } from "./helpers";

const NBSP = " ";

describe("format", () => {
  it("formats prices with 3 decimals in de-AT, euro sign after", () => {
    expect(formatPrice(1.589)).toBe(`1,589${NBSP}€`);
    expect(formatPrice(2)).toBe(`2,000${NBSP}€`);
    expect(formatPriceNumber(1.5)).toBe("1,500");
  });

  it("formats distances in m below 1 km, else km with one decimal", () => {
    expect(formatDistance(0.464)).toBe(`460${NBSP}m`);
    expect(formatDistance(0.001)).toBe(`10${NBSP}m`);
    expect(formatDistance(1.234)).toBe(`1,2${NBSP}km`);
    expect(formatDistance(22.56)).toBe(`22,6${NBSP}km`);
  });

  it("formats clock times", () => {
    expect(formatClock("2026-12-03T09:04:53.796Z", "Europe/Vienna")).toBe("10:04");
  });
});

describe("opening hours", () => {
  it("labels days", () => {
    expect(dayLabel("MO")).toBe("Montag");
    expect(dayLabel("FE")).toBe("Feiertag");
    expect(dayLabel("XX")).toBe("XX");
  });

  it("formats regular, 24 h and closed days", () => {
    expect(formatHours({ day: "MO", from: "06:00", to: "22:00" })).toBe("06:00–22:00");
    expect(formatHours({ day: "MO", from: "00:00", to: "24:00" })).toBe("rund um die Uhr");
    expect(formatHours({ day: "SO", from: "00:00", to: "00:00" })).toBe("geschlossen");
  });

  it("maps dates to weekday codes and finds the day's hours", () => {
    expect(weekdayCode(new Date(2026, 11, 3))).toBe("DO"); // Thursday
    expect(weekdayCode(new Date(2026, 11, 6))).toBe("SO");
    const hours = [
      { day: "DO", from: "06:00", to: "22:00" },
      { day: "FR", from: "06:00", to: "20:00" },
    ];
    expect(hoursForDay(hours, "FR")?.to).toBe("20:00");
    expect(hoursForDay(undefined, "FR")).toBeUndefined();
  });
});

describe("price tiers", () => {
  const list = [
    station({ prices: [{ fuel: "diesel", price: 1.5 }] }),
    station({ prices: [{ fuel: "diesel", price: 1.6 }] }),
    station({ prices: [{ fuel: "diesel", price: null }] }),
  ];

  it("computes the range over reported prices only", () => {
    expect(priceRange(list, "diesel")).toEqual({ min: 1.5, max: 1.6 });
    expect(priceRange(list, "super")).toBeNull();
  });

  it("maps cheapest to tier 0 and most expensive to tier 4", () => {
    const range = { min: 1.5, max: 1.6 };
    expect(priceTier(1.5, range)).toBe(0);
    expect(priceTier(1.539, range)).toBe(1);
    expect(priceTier(1.55, range)).toBe(2);
    expect(priceTier(1.6, range)).toBe(4);
    expect(priceTier(null, range)).toBeNull();
    expect(priceTier(1.5, null)).toBeNull();
  });

  it("puts everything in tier 0 when all prices are equal", () => {
    expect(priceTier(1.5, { min: 1.5, max: 1.5 })).toBe(0);
  });
});

describe("routeLinks", () => {
  const destination = { lat: 48.19633, lng: 16.36464 };

  it("links to Google, Apple and OSM directions", () => {
    const links = routeLinks(destination, VIENNA);
    expect(links.map((l) => l.id)).toEqual(["google", "apple", "osm"]);
    const [google, apple, osm] = links.map((l) => new URL(l.href));
    expect(google?.searchParams.get("destination")).toBe("48.19633,16.36464");
    expect(apple?.searchParams.get("daddr")).toBe("48.19633,16.36464");
    expect(osm?.pathname).toBe("/directions");
    expect(osm?.searchParams.get("route")).toBe("48.2082,16.3738;48.19633,16.36464");
  });

  it("shows the spot on OSM without an origin", () => {
    const osm = new URL(routeLinks(destination).at(-1)?.href ?? "");
    expect(osm.searchParams.get("mlat")).toBe("48.19633");
    expect(osm.hash).toBe("#map=17/48.19633/16.36464");
  });
});

describe("resolveOrigin", () => {
  const geo = (patch: Partial<GeoSnapshot>): GeoSnapshot => ({
    status: "pending",
    position: null,
    requestedAt: null,
    ...patch,
  });
  const manual: Origin = { point: { lat: 47.07, lng: 15.44 }, label: "Graz", source: "search", at: 2000 };

  it("waits while the first location request runs", () => {
    expect(resolveOrigin(geo({ status: "requesting", requestedAt: 1000 }), null)).toEqual({
      origin: null,
      notice: null,
    });
  });

  it("uses GPS when granted", () => {
    const { origin } = resolveOrigin(geo({ status: "granted", position: VIENNA, requestedAt: 1000 }), null);
    expect(origin).toMatchObject({ source: "gps", point: VIENNA, label: "Dein Standort" });
  });

  it("falls back to Vienna with a notice when denied or unavailable – never blocks", () => {
    const denied = resolveOrigin(geo({ status: "denied", requestedAt: 1000 }), null);
    expect(denied.origin).toEqual(DEFAULT_ORIGIN);
    expect(denied.notice).toMatch(/abgelehnt.*Wien/);
    expect(resolveOrigin(geo({ status: "unavailable" }), null).notice).toMatch(/nicht verfügbar/);
  });

  it("prefers a later manual search over an earlier GPS request (even if the fix arrives later)", () => {
    const g = geo({ status: "granted", position: VIENNA, requestedAt: 1000 });
    expect(resolveOrigin(g, manual).origin?.source).toBe("search");
  });

  it("prefers an explicit GPS request made after the manual search", () => {
    const g = geo({ status: "granted", position: VIENNA, requestedAt: 3000 });
    expect(resolveOrigin(g, manual).origin?.source).toBe("gps");
  });

  it("keeps the manual location when a later GPS request fails", () => {
    expect(resolveOrigin(geo({ status: "denied", requestedAt: 3000 }), manual)).toEqual({
      origin: manual,
      notice: null,
    });
  });
});

describe("remembered origins (fast start)", () => {
  const geo = (patch: Partial<GeoSnapshot>): GeoSnapshot => ({
    status: "pending",
    position: null,
    requestedAt: null,
    ...patch,
  });
  const now = Date.UTC(2026, 11, 3);
  const gpsHome: Origin = { point: { lat: 47.94, lng: 13.03 }, label: "Dein Standort", source: "gps", at: 1 };
  const searchedGraz: Origin = { point: { lat: 47.07, lng: 15.44 }, label: "8010 Graz", source: "search", at: 2 };
  const remembered = {
    gps: parseRememberedOrigin(serializeOrigin(gpsHome, now), "Dein letzter Standort", now),
    search: parseRememberedOrigin(serializeOrigin(searchedGraz, now), "Zuletzt gesuchter Ort", now),
  };

  it("round-trips through localStorage format with readable labels", () => {
    expect(remembered.gps).toEqual({ point: gpsHome.point, label: "Dein letzter Standort", source: "remembered", at: 0 });
    expect(remembered.search?.label).toBe("8010 Graz");
  });

  it("ignores malformed and expired values", () => {
    expect(parseRememberedOrigin("{oops", "x", now)).toBeNull();
    expect(parseRememberedOrigin(JSON.stringify({ lat: 99, lng: 0, savedAt: now }), "x", now)).toBeNull();
    const old = serializeOrigin(gpsHome, now - 31 * 24 * 60 * 60 * 1000);
    expect(parseRememberedOrigin(old, "x", now)).toBeNull();
    expect(parseRememberedOrigin(old, "x")).not.toBeNull(); // without `now` no age check
  });

  it("starts at the last GPS position while the browser is still locating", () => {
    expect(resolveOrigin(geo({ status: "requesting" }), null, remembered).origin).toBe(remembered.gps);
  });

  it("never shows a remembered search before the current GPS position", () => {
    const onlySearch = { gps: null, search: remembered.search };
    expect(resolveOrigin(geo({ status: "requesting" }), null, onlySearch).origin).toBeNull();
  });

  it("switches to the live GPS position as soon as it arrives", () => {
    const g = geo({ status: "granted", position: { lat: 47.95, lng: 13.04 }, requestedAt: 5 });
    expect(resolveOrigin(g, null, remembered).origin?.source).toBe("gps");
  });

  it("uses the last search, then the last GPS position, when location is denied", () => {
    expect(resolveOrigin(geo({ status: "denied" }), null, remembered).origin).toBe(remembered.search);
    expect(resolveOrigin(geo({ status: "denied" }), null, { gps: remembered.gps, search: null }).origin).toBe(
      remembered.gps,
    );
    expect(resolveOrigin(geo({ status: "denied" }), null, remembered).notice).toMatch(/zuletzt verwendeter Ort/);
  });
});
