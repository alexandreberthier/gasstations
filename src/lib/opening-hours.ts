import type { OpeningHours } from "@/lib/providers/types";

export const DAY_LABELS: Record<string, string> = {
  MO: "Montag",
  DI: "Dienstag",
  MI: "Mittwoch",
  DO: "Donnerstag",
  FR: "Freitag",
  SA: "Samstag",
  SO: "Sonntag",
  FE: "Feiertag",
};

const WEEKDAY_CODES = ["SO", "MO", "DI", "MI", "DO", "FR", "SA"] as const;

export function dayLabel(code: string): string {
  return DAY_LABELS[code] ?? code;
}

/** Local weekday code for a date ("MO" … "SO"). Holidays are not detected. */
export function weekdayCode(date: Date): string {
  return WEEKDAY_CODES[date.getDay()] ?? "MO";
}

export function isClosedAllDay(hours: OpeningHours): boolean {
  return hours.from === hours.to;
}

/** "06:00–22:00", "rund um die Uhr" or "geschlossen" (domain convention, see types.ts). */
export function formatHours(hours: OpeningHours): string {
  if (isClosedAllDay(hours)) return "geschlossen";
  if (hours.from === "00:00" && hours.to === "24:00") return "rund um die Uhr";
  return `${hours.from}–${hours.to}`;
}

export function hoursForDay(
  openingHours: readonly OpeningHours[] | undefined,
  code: string,
): OpeningHours | undefined {
  return openingHours?.find((h) => h.day === code);
}
