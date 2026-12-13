// Prints the full quality report for the place catalogue of a region.
//   npm run check:data              -> Germany (src/data/places.json)
//   npm run check:data -- europe    -> Europe  (src/data/places-europe.json)
// Uses the bundled map data (if present) for an additional polygon test
// (Germany: inside Germany; Europe: on land).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection } from "geojson";
import type { Topology } from "topojson-specification";
import { buildGrid } from "../src/engine";
import { isRegionId, regions, rulesets } from "../src/config";
import { checkPlaces } from "../src/data/checkPlaces";

const arg = process.argv.slice(2).find((a) => !a.startsWith("-")) ?? "germany";
if (!isRegionId(arg)) {
  console.error(`Unbekannte Region: ${arg} (bekannt: germany, europe)`);
  process.exit(2);
}
const region = regions[arg];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mapFile = path.join(root, `src/data/map/${region.id}.topo.json`);

let insideArea: ((lat: number, lon: number) => boolean) | undefined;
let areaLabel = "";
if (fs.existsSync(mapFile)) {
  const topo = JSON.parse(fs.readFileSync(mapFile, "utf8")) as Topology;
  if (region.id === "germany") {
    const countries = feature(topo, topo.objects.countries) as unknown as FeatureCollection;
    const de = countries.features.find((f: Feature) => f.properties?.iso === "DEU");
    if (de) insideArea = (lat, lon) => geoContains(de, [lon, lat]);
    areaLabel = "der deutschen Landesfläche";
  } else {
    const land = feature(topo, topo.objects.land) as unknown as FeatureCollection;
    insideArea = (lat, lon) => land.features.some((f) => geoContains(f, [lon, lat]));
    areaLabel = "der Landfläche";
  }
}

const report = checkPlaces(region.places, buildGrid(region.grid), Object.values(rulesets), { insideArea, areaLabel });

console.log(`Region: ${region.id} · Orte: ${region.places.length}`, report.counts);
console.log(insideArea ? `Polygon-Test (${areaLabel}): aktiv` : "Polygon-Test: übersprungen (keine Kartendaten)");
const section = (title: string, lines: string[]) => {
  console.log(`\n== ${title} (${lines.length}) ==`);
  for (const l of lines) console.log(`  ${l}`);
};
section("Fehler", report.errors);
section("Warnungen", report.warnings);
section("Hinweise", report.info);
process.exit(report.errors.length > 0 ? 1 : 0);
