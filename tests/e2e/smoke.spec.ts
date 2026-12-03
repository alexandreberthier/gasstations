import { expect, test } from "@playwright/test";
import { mockApi, VIENNA } from "./mock-api";

test.use({ geolocation: VIENNA, permissions: ["geolocation"] });

test("home page answers 'where is it cheapest' for the current location", async ({ page }) => {
  const mapErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.text().startsWith("[map]")) mapErrors.push(msg.text());
  });
  await mockApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Spritpreis-Finder" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "de");

  // Super 95 is the default fuel; CNG is not offered in the UI.
  await expect(page.getByRole("radio", { name: "Super 95" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "CNG" })).toHaveCount(0);

  // Summary: cheapest Super 95 from the Vienna fixture (TMC, 1,599 €), default radius 10 km.
  const summary = page.getByRole("region", { name: /Günstigster Super 95 im Umkreis von 10 km/ });
  await expect(summary).toBeVisible();
  await expect(summary.getByText("1,599 €")).toBeVisible();
  await expect(summary.getByText("TMC Werkstatt & Tankstelle")).toBeVisible();

  // "Is the detour worth it?" is only an unobtrusive info link that opens on demand.
  await summary.getByRole("button", { name: /Lohnt sich der Weg/ }).click();
  await expect(page.getByText(/Gegenüber .*günstiger bei 50 l/)).toBeVisible();
  await page.keyboard.press("Escape");

  // The fixture lists 10 stations, 5 of them with a published price.
  const priced = page.getByRole("list", { name: "Tankstellen mit Super 95-Preis" }).getByRole("listitem");
  await expect(priced).toHaveCount(5);
  await expect(page.getByRole("button", { name: /5 weitere Tankstellen ohne veröffentlichten Preis/ })).toBeVisible();

  // The map rendered (style loaded, price pins placed) without errors.
  await expect(page.getByRole("button", { name: /^Günstigste: TMC Werkstatt & Tankstelle, 1,599 Euro/ })).toBeAttached();
  expect(mapErrors).toEqual([]);
});
