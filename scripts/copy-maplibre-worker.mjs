// Copies MapLibre's web worker into public/vendor so the browser can load it.
// maplibre-gl 6 loads the worker relative to its own bundle, which the Next.js
// bundler does not emit; StationMap.tsx points setWorkerUrl() at this copy.
// Runs on postinstall/predev/prebuild; the versioned name busts caches on upgrades.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const packageJson = require.resolve("maplibre-gl/package.json");
const { version } = JSON.parse(readFileSync(packageJson, "utf8"));
const source = join(dirname(packageJson), "dist", "maplibre-gl-worker.mjs");
const targetDir = join(process.cwd(), "public", "vendor");
const target = join(targetDir, `maplibre-gl-worker-${version}.mjs`);

mkdirSync(targetDir, { recursive: true });
for (const file of readdirSync(targetDir)) {
  if (file.startsWith("maplibre-gl-worker-")) rmSync(join(targetDir, file));
}
copyFileSync(source, target);
console.log(`maplibre-gl worker ${version} -> public/vendor/`);
