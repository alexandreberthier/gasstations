import { expect, test } from "@playwright/test";
import { mockApi, VIENNA } from "./mock-api";

test.use({ geolocation: VIENNA, permissions: ["geolocation"] });

test("home page answers 'where is it cheapest' for the current location", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Spritpreis-Finder" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  // Summary: cheapest diesel from the Vienna fixture (TMC, 1,939 €).
  const summary = page.getByRole("region", { name: /Günstigster Diesel im Umkreis von 5 km/ });
  await expect(summary).toBeVisible();
  await expect(summary.getByText("1,939 €")).toBeVisible();
  await expect(summary.getByText("TMC Werkstatt & Tankstelle")).toBeVisible();

  // The fixture lists 10 stations, 5 of them with a published price.
  const priced = page.getByRole("list", { name: "Tankstellen mit Diesel-Preis" }).getByRole("listitem");
  await expect(priced).toHaveCount(5);
  await expect(page.getByRole("button", { name: /5 weitere Tankstellen ohne veröffentlichten Preis/ })).toBeVisible();
});
