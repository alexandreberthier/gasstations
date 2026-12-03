import { describe, expect, it } from "vitest";
import { detectBrand } from "@/lib/brands";

describe("detectBrand", () => {
  // Names taken from the recorded E-Control fixtures.
  it.each([
    ["OMV - Wien Sterngasse 13", "OMV"],
    ["AVANTI - Wien Gaussplatz 1", "Avanti"],
    ["BP", "BP"],
    ["Shell Austria", "Shell"],
    ["eni", "Eni"],
    ["ENI Gutmann", "Eni"],
    ["Turmöl", "Turmöl"],
    ["Turmöl Quick", "Turmöl"],
    ["SOCAR Wien-Endresstraße", "SOCAR"],
    ["JET TANKSTELLE", "JET"],
    ["AVIA ", "AVIA"],
    ["Unser Lagerhaus St. Johann", "Lagerhaus"],
    ["F. LEITNER - SPRINT", "Sprint"],
    ["Sprint - Kärntner Straße 30", "Sprint"],
    ["DISK", "DISK"],
  ])("%s → %s", (name, brand) => {
    expect(detectBrand(name)).toBe(brand);
  });

  it.each([
    "TMC Werkstatt & Tankstelle",
    "DISKONT TANKSTELLE WIEN 22",
    "leodiskonttankstelle GmbH",
    "TANKEnergie Ringgarage",
    "123tanken.at - Tankstellenbetriebs & Service GmbH",
    "Not Public",
  ])("%s → no brand", (name) => {
    expect(detectBrand(name)).toBeUndefined();
  });
});
