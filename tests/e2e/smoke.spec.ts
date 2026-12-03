import { expect, test } from "@playwright/test";

test("home page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Spritpreis-Finder");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
});
