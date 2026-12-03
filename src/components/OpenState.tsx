import { formatHours, hoursForDay, weekdayCode } from "@/lib/opening-hours";
import type { Station } from "@/lib/providers/types";

interface OpenStateProps {
  station: Station;
  /** Current time (ms epoch) for "today"; null while unknown (SSR). */
  now: number | null;
  /** Only the state, without today's hours. */
  compact?: boolean;
}

/** "Geöffnet · heute 06:00–22:00" – state as text plus symbol, not colour alone. */
export function OpenState({ station, now, compact = false }: OpenStateProps) {
  const today =
    compact || now === null ? undefined : hoursForDay(station.openingHours, weekdayCode(new Date(now)));
  const label =
    station.isOpen === true ? "Geöffnet" : station.isOpen === false ? "Geschlossen" : "Öffnungszeit unbekannt";
  const tone =
    station.isOpen === true
      ? "text-emerald-700 dark:text-emerald-400"
      : station.isOpen === false
        ? "text-red-700 dark:text-red-400"
        : "text-zinc-600 dark:text-zinc-400";
  const icon = station.isOpen === true ? "●" : station.isOpen === false ? "○" : "?";

  return (
    <span>
      <span className={`font-medium ${tone}`}>
        <span aria-hidden="true">{icon} </span>
        {label}
      </span>
      {today && <span className="text-zinc-600 dark:text-zinc-400"> · heute {formatHours(today)}</span>}
    </span>
  );
}
