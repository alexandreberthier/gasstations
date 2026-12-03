/**
 * Radius limits shared by the API (validation) and the UI (options).
 * Default 10 km (2026-12-03, was 5): in rural areas 5 km often holds only one
 * or two published prices; in cities the list is sorted by price anyway.
 */
export const RADIUS_KM = { min: 2, max: 25, default: 10 } as const;
