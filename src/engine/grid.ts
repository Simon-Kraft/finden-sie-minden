// Grid: pure mapping coordinate -> (side, zone, square, quarter).
//
// Boundary rule (documented in docs/RULES.md): every boundary belongs to the
// NORTHERN or EASTERN side. Cells are half-open: lonMin <= lon < lonMax and
// latMin <= lat < latMax.

import type { Cell, CellConfig, Grid, GridConfig, GridLocation, Quarter, Rect, Side, ZoneConfig, ZoneId } from "./types";

const EPS_DIGITS = 1e9;
const round = (x: number) => Math.round(x * EPS_DIGITS) / EPS_DIGITS;

export const ZONE_IDS: ZoneId[] = ["N", "M", "S"];
export const QUARTERS: Quarter[] = ["A", "B", "C", "D"];

function splitRange(min: number, max: number, parts: number): number[] {
  if (parts < 1 || !Number.isInteger(parts)) throw new Error(`Ungültige Teilung: ${parts}`);
  const edges: number[] = [];
  for (let i = 0; i <= parts; i++) edges.push(round(min + ((max - min) * i) / parts));
  edges[0] = min;
  edges[parts] = max;
  return edges;
}

function lonEdgesFor(zone: ZoneConfig, meridian: number): number[] {
  const c = zone.columns;
  if (c.mode === "uniform") {
    return splitRange(zone.lonMin, zone.lonMax, c.count ?? 5);
  }
  if (!(zone.lonMin < meridian && meridian < zone.lonMax)) {
    throw new Error(`Zone ${zone.id}: Meridian ${meridian} liegt nicht innerhalb ${zone.lonMin}..${zone.lonMax}`);
  }
  const west = splitRange(zone.lonMin, meridian, c.west ?? 2);
  const east = splitRange(meridian, zone.lonMax, c.east ?? 3);
  return [...west, ...east.slice(1)];
}

function sidesOf(rect: Rect, meridian: number): Side[] {
  const sides: Side[] = [];
  if (rect.lonMin < meridian) sides.push("W");
  if (rect.lonMax > meridian) sides.push("E");
  return sides;
}

function makeCell(c: CellConfig, meridian: number): Cell {
  return { ...c, label: `${c.zone}${c.number}`, sides: sidesOf(c, meridian) };
}

/** Build the grid (list of cells) from the JSON config. Throws on inconsistent configs. */
export function buildGrid(config: GridConfig): Grid {
  const { meridian, latNorth, latSouth } = config;
  if (!(latSouth < latNorth)) throw new Error("latSouth muss kleiner als latNorth sein");
  const cells: Cell[] = [];

  for (const zone of config.zones) {
    const explicit = (config.cells ?? []).filter((c) => c.zone === zone.id);
    if (explicit.length > 0) {
      for (const c of explicit) cells.push(makeCell(c, meridian));
      continue;
    }
    const lonEdges = lonEdgesFor(zone, meridian);
    const latEdges = splitRange(zone.latMax, zone.latMin, zone.rows); // top -> bottom
    const cols = lonEdges.length - 1;
    for (let r = 0; r < zone.rows; r++) {
      for (let col = 0; col < cols; col++) {
        cells.push(
          makeCell(
            {
              zone: zone.id,
              number: r * cols + col + 1,
              lonMin: lonEdges[col],
              lonMax: lonEdges[col + 1],
              latMax: latEdges[r],
              latMin: latEdges[r + 1],
            },
            meridian,
          ),
        );
      }
    }
  }

  // sanity: unique numbers per zone
  const seen = new Set<string>();
  for (const c of cells) {
    if (seen.has(c.label)) throw new Error(`Doppelte Quadratnummer ${c.label}`);
    seen.add(c.label);
  }

  const bounds: Rect = {
    lonMin: Math.min(...cells.map((c) => c.lonMin)),
    lonMax: Math.max(...cells.map((c) => c.lonMax)),
    latMin: Math.min(...cells.map((c) => c.latMin)),
    latMax: Math.max(...cells.map((c) => c.latMax)),
  };
  return { meridian, latNorth, latSouth, zones: config.zones, cells, bounds };
}

export function sideOf(grid: Grid, lon: number): Side {
  return lon >= grid.meridian ? "E" : "W";
}

export function zoneOf(grid: Grid, lat: number): ZoneId {
  if (lat >= grid.latNorth) return "N";
  if (lat >= grid.latSouth) return "M";
  return "S";
}

export function cellsInZone(grid: Grid, zone: ZoneId): Cell[] {
  return grid.cells.filter((c) => c.zone === zone);
}

export function getCell(grid: Grid, zone: ZoneId, number: number): Cell | undefined {
  return grid.cells.find((c) => c.zone === zone && c.number === number);
}

export function containsPoint(rect: Rect, lat: number, lon: number): boolean {
  return lon >= rect.lonMin && lon < rect.lonMax && lat >= rect.latMin && lat < rect.latMax;
}

function rectDistance(rect: Rect, lat: number, lon: number): number {
  const dLon = lon < rect.lonMin ? rect.lonMin - lon : lon > rect.lonMax ? lon - rect.lonMax : 0;
  const dLat = lat < rect.latMin ? rect.latMin - lat : lat > rect.latMax ? lat - rect.latMax : 0;
  const k = Math.cos((lat * Math.PI) / 180);
  return Math.hypot(dLon * k, dLat);
}

export function quarterOf(cell: Rect, lat: number, lon: number): Quarter {
  const midLon = (cell.lonMin + cell.lonMax) / 2;
  const midLat = (cell.latMin + cell.latMax) / 2;
  const north = lat >= midLat;
  const east = lon >= midLon;
  if (north) return east ? "B" : "A";
  return east ? "D" : "C";
}

export function quarterRect(cell: Rect, q: Quarter): Rect {
  const midLon = (cell.lonMin + cell.lonMax) / 2;
  const midLat = (cell.latMin + cell.latMax) / 2;
  const west = q === "A" || q === "C";
  const north = q === "A" || q === "B";
  return {
    lonMin: west ? cell.lonMin : midLon,
    lonMax: west ? midLon : cell.lonMax,
    latMin: north ? midLat : cell.latMin,
    latMax: north ? cell.latMax : midLat,
  };
}

/**
 * Map a coordinate onto the grid. Points outside every cell of their zone are
 * assigned to the nearest cell (preferring cells on the same side of the meridian)
 * and flagged with `clamped: true`.
 */
export function locate(grid: Grid, lat: number, lon: number): GridLocation {
  const side = sideOf(grid, lon);
  const zone = zoneOf(grid, lat);
  const zoneCells = cellsInZone(grid, zone);
  if (zoneCells.length === 0) throw new Error(`Zone ${zone} hat keine Quadrate`);

  let cell = zoneCells.find((c) => containsPoint(c, lat, lon));
  let clamped = false;
  if (!cell) {
    clamped = true;
    const sameSide = zoneCells.filter((c) => c.sides.includes(side));
    const pool = sameSide.length > 0 ? sameSide : zoneCells;
    cell = pool.reduce((best, c) => (rectDistance(c, lat, lon) < rectDistance(best, lat, lon) ? c : best));
  }
  return {
    side,
    zone,
    square: cell.number,
    squareLabel: cell.label,
    quarter: quarterOf(cell, lat, lon),
    clamped,
  };
}

export function zoneRect(grid: Grid, zone: ZoneId): Rect {
  const cells = cellsInZone(grid, zone);
  return {
    lonMin: Math.min(...cells.map((c) => c.lonMin)),
    lonMax: Math.max(...cells.map((c) => c.lonMax)),
    latMin: Math.min(...cells.map((c) => c.latMin)),
    latMax: Math.max(...cells.map((c) => c.latMax)),
  };
}

export function sideRect(grid: Grid, side: Side): Rect {
  const b = grid.bounds;
  return side === "W" ? { ...b, lonMax: grid.meridian } : { ...b, lonMin: grid.meridian };
}
