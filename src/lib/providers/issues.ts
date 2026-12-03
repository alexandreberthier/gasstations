import type { Issue, IssueCode } from "./types";

/** Default user-facing messages (German UI text). */
const MESSAGES: Record<IssueCode, string> = {
  "bad-request": "Die Anfrage ist ungültig.",
  "not-found": "Nicht gefunden.",
  "not-configured": "Diese Funktion ist auf dem Server nicht eingerichtet.",
  "rate-limited": "Zu viele Anfragen in kurzer Zeit. Bitte gleich noch einmal versuchen.",
  "outside-coverage": "Für diesen Ort gibt es keine Daten – die App deckt derzeit nur Österreich ab.",
  "partial-results":
    "Nicht alle Bereiche konnten abgefragt werden – die Liste ist möglicherweise unvollständig.",
  "upstream-unavailable":
    "Die Preisdaten sind gerade nicht erreichbar. Bitte in ein paar Minuten erneut versuchen.",
  "upstream-invalid":
    "Die Datenquelle hat unerwartete Daten geliefert. Bitte später erneut versuchen.",
};

export function issue(code: IssueCode, message: string = MESSAGES[code]): Issue {
  return { code, message };
}

/** Keeps the first issue per code. */
export function uniqueIssues(issues: readonly Issue[]): Issue[] {
  const seen = new Set<IssueCode>();
  return issues.filter((i) => (seen.has(i.code) ? false : (seen.add(i.code), true)));
}
