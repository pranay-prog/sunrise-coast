// MapLibre finds its worker next to its own module, which bundlers move.
// Serve the self-contained worker from /public instead (see components/MapView.tsx).
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre-gl-worker.mjs");
console.log("copied maplibre-gl-worker.mjs to public/");
