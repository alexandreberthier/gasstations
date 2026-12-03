/**
 * Derives a brand from a station name. E-Control has no brand field; the brand
 * is part of the name ("OMV - Wien …", "Shell Austria", "ENI Gutmann").
 * Order matters: the first matching pattern wins.
 */
const BRAND_PATTERNS: readonly { brand: string; pattern: RegExp }[] = [
  { brand: "Avanti", pattern: /\bavanti\b/ },
  { brand: "OMV", pattern: /\bomv\b/ },
  { brand: "BP", pattern: /\bbp\b/ },
  { brand: "Shell", pattern: /\bshell\b/ },
  { brand: "Eni", pattern: /\b(eni|agip)\b/ },
  { brand: "Turmöl", pattern: /\bturm(ö|oe)l\b/ },
  { brand: "SOCAR", pattern: /\bsocar\b/ },
  { brand: "JET", pattern: /\bjet\b/ },
  { brand: "AVIA", pattern: /\bavia\b/ },
  { brand: "Lagerhaus", pattern: /\blagerhaus\b/ },
  { brand: "Genol", pattern: /\bgenol\b/ },
  { brand: "Sprint", pattern: /\bsprint\b/ },
  { brand: "DISK", pattern: /^disk\b/ },
  { brand: "MOL", pattern: /\bmol\b/ },
  { brand: "IQ", pattern: /^iq\b/ },
  { brand: "Esso", pattern: /\besso\b/ },
];

export function detectBrand(stationName: string): string | undefined {
  const name = stationName.trim().toLowerCase();
  return BRAND_PATTERNS.find(({ pattern }) => pattern.test(name))?.brand;
}
