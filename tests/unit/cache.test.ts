import { afterEach, describe, expect, it, vi } from "vitest";
import { cached, cacheGet, cacheSet } from "@/lib/cache";

afterEach(() => {
  vi.useRealTimers();
});

describe("cache", () => {
  it("returns cached values until the TTL expires", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => "value");

    await expect(cached("k", 1000, load)).resolves.toBe("value");
    await expect(cached("k", 1000, load)).resolves.toBe("value");
    expect(load).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1001);
    await cached("k", 1000, load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight load between concurrent callers", async () => {
    let resolve: (v: string) => void = () => undefined;
    const load = vi.fn(() => new Promise<string>((r) => (resolve = r)));

    const a = cached("k", 1000, load);
    const b = cached("k", 1000, load);
    resolve("shared");

    await expect(Promise.all([a, b])).resolves.toEqual(["shared", "shared"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce("ok");

    await expect(cached("k", 1000, load)).rejects.toThrow("boom");
    await expect(cached("k", 1000, load)).resolves.toBe("ok");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("supports direct get/set", () => {
    expect(cacheGet("missing")).toBeUndefined();
    cacheSet("direct", { a: 1 }, 1000);
    expect(cacheGet("direct")).toEqual({ a: 1 });
  });
});
