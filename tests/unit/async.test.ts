import { describe, expect, it } from "vitest";
import { mapLimited } from "@/lib/async";

describe("mapLimited", () => {
  it("keeps input order and never exceeds the limit", async () => {
    let active = 0;
    let peak = 0;
    const result = await mapLimited([30, 10, 20, 5, 15, 1], 2, async (ms) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, ms));
      active -= 1;
      return ms * 2;
    });
    expect(result).toEqual([60, 20, 40, 10, 30, 2]);
    expect(peak).toBe(2);
  });

  it("handles empty input", async () => {
    await expect(mapLimited([], 3, async () => 1)).resolves.toEqual([]);
  });
});
