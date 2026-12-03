import type { ReactNode } from "react";
import type { Issue } from "@/lib/providers/types";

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
        {tone === "error" && <span aria-hidden="true">⚠ </span>}
        {title}
      </p>
      {children && <div className="mt-1 text-zinc-700 dark:text-zinc-300">{children}</div>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-3 rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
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
            className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100"
          >
            <span aria-hidden="true">ℹ </span>
            {text}
          </li>
        );
      })}
    </ul>
  );
}
