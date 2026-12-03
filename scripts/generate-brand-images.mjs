/*
 * Generates the app icon set and the link preview image from one source:
 *
 *   src/app/icon.svg              browser tab (vector)
 *   src/app/favicon.ico           browser tab fallback (16/32/48 px, e.g. older Safari)
 *   src/app/apple-icon.png        iPhone home screen (180 px, full bleed – iOS rounds it)
 *   public/icons/icon-192.png     web app manifest ("any")
 *   public/icons/icon-512.png     web app manifest ("any")
 *   public/icons/maskable-512.png web app manifest ("maskable", Android adaptive icons)
 *   src/app/opengraph-image.png   preview when a link is shared (1200×630)
 *
 * Run `pnpm brand-images` after changing the design and commit the output.
 * Uses Playwright's Chromium (already a dev dependency) to rasterise; the
 * preview image loads Inter from Google Fonts once at generation time – the
 * deployed app never does.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (path) => join(root, path);

// Design direction B: graphite (ink) + orange accent, see src/app/globals.css.
const ORANGE = "#ea580c"; // --color-brand-600, same as the logo tile in the header
const INK = "#18181b"; // --ink
const TIERS = ["#fb923c", "#ea580c", "#dc2626", "#b91c1c", "#7f1d1d"]; // cheap → expensive
const ORIGIN_BLUE = "#2563eb";
const STAR_PATH = "M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z";

/**
 * FuelPumpIcon (components/icons.tsx) as a filled silhouette – outlines get
 * too thin at favicon size. Drawn on the 24-unit grid, centred on (cx, cy).
 * Bounding box of the shape: x 2.5–23, y 3–22 → centre (12.75, 12.5), width 20.5.
 */
function pump({ cx, cy, width, hose, cutout }) {
  const unit = width / 20.5;
  return `<g transform="translate(${cx} ${cy}) scale(${unit}) translate(-12.75 -12.5)" fill="#fff">
    <rect x="4" y="3" width="11" height="18.5" rx="2"/>
    <rect x="2.5" y="19.75" width="14" height="2.25" rx="1.1"/>
    <rect x="6.5" y="5.75" width="6" height="4.25" rx="1" fill="${cutout}"/>
    <path d="M15 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3" fill="none" stroke="#fff"
      stroke-width="${hose}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

/** Square icon on a 512 grid. `rounded`: transparent corners; `share`: pump width / icon width. */
function iconSvg({ px = 512, rounded, share, hose = 2.2 }) {
  const s = 512;
  const tile = rounded
    ? `<rect width="${s}" height="${s}" rx="${s * 0.22}" fill="${ORANGE}"/>`
    : `<rect width="${s}" height="${s}" fill="${ORANGE}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${px}" height="${px}">${tile}${pump(
    { cx: s / 2, cy: s / 2, width: s * share, hose, cutout: ORANGE },
  )}</svg>`;
}

const VARIANTS = {
  // Tab icons: bigger pump, thicker hose – they are shown at 16–32 px.
  tab: { rounded: true, share: 0.7, hose: 2.6 },
  app: { rounded: true, share: 0.6 },
  apple: { rounded: false, share: 0.6 },
  // Maskable: everything inside the 80 % safe circle (pump half-diagonal ≈ 0.31 × size).
  maskable: { rounded: false, share: 0.46 },
};

/** Map-style teardrop marker with its tip at (x, y). */
function marker({ x, y, h, fill, star }) {
  const k = h / 36;
  const starMark = star
    ? `<path d="${STAR_PATH}" fill="${INK}" transform="translate(6 5.5) scale(0.5)"/>`
    : `<circle cx="12" cy="12" r="4" fill="#fff"/>`;
  return `<g transform="translate(${x - 12 * k} ${y - 34 * k}) scale(${k})">
    <path d="M12 34s-11-10.5-11-21a11 11 0 0 1 22 0c0 10.5-11 21-11 21z" fill="${fill}" stroke="#fff" stroke-width="2"/>
    ${starMark}
  </g>`;
}

/** Decorative map for the preview: streets, search radius, "you are here", price-coloured markers (no prices). */
function previewMap() {
  const streets = [
    "M-20 120 C 120 160, 260 90, 560 150",
    "M-20 360 C 140 330, 300 420, 560 380",
    "M80 -20 C 120 180, 60 420, 140 660",
    "M330 -20 C 300 200, 400 430, 360 660",
    "M-20 520 C 200 480, 380 560, 560 540",
  ]
    .map((d) => `<path d="${d}" fill="none" stroke="#3f3f46" stroke-width="10" stroke-linecap="round"/>`)
    .join("");
  const markers = [
    { x: 165, y: 245, fill: TIERS[3] },
    { x: 420, y: 195, fill: TIERS[2] },
    { x: 135, y: 470, fill: TIERS[1] },
    { x: 400, y: 485, fill: TIERS[4] },
    { x: 360, y: 305, fill: TIERS[0], star: true, big: true },
  ]
    .map((m) => marker({ ...m, h: m.big ? 92 : 64 }))
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="630" viewBox="0 0 540 630">
    <rect width="540" height="630" fill="#27272a"/>
    ${streets}
    <circle cx="265" cy="335" r="215" fill="none" stroke="#a1a1aa" stroke-width="3" stroke-dasharray="10 10" opacity="0.7"/>
    <circle cx="265" cy="335" r="13" fill="${ORIGIN_BLUE}" stroke="#fff" stroke-width="5"/>
    ${markers}
  </svg>`;
}

function previewHtml() {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800&display=block">
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; display: flex; background: ${INK}; color: #fff;
         font-family: Inter, sans-serif; -webkit-font-smoothing: antialiased; }
  .text { width: 660px; padding: 64px 48px 60px 72px; display: flex; flex-direction: column;
          justify-content: space-between; }
  .logo { display: flex; align-items: center; gap: 20px; font-size: 32px; font-weight: 700; letter-spacing: -0.01em; }
  h1 { font-size: 64px; line-height: 1.08; font-weight: 800; letter-spacing: -0.03em; }
  h1 em { font-style: normal; color: #fb923c; }
  p { margin-top: 24px; font-size: 29px; line-height: 1.35; color: #d4d4d8; font-weight: 500; }
  .meta { font-size: 24px; color: #a1a1aa; }
</style></head><body>
  <div class="text">
    <div class="logo">${iconSvg({ px: 64, ...VARIANTS.tab })}Spritpreis-Finder</div>
    <div>
      <h1>Wo ist Sprit gerade <em>am günstigsten?</em></h1>
      <p>Super 95 und Diesel in deiner Nähe – auf Karte und Liste.</p>
    </div>
    <div class="meta">Österreich · Preise der E-Control</div>
  </div>
  ${previewMap()}
</body></html>`;
}

/** ICO container with embedded PNGs (supported by all current browsers). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  async function rasterise(svg, px) {
    await page.setViewportSize({ width: px, height: px });
    await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
    return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
  }
  const icon = (variant, px) => rasterise(iconSvg({ px, ...VARIANTS[variant] }), px);

  await mkdir(out("public/icons"), { recursive: true });
  await writeFile(out("src/app/icon.svg"), `${iconSvg({ px: 512, ...VARIANTS.tab })}\n`);
  const favicons = [];
  for (const size of [16, 32, 48]) favicons.push({ size, png: await icon("tab", size) }); // one page: sequential
  await writeFile(out("src/app/favicon.ico"), ico(favicons));
  await writeFile(out("src/app/apple-icon.png"), await icon("apple", 180));
  await writeFile(out("public/icons/icon-192.png"), await icon("app", 192));
  await writeFile(out("public/icons/icon-512.png"), await icon("app", 512));
  await writeFile(out("public/icons/maskable-512.png"), await icon("maskable", 512));

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(previewHtml(), { waitUntil: "networkidle" });
  const interLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('800 68px "Inter"');
  });
  if (!interLoaded) throw new Error("Inter did not load – check the network connection and retry.");
  await writeFile(out("src/app/opengraph-image.png"), await page.screenshot({ type: "png" }));

  console.log("Brand images written (icon.svg, favicon.ico, apple-icon.png, public/icons/*, opengraph-image.png).");
} finally {
  await browser.close();
}
