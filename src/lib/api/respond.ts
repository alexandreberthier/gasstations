import type { z } from "zod";
import { issue } from "@/lib/providers/issues";
import type { Issue, IssueCode } from "@/lib/providers/types";
import { describeInvalidParams } from "./params";

const STATUS_BY_CODE: Partial<Record<IssueCode, number>> = {
  "bad-request": 400,
  "not-found": 404,
  "rate-limited": 429,
  "not-configured": 503,
  "upstream-unavailable": 502,
  "upstream-invalid": 502,
};

/**
 * HTTP status for a result: client errors always win; upstream errors only
 * when there is no data at all (partial data is still a 200).
 */
export function statusFor(issues: readonly Issue[], hasData: boolean): number {
  for (const code of ["bad-request", "not-found", "rate-limited", "not-configured"] as const) {
    if (issues.some((i) => i.code === code)) return STATUS_BY_CODE[code] ?? 500;
  }
  if (!hasData) {
    const upstream = issues.find((i) => i.code.startsWith("upstream-"));
    if (upstream) return STATUS_BY_CODE[upstream.code] ?? 502;
  }
  return 200;
}

export function json<T extends { issues: Issue[] }>(body: T, hasData: boolean): Response {
  return Response.json(body, { status: statusFor(body.issues, hasData) });
}

export function badRequest<T extends object>(emptyBody: T, error: z.ZodError): Response {
  return Response.json(
    { ...emptyBody, issues: [issue("bad-request", describeInvalidParams(error))] },
    { status: 400 },
  );
}
