#!/usr/bin/env node
// Builds the map data per region from Natural Earth (public domain).
//   npm run build:map              -> all regions
//   npm run build:map -- europe    -> only one region
// Downloads the 1:10m GeoJSON files once into .cache/naturalearth/ (not committed),
// clips them to the region, simplifies, and writes one TopoJSON per region with the layers:
//   countries (iso, name, cont), land (dissolved), states (German Länder, Germany only), rivers, lakes
// Output: src/data/map/<region>.topo.json

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, ".cache/naturalearth");
const outDir = path.join(root, "src/data/map");
const mapshaper = path.join(root, "node_modules/.bin/mapshaper");

const BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson";
const FILES = [
  "ne_10m_admin_0_countries",
  "ne_10m_admin_1_states_provinces",
  "ne_10m_rivers_lake_centerlines",
  "ne_10m_rivers_europe",
  "ne_10m_lakes",
  "ne_10m_lakes_europe",
];

// Per region: lon/lat box of the data (well beyond the pannable area, so no cut edge is ever
// visible; must match DATA_EXTENT in src/ui/map/regionMaps.ts) and the level of detail.
const REGIONS = {
  germany: {
    bbox: "-14,34,36,67",
    countries: ["-simplify", "weighted", "8%", "keep-shapes"],
    rivers: { maxRank: 11, simplify: ["-simplify", "weighted", "15%"] },
    lakes: ["-simplify", "weighted", "20%", "keep-shapes"],
    states: true,
  },
  europe: {
    bbox: "-50,22,80,80",
    // a fixed tolerance in metres keeps the coast detailed enough for zooming into a quarter
    countries: ["-simplify", "weighted", "interval=900", "keep-shapes"],
    islandsMinKm2: 8,
    rivers: { maxRank: 8, simplify: ["-simplify", "weighted", "interval=1500"] },
    lakes: ["-simplify", "weighted", "interval=900", "keep-shapes"],
    lakesMinKm2: 40,
    states: false,
  },
};

const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
for (const r of only) if (!REGIONS[r]) throw new Error(`Unbekannte Region: ${r} (bekannt: ${Object.keys(REGIONS).join(", ")})`);

fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

for (const name of FILES) {
  const file = path.join(cache, `${name}.geojson`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) continue;
  console.log(`download ${name} …`);
  const res = await fetch(`${BASE}/${name}.geojson`);
  if (!res.ok) throw new Error(`Download fehlgeschlagen: ${name} (${res.status})`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

const ms = (args) => execFileSync(mapshaper, args, { stdio: ["ignore", "inherit", "inherit"] });
const src = (n) => path.join(cache, `${n}.geojson`);

for (const [id, R] of Object.entries(REGIONS)) {
  if (only.length && !only.includes(id)) continue;
  console.log(`\n== ${id} ==`);
  const tmp = path.join(root, ".cache/map-build", id);
  fs.mkdirSync(tmp, { recursive: true });
  const t = (n) => path.join(tmp, `${n}.json`);
  const layers = ["countries", "land", "rivers", "lakes"];

  // countries: ISO code, German name, continent
  ms([
    "-i", src("ne_10m_admin_0_countries"),
    "-clip", `bbox=${R.bbox}`,
    "-each", "iso = ADM0_A3, name = NAME_DE || NAME, cont = CONTINENT",
    "-filter-fields", "iso,name,cont",
    ...(R.islandsMinKm2 ? ["-filter-islands", `min-area=${R.islandsMinKm2}km2`] : []),
    ...R.countries,
    "-rename-layers", "countries",
    "-o", t("countries"), "format=geojson", "precision=0.0001",
  ]);

  // land: dissolved outline of all countries (coastline + outer border of the clip)
  ms(["-i", t("countries"), "-dissolve", "-rename-layers", "land", "-o", t("land"), "format=geojson", "precision=0.0001"]);

  // German states (optional layer, hidden by default)
  if (R.states) {
    layers.push("states");
    ms([
      "-i", src("ne_10m_admin_1_states_provinces"),
      "-filter", "adm0_a3 === 'DEU'",
      "-each", "name = name",
      "-filter-fields", "name",
      "-simplify", "weighted", "8%", "keep-shapes",
      "-rename-layers", "states",
      "-o", t("states"), "format=geojson", "precision=0.0001",
    ]);
  }

  // rivers: global centerlines (major) + European supplement
  ms([
    "-i", src("ne_10m_rivers_lake_centerlines"), src("ne_10m_rivers_europe"), "combine-files",
    "-merge-layers", "force",
    "-clip", `bbox=${R.bbox}`,
    "-filter", "featurecla == null || featurecla.indexOf('River') === 0 || featurecla.indexOf('Lake Centerline') === 0",
    "-each", "rank = scalerank == null ? 10 : scalerank",
    "-filter", `rank <= ${R.rivers.maxRank}`,
    "-filter-fields", "rank",
    ...R.rivers.simplify,
    "-rename-layers", "rivers",
    "-o", t("rivers"), "format=geojson", "precision=0.0001",
  ]);

  // lakes
  ms([
    "-i", src("ne_10m_lakes"), src("ne_10m_lakes_europe"), "combine-files",
    "-merge-layers", "force",
    "-clip", `bbox=${R.bbox}`,
    "-filter-fields", "",
    ...(R.lakesMinKm2 ? ["-filter", `this.area > ${R.lakesMinKm2 * 1e6}`] : []),
    ...R.lakes,
    "-rename-layers", "lakes",
    "-o", t("lakes"), "format=geojson", "precision=0.0001",
  ]);

  const out = path.join(outDir, `${id}.topo.json`);
  ms(["-i", ...layers.map(t), "combine-files", "-o", out, "format=topojson", "quantization=1e5"]);
  console.log(`src/data/map/${id}.topo.json: ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
}
