import { expect, test } from "@playwright/test";
import { mockApi } from "./mock-api";

/*
 * Installability and link preview: manifest, icons and Open Graph tags.
 * Browser-independent, so it runs in one project only.
 */
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "HTTP/head checks run once");
});

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

test("can be added to the home screen (manifest with icons)", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest = (await response.json()) as { name: string; display: string; start_url: string; icons: ManifestIcon[] };
  expect(manifest).toMatchObject({ name: "Spritpreis-Finder", display: "standalone", start_url: "/" });
  expect(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(
    expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]),
  );
  for (const icon of manifest.icons) {
    const image = await request.get(icon.src);
    expect(image.ok(), icon.src).toBe(true);
    expect(image.headers()["content-type"]).toBe("image/png");
  }
});

test("head links icons, manifest and the shared-link preview", async ({ page, request }) => {
  await mockApi(page);
  await page.goto("/");
  const head = page.locator("head");
  const href = (selector: string) => head.locator(selector).first().getAttribute("href");
  const content = (selector: string) => head.locator(selector).first().getAttribute("content");

  expect(await href('link[rel="manifest"]')).toBe("/manifest.webmanifest");
  await expect(head.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
  await expect(head.locator('link[rel="icon"][href^="/favicon.ico"]')).toHaveCount(1);
  expect(await href('link[rel="apple-touch-icon"]')).toMatch(/^\/apple-icon\.png/);

  const image = await content('meta[property="og:image"]');
  expect(image).toMatch(/^https?:\/\/.+\/opengraph-image\.png/);
  expect(await content('meta[property="og:image:width"]')).toBe("1200");
  // Next uses opengraph-image.alt.txt verbatim – no trailing newline in the file.
  expect(await content('meta[property="og:image:alt"]')).toMatch(/günstigsten\? .*markiert\.$/);
  expect(await content('meta[property="og:locale"]')).toBe("de_AT");
  expect(await content('meta[name="twitter:card"]')).toBe("summary_large_image");

  const preview = await request.get(new URL(image ?? "").pathname);
  expect(preview.headers()["content-type"]).toBe("image/png");
});
