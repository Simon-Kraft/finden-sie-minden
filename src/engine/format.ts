// Text formatting helpers (pure, German locale).

import type { GridLocation, Tip } from "./types";

export const ZONE_LABEL: Record<string, string> = { N: "Nord", M: "Mitte", S: "Süd" };
export const SIDE_LABEL: Record<string, string> = { W: "West", E: "Ost" };

export function formatDeg(value: number, pos: string, neg: string, digits = 2): string {
  const v = Math.abs(value).toFixed(digits).replace(".", ",");
  return `${v}°${value >= 0 ? pos : neg}`;
}

/** "52,28°N, 8,92°E" */
export function formatCoord(lat: number, lon: number, digits = 2): string {
  return `${formatDeg(lat, "N", "S", digits)}, ${formatDeg(lon, "E", "W", digits)}`;
}

/** "Ost · Mitte · Planquadrat M7 · Viertel C" */
export function formatLocation(loc: GridLocation): string {
  return `${SIDE_LABEL[loc.side]} · ${ZONE_LABEL[loc.zone]} · Planquadrat ${loc.squareLabel} · Viertel ${loc.quarter}`;
}

export function formatTip(tip: Tip): string {
  const parts = [SIDE_LABEL[tip.side]];
  if (tip.zone) parts.push(ZONE_LABEL[tip.zone]);
  if (tip.square !== undefined) parts.push(`${tip.zone}${tip.square}`);
  if (tip.quarter) parts.push(tip.quarter);
  return parts.join(" · ");
}
