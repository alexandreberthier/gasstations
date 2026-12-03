import { beforeEach, vi } from "vitest";
import { clearCache } from "@/lib/cache";
import { resetNominatimLimiter } from "@/lib/geocode";

beforeEach(() => {
  clearCache();
  resetNominatimLimiter();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error(
        "Real network access is forbidden in unit tests – stub fetch in the test.",
      );
    }),
  );
});
