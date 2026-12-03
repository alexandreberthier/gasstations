export const DEFAULT_TIMEOUT_MS = 8000;

export type UpstreamErrorKind = "timeout" | "network" | "http" | "parse";

export class UpstreamError extends Error {
  constructor(
    readonly kind: UpstreamErrorKind,
    readonly status?: number,
  ) {
    super(`Upstream request failed: ${kind}${status ? ` (HTTP ${status})` : ""}`);
    this.name = "UpstreamError";
  }
}

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Additional attempts after a 5xx response (AGENTS.md: one retry). */
  retries?: number;
}

/**
 * GET a URL and parse JSON. Times out after 8 s, retries once on 5xx.
 * Throws UpstreamError; the returned value is unvalidated – run it through Zod.
 */
export async function fetchJson(url: string, options: FetchJsonOptions = {}): Promise<unknown> {
  const { headers, timeoutMs = DEFAULT_TIMEOUT_MS, retries = 1 } = options;

  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Accept: "application/json", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === "TimeoutError";
      throw new UpstreamError(isTimeout ? "timeout" : "network");
    }

    if (response.status >= 500 && attempt < retries) continue;
    if (!response.ok) throw new UpstreamError("http", response.status);

    try {
      return (await response.json()) as unknown;
    } catch {
      throw new UpstreamError("parse", response.status);
    }
  }
}
