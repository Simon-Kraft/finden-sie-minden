// Quality checks for the place catalogue. Pure; used by the test suite and scripts/check-places.ts.

import { locate } from "../engine/grid";
import type { Grid, Place, PlaceCategory, RulesetConfig } from "../engine/types";

export const CATEGORIES: PlaceCategory[] = ["city_large", "place", "nature", "water", "sight_expert"];

export const MIN_PER_CATEGORY: Record<PlaceCategory, number> = {
  city_large: 30,
  place: 40,
  nature: 15,
  water: 15,
  sight_expert: 15,
};

export interface CheckReport {
  errors: string[];
  warnings: string[];
  info: string[];
  counts: Record<string, number>;
}

/** km distance from a coordinate to a meridian / parallel */
const kmToMeridian = (lat: number, lon: number, m: number) => Math.abs(lon - m) * 111.32 * Math.cos((lat * Math.PI) / 180);
const kmToParallel = (lat: number, p: number) => Math.abs(lat - p) * 110.57;

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export interface CheckOptions {
  /** optional polygon test, e.g. "is inside Germany" (needs map data, so injected) */
  insideArea?: (lat: number, lon: number) => boolean;
  /** name of that area for the warning text, e.g. "der deutschen Landesfläche" */
  areaLabel?: string;
  minTotal?: number;
  borderWarnKm?: number;
}

export function checkPlaces(places: Place[], grid: Grid, rulesets: RulesetConfig[], opts: CheckOptions = {}): CheckReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const info: string[] = [];
  const minTotal = opts.minTotal ?? 120;
  const borderKm = opts.borderWarnKm ?? 1.5;

  if (places.length < minTotal) errors.push(`Nur ${places.length} Orte (mindestens ${minTotal}).`);

  // ids / names
  const ids = new Set<string>();
  const names = new Map<string, string>();
  for (const p of places) {
    if (!/^[a-z0-9-]+$/.test(p.id)) errors.push(`${p.id}: ungültige id`);
    if (ids.has(p.id)) errors.push(`${p.id}: doppelte id`);
    ids.add(p.id);
    const key = p.name.trim().toLowerCase();
    if (names.has(key)) errors.push(`${p.id}: doppelter Name „${p.name}“ (auch ${names.get(key)})`);
    names.set(key, p.id);
    if (!CATEGORIES.includes(p.category)) errors.push(`${p.id}: unbekannte Kategorie ${p.category}`);
    if (!p.solutions?.length) errors.push(`${p.id}: keine Lösung`);
  }

  // coordinates
  for (const p of places) {
    for (const [i, s] of (p.solutions ?? []).entries()) {
      const tag = p.solutions.length > 1 ? `${p.id}#${i + 1}` : p.id;
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) {
        errors.push(`${tag}: ungültige Koordinate`);
        continue;
      }
      const loc = locate(grid, s.lat, s.lon);
      if (loc.clamped) errors.push(`${tag}: liegt außerhalb des Rasters (${s.lat}, ${s.lon})`);
      if (opts.insideArea && !opts.insideArea(s.lat, s.lon)) {
        warnings.push(`${tag}: liegt nicht innerhalb ${opts.areaLabel ?? "des Gebiets"} (${s.lat}, ${s.lon}) – Gewässer/Grenzlage prüfen`);
      }
      if (p.solutions.length === 1) {
        const near: string[] = [];
        const dm = kmToMeridian(s.lat, s.lon, grid.meridian);
        if (dm < borderKm) near.push(`${dm.toFixed(1)} km vom ${grid.meridian}. Längengrad`);
        for (const par of [grid.latNorth, grid.latSouth]) {
          const dp = kmToParallel(s.lat, par);
          if (dp < borderKm) near.push(`${dp.toFixed(1)} km vom ${par}. Breitengrad`);
        }
        if (near.length) info.push(`${p.id}: grenznah (${near.join(", ")}) – evtl. zweite Lösung sinnvoll`);
      }
    }
    if (p.solutions.length > 1 && p.solutions.some((s) => !s.note)) {
      warnings.push(`${p.id}: mehrere Lösungen ohne Erklärung (note)`);
    }
  }

  // near-duplicate coordinates between different cards
  for (let i = 0; i < places.length; i++) {
    for (let j = i + 1; j < places.length; j++) {
      for (const a of places[i].solutions) {
        for (const b of places[j].solutions) {
          if (haversine(a, b) < 0.3) info.push(`${places[i].id} und ${places[j].id}: fast identische Koordinaten`);
        }
      }
    }
  }

  // category counts
  const counts: Record<string, number> = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  for (const p of places) counts[p.category] = (counts[p.category] ?? 0) + 1;
  for (const c of CATEGORIES) {
    if (counts[c] < MIN_PER_CATEGORY[c]) errors.push(`Kategorie ${c}: nur ${counts[c]} Einträge (mindestens ${MIN_PER_CATEGORY[c]})`);
  }

  // category <-> colour mapping per ruleset
  for (const rs of rulesets) {
    for (const c of CATEGORIES) {
      const colors = rs.colors.filter((col) => col.categories.includes(c));
      if (colors.length !== 1) errors.push(`${rs.id}: Kategorie ${c} ist ${colors.length} Farben zugeordnet (erwartet 1)`);
    }
    for (const col of rs.colors) {
      const n = places.filter((p) => col.categories.includes(p.category)).length;
      info.push(`${rs.id}: ${col.label} (${col.meaning}) = ${n} Karten`);
    }
  }

  return { errors, warnings, info, counts };
}
