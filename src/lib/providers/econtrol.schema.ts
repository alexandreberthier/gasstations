import { z } from "zod";

/*
 * Zod schemas for the E-Control Spritpreisrechner API (v3.3.0).
 * Only fields we use are declared; unknown keys are stripped. Field presence
 * was verified against real responses (see AGENTS.md, tests/fixtures/econtrol).
 */

export const econtrolFuelCodeSchema = z.enum(["DIE", "SUP", "GAS"]);
export type EcontrolFuelCode = z.infer<typeof econtrolFuelCodeSchema>;

export const econtrolPriceSchema = z.object({
  // Unknown fuel codes are kept as strings and ignored by the mapper.
  fuelType: z.string(),
  amount: z.number(),
});

export const econtrolOpeningHoursSchema = z.object({
  day: z.string(),
  order: z.number().optional(),
  from: z.string(),
  to: z.string(),
});

export const econtrolStationSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  location: z.object({
    address: z.string(),
    postalCode: z.string(),
    city: z.string(),
    latitude: z.number(),
    longitude: z.number(),
  }),
  openingHours: z.array(econtrolOpeningHoursSchema).default([]),
  open: z.boolean().nullable().optional(),
  /** Only on by-address; km from the query point. */
  distance: z.number().optional(),
  position: z.number().optional(),
  prices: z.array(econtrolPriceSchema).default([]),
});
export type EcontrolStation = z.infer<typeof econtrolStationSchema>;

export const econtrolStationListSchema = z.array(econtrolStationSchema);

const econtrolDistrictSchema = z.object({
  code: z.number().int(),
  type: z.string(),
  name: z.string(),
});

export const econtrolRegionsSchema = z.array(
  econtrolDistrictSchema.extend({
    subRegions: z.array(econtrolDistrictSchema).default([]),
  }),
);
export type EcontrolRegions = z.infer<typeof econtrolRegionsSchema>;

/** /regions/units: c = code, n = name, b = districts, g = municipalities (p = PLZ, l = lng, b = lat). */
export const econtrolRegionUnitsSchema = z.array(
  z.object({
    c: z.number(),
    n: z.string(),
    b: z.array(
      z.object({
        c: z.number(),
        n: z.string(),
        g: z
          .array(
            z.object({
              p: z.string(),
              n: z.string(),
              l: z.number(),
              b: z.number(),
            }),
          )
          .default([]),
      }),
    ),
  }),
);
export type EcontrolRegionUnits = z.infer<typeof econtrolRegionUnitsSchema>;
