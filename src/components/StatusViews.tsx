import type { ReactNode } from "react";
import type { Issue } from "@/lib/providers/types";
import { InfoIcon, WarningIcon } from "./icons";

export function LoadingList({ label = "Preise werden geladen …" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3 p-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{label}</p>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3" aria-hidden="true">
          <div className="h-9 w-20 rounded-md bg-zinc-200 dark:bg-zinc-800" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-3/4 rounded bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface MessageProps {
  title: string;
  children?: ReactNode;
  action?: { label: string; onClick: () => void };
  tone?: "neutral" | "error";
}

export function MessagePanel({ title, children, action, tone = "neutral" }: MessageProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="m-4 rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800"
    >
      <p className={`font-semibold ${tone === "error" ? "text-red-700 dark:text-red-400" : ""}`}>
        {tone === "error" && <WarningIcon size={16} className="mr-1 inline align-[-3px]" />}
        {title}
      </p>
      {children && <div className="mt-1 text-zinc-700 dark:text-zinc-300">{children}</div>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-3 min-h-11 rounded-xl bg-ink px-4 py-2 font-semibold text-on-ink hover:bg-ink-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 md:min-h-0"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Non-blocking hints (partial results, outside coverage, location fallback). */
export function NoticeList({ notices }: { notices: readonly (Issue | string)[] }) {
  if (notices.length === 0) return null;
  return (
    <ul className="space-y-1 px-4 pt-3" aria-live="polite">
      {notices.map((notice) => {
        const text = typeof notice === "string" ? notice : notice.message;
        return (
          <li
            key={text}
            className="flex items-start gap-2 rounded-xl bg-zinc-100 px-3 py-2 text-sm text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
          >
            <InfoIcon size={16} className="mt-0.5 shrink-0" />
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
