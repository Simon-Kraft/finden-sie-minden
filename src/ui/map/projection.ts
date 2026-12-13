// Equirectangular projection with a standard parallel φ0 (Germany: 51°N, Europe: 53°N):
//   x = (lon - lonMin) · cos(φ0) · K,   y = (latMax - lat) · K
// Parallels and meridians are straight, perpendicular lines, so grid cells stay rectangles.

import { geoProjection, type GeoProjection } from "d3-geo";
import type { Rect } from "../../engine";

export const STANDARD_PARALLEL = 51;
const DEG = Math.PI / 180;

/** Visible map area of the Germany map: Germany plus a margin of neighbouring countries. */
export const VIEW: Rect = { lonMin: 4.2, lonMax: 16.7, latMin: 46.6, latMax: 55.6 };
/** pixels per degree latitude in the SVG user space */
export const K = 100;

export interface MapProjection {
  width: number;
  height: number;
  project(lon: number, lat: number): [number, number];
  invert(x: number, y: number): [lon: number, lat: number];
  rect(r: Rect): { x: number; y: number; width: number; height: number };
  d3: GeoProjection;
}

export function makeProjection(view: Rect = VIEW, k: number = K, standardParallel: number = STANDARD_PARALLEL): MapProjection {
  const COS0 = Math.cos(standardParallel * DEG);
  const width = (view.lonMax - view.lonMin) * COS0 * k;
  const height = (view.latMax - view.latMin) * k;
  const project = (lon: number, lat: number): [number, number] => [(lon - view.lonMin) * COS0 * k, (view.latMax - lat) * k];
  const invert = (x: number, y: number): [number, number] => [x / (COS0 * k) + view.lonMin, view.latMax - y / k];

  const raw = (lambda: number, phi: number): [number, number] => [lambda * COS0, phi];
  (raw as unknown as { invert: (x: number, y: number) => [number, number] }).invert = (x, y) => [x / COS0, y];
  const scale = k / DEG; // d3 works in radians
  const d3 = geoProjection(raw)
    .scale(scale)
    .translate([-scale * view.lonMin * DEG * COS0, scale * view.latMax * DEG])
    .precision(0);

  const rect = (r: Rect) => {
    const [x0, y0] = project(r.lonMin, r.latMax);
    const [x1, y1] = project(r.lonMax, r.latMin);
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  };
  return { width, height, project, invert, rect, d3 };
}
