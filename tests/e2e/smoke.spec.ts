import { expect, test } from "@playwright/test";
import { mockApi, VIENNA } from "./mock-api";

test.use({ geolocation: VIENNA, permissions: ["geolocation"] });

test("home page renders stations for the current location", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Spritpreis-Finder" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  // Mobile: the list lives in a collapsed bottom sheet – expand it like a user would.
  const handle = page.getByRole("button", { name: /Liste vergrößern/ });
  if (await handle.isVisible()) await handle.click();

  const items = page.getByRole("list", { name: "Tankstellen" }).getByRole("listitem");
  await expect(items).toHaveCount(10);
  await expect(page.getByRole("heading", { name: /10 Tankstellen · Diesel/ })).toBeAttached();
});
