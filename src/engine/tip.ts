// Tip validation, evaluation and helpers for building a tip stage by stage.

import { cellsInZone, getCell, locate, QUARTERS, quarterRect, ZONE_IDS } from "./grid";
import type { Cell, Grid, Quarter, Side, Solution, Tip, TipEvaluation, ZoneId } from "./types";

export const MAX_STONES = 4;

export function stoneCount(tip: Tip): number {
  if (tip.zone === undefined) return 1;
  if (tip.square === undefined) return 2;
  if (tip.quarter === undefined) return 3;
  return 4;
}

/** Truncate a tip to n stones (1..4). */
export function truncateTip(tip: Tip, n: number): Tip {
  const out: Tip = { side: tip.side };
  if (n >= 2 && tip.zone !== undefined) out.zone = tip.zone;
  if (n >= 3 && tip.square !== undefined) out.square = tip.square;
  if (n >= 4 && tip.quarter !== undefined) out.quarter = tip.quarter;
  return out;
}

function quarterTouchesSide(grid: Grid, cell: Cell, q: Quarter, side: Side): boolean {
  const r = quarterRect(cell, q);
  return side === "W" ? r.lonMin < grid.meridian : r.lonMax > grid.meridian;
}

/** Returns an error message, or null if the tip is valid. */
export function validateTip(grid: Grid, tip: Tip, maxStones: number = MAX_STONES): string | null {
  if (!tip || (tip.side !== "W" && tip.side !== "E")) return "Stufe 1 (Ost/West) ist Pflicht.";
  if (tip.square !== undefined && tip.zone === undefined) return "Planquadrat ohne Zone.";
  if (tip.quarter !== undefined && tip.square === undefined) return "Viertel ohne Planquadrat.";
  if (tip.zone !== undefined && !ZONE_IDS.includes(tip.zone)) return `Unbekannte Zone ${tip.zone}.`;
  if (tip.square !== undefined) {
    const cell = getCell(grid, tip.zone as ZoneId, tip.square);
    if (!cell) return `Planquadrat ${tip.zone}${tip.square} existiert nicht.`;
    if (!cell.sides.includes(tip.side)) return `Planquadrat ${cell.label} liegt nicht auf der gewählten Seite.`;
    if (tip.quarter !== undefined) {
      if (!QUARTERS.includes(tip.quarter)) return `Unbekanntes Viertel ${tip.quarter}.`;
      if (!quarterTouchesSide(grid, cell, tip.quarter, tip.side)) return `Viertel ${tip.quarter} liegt nicht auf der gewählten Seite.`;
    }
  }
  const n = stoneCount(tip);
  if (n > maxStones) return `Höchstens ${maxStones} Steine erlaubt.`;
  return null;
}

/** Judge a tip against one or more valid solutions. The tip is correct if ALL placed stones match ONE solution. */
export function evaluateTip(grid: Grid, tip: Tip, solutions: Solution[]): TipEvaluation {
  if (solutions.length === 0) throw new Error("Karte ohne Lösung");
  const n = stoneCount(tip);
  let best: TipEvaluation | null = null;
  let bestScore = -1;
  solutions.forEach((sol, solutionIndex) => {
    const loc = locate(grid, sol.lat, sol.lon);
    const stages: boolean[] = [tip.side === loc.side];
    if (n >= 2) stages.push(tip.zone === loc.zone);
    if (n >= 3) stages.push(tip.zone === loc.zone && tip.square === loc.square);
    if (n >= 4) stages.push(tip.zone === loc.zone && tip.square === loc.square && tip.quarter === loc.quarter);
    const score = stages.filter(Boolean).length;
    if (score > bestScore) {
      bestScore = score;
      best = { correct: score === n, stones: n, stages, solutionIndex, location: loc };
    }
  });
  return best as unknown as TipEvaluation;
}

/** The exact tip a perfect player would give for a coordinate (4 stones). */
export function tipForLocation(grid: Grid, lat: number, lon: number): Tip {
  const loc = locate(grid, lat, lon);
  return { side: loc.side, zone: loc.zone, square: loc.square, quarter: loc.quarter };
}

// ---------- option helpers for UIs ----------

export function squareOptions(grid: Grid, side: Side, zone: ZoneId): Cell[] {
  return cellsInZone(grid, zone).filter((c) => c.sides.includes(side));
}

export function quarterOptions(grid: Grid, side: Side, cell: Cell): Quarter[] {
  return QUARTERS.filter((q) => quarterTouchesSide(grid, cell, q, side));
}

/**
 * Given a partial tip and a clicked coordinate, return the value for the next stage
 * implied by the click, or null if the click does not fit the tip so far.
 */
export function nextStageFromPoint(grid: Grid, tip: Partial<Tip>, lat: number, lon: number): Partial<Tip> | null {
  const loc = locate(grid, lat, lon);
  if (loc.clamped && tip.side !== undefined && tip.zone !== undefined) return null;
  if (tip.side === undefined) return { side: loc.side };
  if (tip.zone === undefined) return { ...tip, zone: loc.zone };
  if (tip.square === undefined) {
    if (loc.zone !== tip.zone) return null;
    const cell = getCell(grid, loc.zone, loc.square)!;
    if (!cell.sides.includes(tip.side)) return null;
    return { ...tip, square: loc.square };
  }
  if (tip.quarter === undefined) {
    if (loc.zone !== tip.zone || loc.square !== tip.square) return null;
    return { ...tip, quarter: loc.quarter };
  }
  return null;
}
