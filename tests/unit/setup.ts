import { beforeEach, vi } from "vitest";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error(
        "Real network access is forbidden in unit tests – stub fetch in the test.",
      );
    }),
  );
});
