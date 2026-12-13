// Geographic rectangles for (partial) tips – used for highlighting on the map.

import { getCell, quarterRect, sideRect, zoneRect } from "../../engine";
import type { Grid, Rect, Tip } from "../../engine";

export function intersect(a: Rect, b: Rect): Rect | null {
  const r = {
    lonMin: Math.max(a.lonMin, b.lonMin),
    lonMax: Math.min(a.lonMax, b.lonMax),
    latMin: Math.max(a.latMin, b.latMin),
    latMax: Math.min(a.latMax, b.latMax),
  };
  return r.lonMin < r.lonMax && r.latMin < r.latMax ? r : null;
}

/** Area of each placed stage, intersected with all previous stages (index = stage - 1). */
export function stageAreas(grid: Grid, tip: Partial<Tip>): Rect[] {
  const out: Rect[] = [];
  if (!tip.side) return out;
  let area: Rect | null = sideRect(grid, tip.side);
  out.push(area);
  if (!tip.zone) return out;
  area = intersect(area, zoneRect(grid, tip.zone));
  if (!area) return out;
  out.push(area);
  if (tip.square === undefined) return out;
  const cell = getCell(grid, tip.zone, tip.square);
  if (!cell) return out;
  area = intersect(area, cell);
  if (!area) return out;
  out.push(area);
  if (!tip.quarter) return out;
  const q = intersect(area, quarterRect(cell, tip.quarter));
  if (q) out.push(q);
  return out;
}

/** The area of the LAST stage set in `tip` (e.g. the candidate area). */
export function lastStageArea(grid: Grid, tip: Partial<Tip>): Rect | null {
  const a = stageAreas(grid, tip);
  return a.length ? a[a.length - 1] : null;
}
