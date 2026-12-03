import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { mockApi, VIENNA } from "./mock-api";

/*
 * Main user flow against recorded E-Control fixtures (no external requests):
 * location → cheapest first → change fuel / sort / brand → state survives in
 * URL and localStorage → details and back → shared links → accessibility.
 */

const isMobile = (info: TestInfo) => info.project.use.isMobile === true;

/** "1,599 €" → 1.599 for every row of the priced list. */
async function listedPrices(page: Page, fuelLabel: string): Promise<number[]> {
  const badges = page
    .getByRole("list", { name: `Tankstellen mit ${fuelLabel}-Preis` })
    .getByRole("listitem")
    .locator(".tier-swatch");
  const texts = await badges.allTextContents();
  return texts.map((t) => Number(t.replace(/[^\d,]/g, "").replace(",", ".")));
}

/** "460 m · …" / "1,7 km · …" → km for every row of the priced list. */
async function listedDistances(page: Page, fuelLabel: string): Promise<number[]> {
  const rows = page.getByRole("list", { name: `Tankstellen mit ${fuelLabel}-Preis` }).getByRole("listitem");
  const texts = await rows.allTextContents();
  return texts.map((t) => {
    const match = /(\d+(?:,\d+)?)\s?(km|m)\s·/.exec(t.replace(/ /g, " "));
    if (!match?.[1]) throw new Error(`no distance in row: ${t}`);
    const value = Number(match[1].replace(",", "."));
    return match[2] === "m" ? value / 1000 : value;
  });
}

const ascending = (values: number[]) => values.every((v, i) => i === 0 || (values[i - 1] ?? v) <= v);

async function chooseBrand(page: Page, brand: string, info: TestInfo) {
  if (isMobile(info)) {
    await page.getByRole("button", { name: /^Filter( \(\d\))?$/ }).click();
    await page.getByRole("checkbox", { name: brand }).check();
    await page.getByRole("button", { name: "Fertig" }).last().click();
  } else {
    await page.getByRole("button", { name: /^Marke/ }).click();
    await page.getByRole("checkbox", { name: brand }).check();
    await page.getByRole("button", { name: "Fertig" }).first().click();
  }
}

test.describe("with location access", () => {
  test.use({ geolocation: VIENNA, permissions: ["geolocation"] });

  test("finds the cheapest station and keeps filters", async ({ page }, info) => {
    await mockApi(page);
    await page.goto("/");

    // Cheapest Super 95 first, list sorted by price.
    const summary = page.getByRole("region", { name: /Günstigster Super 95/ });
    await expect(summary.getByText("1,599 €")).toBeVisible();
    await expect.poll(() => listedPrices(page, "Super 95")).toHaveLength(5);
    expect(ascending(await listedPrices(page, "Super 95"))).toBe(true);

    // Switch fuel: new cheapest, URL reflects it.
    await page.getByRole("radio", { name: "Diesel" }).check({ force: true });
    await expect(page.getByRole("region", { name: /Günstigster Diesel/ }).getByText("1,939 €")).toBeVisible();
    await expect(page).toHaveURL(/sorte=diesel/);

    // Sort by distance.
    await page.getByRole("radio", { name: "Entfernung" }).check({ force: true });
    await expect.poll(async () => ascending(await listedDistances(page, "Diesel"))).toBe(true);
    await expect(page).toHaveURL(/sort=entfernung/);

    // Brand filter: only Turmöl remains.
    await chooseBrand(page, "Turmöl", info);
    const rows = page.getByRole("list", { name: "Tankstellen mit Diesel-Preis" }).getByRole("listitem");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Turmöl");
    await expect(page).toHaveURL(/marken=Turm%C3%B6l/);

    // Reopening the app without parameters restores the filters from localStorage.
    await page.goto("/");
    await expect(page.getByRole("radio", { name: "Diesel" })).toBeChecked();
    await expect(page.getByRole("list", { name: "Tankstellen mit Diesel-Preis" }).getByRole("listitem")).toHaveCount(1);
    await expect(page).toHaveURL(/sorte=diesel.*marken=Turm%C3%B6l/);
  });

  test("opens details and returns with the back button", async ({ page }) => {
    await mockApi(page);
    await page.goto("/");
    const list = page.getByRole("list", { name: "Tankstellen mit Super 95-Preis" });
    await list.getByRole("button").first().click();
    await expect(page.getByRole("heading", { level: 2, name: "TMC Werkstatt & Tankstelle" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Route starten/ })).toHaveAttribute("href", /google\.com\/maps/);

    await page.goBack();
    await expect(list).toBeVisible();
    await expect(page).toHaveURL(/localhost:\d+\/($|\?)/); // still in the app
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`has no serious accessibility violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await mockApi(page);
      await page.goto("/");
      await expect(page.getByRole("region", { name: /Günstigster Super 95/ })).toBeVisible();
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        // The map canvas itself is third-party WebGL; its controls and our pins stay included.
        .exclude(".maplibregl-canvas")
        .analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});

test.describe("shared link without location access", () => {
  test("shows the shared place and filters", async ({ page }) => {
    await mockApi(page);
    await page.goto(`/?sorte=diesel&ort=Wien%20Zentrum&lat=${VIENNA.latitude}&lng=${VIENNA.longitude}`);
    await expect(page.getByRole("region", { name: /Günstigster Diesel/ }).getByText("1,939 €")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Adresse oder PLZ suchen" })).toHaveAttribute(
      "placeholder",
      "Wien Zentrum · Ort ändern",
    );
    await expect(page.getByText("Standort wird ermittelt")).toHaveCount(0);
  });
});
