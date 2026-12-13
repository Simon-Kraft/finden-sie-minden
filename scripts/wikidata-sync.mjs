#!/usr/bin/env node
// Compares / updates src/data/places.json against Wikidata coordinates (P625, CC0).
//
//   node scripts/wikidata-sync.mjs                    -> report only (Germany: src/data/places.json)
//   node scripts/wikidata-sync.mjs --write            -> write coordinates + QIDs back
//   node scripts/wikidata-sync.mjs --region europe    -> Europe: src/data/places-europe.json
//
// Uses the Wikidata SPARQL endpoint (query.wikidata.org) in a few batched queries.
// Rules:
// - Entries with a `wikidata` QID are looked up by QID.
// - Entries without QID are matched by German label / alias (`name` and optional search term `_q`);
//   the candidate closest to the existing (hand-entered) coordinate wins, max 30 km away.
// - Single-solution entries get the Wikidata coordinate (rounded to 4 decimals).
// - Entries with several solutions or with a `note` are curated by hand: only the QID is stored.
// Responses are cached in .cache/wikidata/ so re-runs are fast and polite.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REGIONS = {
  germany: { file: "src/data/places.json", bbox: "FILTER(?lat > 45 && ?lat < 57 && ?lon > 3 && ?lon < 18)" },
  europe: { file: "src/data/places-europe.json", bbox: "FILTER(?lat > 33 && ?lat < 73 && ?lon > -12 && ?lon < 41)" },
};
const regionArg = process.argv.indexOf("--region");
const region = REGIONS[regionArg > 0 ? process.argv[regionArg + 1] : "germany"];
if (!region) throw new Error(`Unbekannte Region (bekannt: ${Object.keys(REGIONS).join(", ")})`);
const file = path.join(root, region.file);
const cacheDir = path.join(root, ".cache/wikidata");
const write = process.argv.includes("--write");
const ENDPOINT = "https://query.wikidata.org/sparql";
const UA = "minden-finder-data-script/0.1 (private, non-commercial)";
const MAX_KM = 30;
const BBOX = region.bbox;

fs.mkdirSync(cacheDir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => process.stderr.write(a.join(" ") + "\n");

async function sparql(query) {
  const cacheFile = path.join(cacheDir, "sparql-" + crypto.createHash("sha1").update(query).digest("hex") + ".json");
  if (fs.existsSync(cacheFile)) return JSON.parse(fs.readFileSync(cacheFile, "utf8"));
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ query }).toString(),
    });
    if (res.ok) {
      const data = await res.json();
      fs.writeFileSync(cacheFile, JSON.stringify(data));
      return data;
    }
    const retry = Number(res.headers.get("retry-after")) || 10 * (attempt + 1);
    log(`  HTTP ${res.status}, warte ${retry}s …`);
    await sleep(retry * 1000);
  }
  throw new Error("SPARQL request failed");
}

function km(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const lit = (s) => JSON.stringify(s) + "@de";
const places = JSON.parse(fs.readFileSync(file, "utf8"));

/** term -> [{ id, lat, lon, label }] */
const byTerm = new Map();
/** qid -> [{ id, lat, lon, label }] */
const byQid = new Map();
const push = (map, key, v) => map.set(key, [...(map.get(key) ?? []), v]);

const terms = [...new Set(places.filter((p) => !p.wikidata).flatMap((p) => [p.name, p._q].filter(Boolean)))];
for (let i = 0; i < terms.length; i += 100) {
  const chunk = terms.slice(i, i + 100);
  const q = `SELECT ?term ?item ?lat ?lon ?label WHERE {
    VALUES ?term { ${chunk.map(lit).join(" ")} }
    { ?item rdfs:label ?term } UNION { ?item skos:altLabel ?term }
    ?item p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] .
    ${BBOX}
    OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label) = "de") }
  }`;
  const data = await sparql(q);
  for (const b of data.results.bindings) {
    push(byTerm, b.term.value, { id: b.item.value.split("/").pop(), lat: +b.lat.value, lon: +b.lon.value, label: b.label?.value, kind: b.label?.value === b.term.value ? "label" : "alias" });
  }
  log(`Namen ${Math.min(i + 100, terms.length)}/${terms.length}`);
  await sleep(1500);
}

const qids = places.filter((p) => p.wikidata).map((p) => p.wikidata);
for (let i = 0; i < qids.length; i += 150) {
  const chunk = qids.slice(i, i + 150);
  const q = `SELECT ?item ?lat ?lon ?label WHERE {
    VALUES ?item { ${chunk.map((id) => "wd:" + id).join(" ")} }
    ?item p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] .
    OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label) = "de") }
  }`;
  const data = await sparql(q);
  for (const b of data.results.bindings) {
    const id = b.item.value.split("/").pop();
    push(byQid, id, { id, lat: +b.lat.value, lon: +b.lon.value, label: b.label?.value });
  }
  log(`QIDs ${Math.min(i + 150, qids.length)}/${qids.length}`);
  await sleep(1500);
}

const report = [];
for (const p of places) {
  const ref = p.solutions[0];
  const cands = p.wikidata ? byQid.get(p.wikidata) ?? [] : [...(byTerm.get(p.name) ?? []), ...(p._q ? byTerm.get(p._q) ?? [] : [])];
  // exact label matches beat alias matches (aliases catch stations, districts …), then nearest wins
  const pick = (list) => {
    let best = null;
    for (const c of list) {
      const d = km(ref, c);
      if (d <= MAX_KM && (!best || d < best.d)) best = { ...c, d };
    }
    return best;
  };
  const best = pick(cands.filter((c) => c.kind !== "alias")) ?? pick(cands);
  if (!best) {
    report.push(`??  ${p.id}: kein Wikidata-Treffer innerhalb ${MAX_KM} km`);
    continue;
  }
  const flag = best.d > 5 ? "!! " : best.d > 1.5 ? "~  " : "ok ";
  // solutions with a note are curated by hand (border cases, large areas): keep them
  const curated = p.solutions.length > 1 || p.solutions.some((s) => s.note);
  report.push(`${flag}${p.id}: ${best.id} (${best.label ?? "?"}) Δ ${best.d.toFixed(1)} km${curated ? " [von Hand gepflegt, unverändert]" : ""}`);
  if (write) {
    p.wikidata = best.id;
    if (!curated) {
      p.solutions = [{ ...p.solutions[0], lat: +best.lat.toFixed(4), lon: +best.lon.toFixed(4) }];
    }
  }
}

console.log(report.join("\n"));
if (write) {
  const ordered = places.map(({ id, name, name_en, category, hint, hint_en, solutions, wikidata, _q }) => ({
    id,
    name,
    ...(name_en ? { name_en } : {}),
    category,
    ...(hint ? { hint } : {}),
    ...(hint_en ? { hint_en } : {}),
    solutions,
    ...(wikidata ? { wikidata } : {}),
    // keep the search term only for entries that still have no QID
    ...(!wikidata && _q ? { _q } : {}),
  }));
  fs.writeFileSync(file, JSON.stringify(ordered, null, 2) + "\n");
  log(`\n${places.length} Einträge geschrieben.`);
}
