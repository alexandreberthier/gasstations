/**
 * Small in-memory TTL cache for server-side use (route handlers).
 *
 * - Entries expire after their TTL; the oldest entry is evicted when full.
 * - Concurrent loads of the same key share one in-flight promise.
 * - Failed loads are never cached.
 *
 * Kept on globalThis so dev-server hot reloads don't drop it.
 */

export const TTL = {
  prices: 5 * 60 * 1000,
  masterData: 24 * 60 * 60 * 1000,
} as const;

interface Entry {
  value: unknown;
  expiresAt: number;
}

interface CacheStore {
  entries: Map<string, Entry>;
  inflight: Map<string, Promise<unknown>>;
}

const MAX_ENTRIES = 1000;

const globalStore = globalThis as typeof globalThis & { __spritCache?: CacheStore };
const store: CacheStore = (globalStore.__spritCache ??= {
  entries: new Map(),
  inflight: new Map(),
});

export function cacheGet<T>(key: string): T | undefined {
  const entry = store.entries.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    store.entries.delete(key);
    return undefined;
  }
  return entry.value as T;
}

export function cacheSet<T>(key: string, value: T, ttlMs: number): void {
  store.entries.delete(key);
  if (store.entries.size >= MAX_ENTRIES) {
    const oldest = store.entries.keys().next();
    if (!oldest.done) store.entries.delete(oldest.value);
  }
  store.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
}

/** Returns the cached value or loads, caches and returns it. */
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== undefined) return hit;

  const pending = store.inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = load()
    .then((value) => {
      cacheSet(key, value, ttlMs);
      return value;
    })
    .finally(() => {
      store.inflight.delete(key);
    });
  store.inflight.set(key, promise);
  return promise;
}

export function clearCache(): void {
  store.entries.clear();
  store.inflight.clear();
}
