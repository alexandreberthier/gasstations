"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { MIN_GEOCODE_QUERY_LENGTH, useGeocode } from "@/hooks/useStations";
import type { GeocodeResult } from "@/lib/geocode";
import { PinIcon } from "./icons";

/** AGENTS.md: debounce >= 500 ms in the client (Nominatim allows 1 request/s). */
const DEBOUNCE_MS = 500;

interface LocationSearchProps {
  onSelect: (result: GeocodeResult) => void;
  /** Current search location, shown as placeholder ("Dein Standort · Ort ändern"). */
  currentLabel?: string;
}

/** Address / postal code search as an ARIA combobox. */
export function LocationSearch({ onSelect, currentLabel }: LocationSearchProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-options`;
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  /** Label of the chosen suggestion – must not trigger another geocode request. */
  const [chosenLabel, setChosenLabel] = useState<string | null>(null);

  const debounced = useDebouncedValue(text, DEBOUNCE_MS);
  const query = useGeocode(debounced === chosenLabel ? "" : debounced);
  const results = query.data?.results ?? [];
  const typing = text !== chosenLabel && text.trim() !== debounced.trim();
  const showList = open && results.length > 0 && !typing;

  const choose = (result: GeocodeResult) => {
    onSelect(result);
    setChosenLabel(result.label);
    setText(result.label);
    setOpen(false);
    setActiveIndex(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && results.length > 0) {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp" && results.length > 0) {
      event.preventDefault();
      setActiveIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (event.key === "Enter") {
      const result = results[activeIndex] ?? results[0];
      if (result && !typing) {
        event.preventDefault();
        choose(result);
      }
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const trimmed = text.trim();
  let status = "";
  if (trimmed.length > 0 && trimmed.length < MIN_GEOCODE_QUERY_LENGTH) status = "Bitte mindestens 3 Zeichen eingeben.";
  else if (trimmed.length > 0 && (typing || query.isFetching)) status = "Suche …";
  else if (query.isError) status = query.error.message;
  else if (open && query.isSuccess && results.length === 0) {
    status = query.data.issues[0]?.message ?? "Kein Ort gefunden. Andere Schreibweise oder PLZ versuchen.";
  }

  return (
    <div className="relative">
      <label htmlFor={inputId} className="sr-only">
        Adresse oder PLZ suchen
      </label>
      <PinIcon
        size={18}
        className="pointer-events-none absolute top-3 left-3 text-brand-700 dark:text-brand-400"
      />
      <input
        id={inputId}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        placeholder={currentLabel ? `${currentLabel} · Ort ändern` : "Adresse oder PLZ"}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="min-h-11 w-full rounded-xl border border-transparent bg-zinc-100 py-2.5 pr-3 pl-10 text-base placeholder:text-zinc-600 focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-brand-600 dark:bg-zinc-800 dark:placeholder:text-zinc-400 dark:focus-visible:bg-zinc-900"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Vorschläge"
        hidden={!showList}
        className="absolute z-[1100] mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
      >
        {results.map((result, index) => (
          <li
            key={`${result.label}-${index}`}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            // mousedown (not click) so it fires before the input's blur closes the list
            onMouseDown={(event) => {
              event.preventDefault();
              choose(result);
            }}
            className={`cursor-pointer px-3 py-2 text-sm ${
              index === activeIndex ? "bg-brand-100 dark:bg-brand-900" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {result.label}
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="min-h-0 px-1 pt-1 text-xs text-zinc-600 empty:hidden dark:text-zinc-400">
        {status}
      </p>
    </div>
  );
}
