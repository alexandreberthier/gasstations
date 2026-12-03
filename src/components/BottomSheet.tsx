"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

export type SheetState = "peek" | "half" | "full";

const NEXT: Record<SheetState, SheetState> = { peek: "half", half: "full", full: "peek" };
const HEIGHT: Record<SheetState, string> = {
  peek: "calc(9.75rem + env(safe-area-inset-bottom))",
  half: "55%",
  full: "calc(100% - 0.75rem)",
};
const ACTION: Record<SheetState, string> = {
  peek: "Liste vergrößern",
  half: "Liste auf volle Höhe",
  full: "Liste verkleinern",
};
const DRAG_THRESHOLD_PX = 6;

interface BottomSheetProps {
  state: SheetState;
  onStateChange: (state: SheetState) => void;
  /** Visible label of the handle, e.g. "12 Tankstellen". */
  label: string;
  /** Content shown in the collapsed state (mobile only). */
  peek: ReactNode;
  children: ReactNode;
  /** Reports the rendered height (px) so the map can keep markers uncovered. */
  onHeightChange?: (px: number) => void;
  /** The scrollable content jumps back to the top whenever this changes (new search). */
  scrollKey?: string;
  className?: string;
}

/**
 * Mobile: draggable bottom sheet over the map with three snap points; the
 * handle is a button so it also works with keyboard and screen readers.
 * md+: a plain sidebar column (height and handle are ignored).
 */
export function BottomSheet({
  state,
  onStateChange,
  label,
  peek,
  children,
  onHeightChange,
  scrollKey,
  className = "",
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);
  const drag = useRef<{ startY: number; startHeight: number; parentHeight: number; moved: boolean } | null>(null);
  /** A drag ends with a click event that must not toggle the sheet again. */
  const suppressClick = useRef(false);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !onHeightChange) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) onHeightChange(entry.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [onHeightChange]);

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    const el = sheetRef.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    suppressClick.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      startY: event.clientY,
      startHeight: el.getBoundingClientRect().height,
      parentHeight: parent.getBoundingClientRect().height,
      moved: false,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const el = sheetRef.current;
    if (!d || !el) return;
    const delta = d.startY - event.clientY;
    if (Math.abs(delta) > DRAG_THRESHOLD_PX) d.moved = true;
    if (!d.moved) return;
    const height = Math.min(d.parentHeight, Math.max(80, d.startHeight + delta));
    el.style.height = `${height}px`;
  };

  const onPointerUp = () => {
    const d = drag.current;
    const el = sheetRef.current;
    drag.current = null;
    if (!d || !el || !d.moved) return;
    suppressClick.current = true;
    const ratio = el.getBoundingClientRect().height / d.parentHeight;
    el.style.height = "";
    onStateChange(ratio < 0.33 ? "peek" : ratio < 0.78 ? "half" : "full");
  };

  return (
    <div
      ref={sheetRef}
      style={{ ["--sheet-h" as string]: HEIGHT[state] }}
      className={`flex h-[var(--sheet-h)] flex-col overflow-hidden rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] md:pb-0 shadow-[0_-4px_16px_rgb(0_0_0/0.18)] transition-[height] duration-200 motion-reduce:transition-none md:h-auto md:rounded-none md:shadow-none md:transition-none dark:bg-zinc-950 ${className}`}
    >
      <button
        type="button"
        aria-expanded={state !== "peek"}
        aria-label={`${label} – ${ACTION[state]}`}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          onStateChange(NEXT[state]);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="flex w-full touch-none flex-col items-center gap-1 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 md:hidden"
      >
        <span className="h-1.5 w-10 rounded-full bg-zinc-300 dark:bg-zinc-600" aria-hidden="true" />
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      </button>
      <div className={`${state === "peek" ? "block" : "hidden"} min-h-0 flex-1 overflow-hidden md:hidden`}>{peek}</div>
      <div
        ref={scrollRef}
        className={`${state === "peek" ? "hidden" : "flex"} min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain [overflow-anchor:none] md:flex`}
      >
        {children}
      </div>
    </div>
  );
}
