import { describe, expect, it, vi } from "vitest";
import { fetchJson, UpstreamError } from "@/lib/http";
import { jsonResponse, stubFetch } from "./helpers";

const URL_ = "https://example.test/data";

describe("fetchJson", () => {
  it("returns parsed JSON", async () => {
    stubFetch(() => jsonResponse({ ok: true }));
    await expect(fetchJson(URL_)).resolves.toEqual({ ok: true });
  });

  it("passes a timeout signal and custom headers", async () => {
    const mock = stubFetch(() => jsonResponse([]));
    await fetchJson(URL_, { headers: { "User-Agent": "test" } });
    const init = mock.mock.calls[0]?.[1];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.headers).toMatchObject({ "User-Agent": "test", Accept: "application/json" });
  });

  it("retries exactly once on 5xx", async () => {
    const mock = stubFetch(
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(jsonResponse({ ok: 2 })),
    );
    await expect(fetchJson(URL_)).resolves.toEqual({ ok: 2 });
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("gives up after the retry", async () => {
    const mock = stubFetch(() => new Response("", { status: 500 }));
    await expect(fetchJson(URL_)).rejects.toMatchObject({ kind: "http", status: 500 });
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("does not retry 4xx", async () => {
    const mock = stubFetch(() => new Response("", { status: 404 }));
    await expect(fetchJson(URL_)).rejects.toMatchObject({ kind: "http", status: 404 });
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("reports timeouts", async () => {
    stubFetch(() => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
    });
    await expect(fetchJson(URL_)).rejects.toMatchObject({ kind: "timeout" });
  });

  it("reports network errors", async () => {
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    const error = await fetchJson(URL_).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({ kind: "network" });
  });

  it("reports invalid JSON", async () => {
    stubFetch(() => new Response("<html>", { status: 200 }));
    await expect(fetchJson(URL_)).rejects.toMatchObject({ kind: "parse" });
  });
});
