import type { FuelType } from "@/lib/providers/types";

/** UI labels per fuel type. */
export const FUEL_LABELS: Record<FuelType, string> = {
  diesel: "Diesel",
  super: "Super 95",
  cng: "CNG",
};

const NBSP = " ";

const priceNumber = new Intl.NumberFormat("de-AT", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

const kmFormat = new Intl.NumberFormat("de-AT", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const euroAmount = new Intl.NumberFormat("de-AT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Money amounts (not per-litre prices): 2.234 → "2,23 €" */
export function formatEuro(amount: number): string {
  return `${euroAmount.format(amount)}${NBSP}€`;
}

/** Whole kilometres for estimates: 11.96 → "12 km" */
export function formatKmRounded(km: number): string {
  return `${Math.max(1, Math.round(km))}${NBSP}km`;
}

/** 1.589 → "1,589" */
export function formatPriceNumber(price: number): string {
  return priceNumber.format(price);
}

/** 1.589 → "1,589 €" (AGENTS.md: always 3 decimals, de-AT, euro sign after). */
export function formatPrice(price: number): string {
  return `${formatPriceNumber(price)}${NBSP}€`;
}

/** 0.464 → "460 m", 1.234 → "1,2 km" */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)}${NBSP}m`;
  return `${kmFormat.format(km)}${NBSP}km`;
}

/** ISO timestamp → "10:04" (local time unless a time zone is given). */
export function formatClock(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("de-AT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}
