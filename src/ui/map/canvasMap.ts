// Canvas renderer for the static base map. Paths are projected once per region into Path2D
// objects (in projected map units); every frame only sets a transform and fills/strokes them.
// This is much faster than re-rasterising a large SVG while zooming and panning.

import { geoPath } from "d3-geo";
import type { RegionId } from "../../config/regions";
import type { MapStyle } from "../../themes";
import { mapLayers } from "./mapData";
import { regionMap, type RegionMap } from "./regionMaps";

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Paths {
  others: Path2D;
  focus: Path2D;
  land: Path2D;
  borders: Path2D;
  states: Path2D;
  rivers: Path2D;
  lakes: Path2D;
  /** graticule per step in degrees, built on demand */
  graticule: Map<number, Path2D>;
}

const cache = new Map<RegionId, Paths>();

/** projected paths of a region, or null while its map data is still loading */
function basePaths(region: RegionMap): Paths | null {
  const hit = cache.get(region.id);
  if (hit) return hit;
  const layers = mapLayers(region.id);
  if (!layers) return null;
  const path = geoPath(region.proj.d3);
  const join = (features: { type: string }[]) => new Path2D(features.map((f) => path(f as never) ?? "").join(" "));
  const focus = layers.countries.features.filter((f) => region.isFocus(f.properties));
  const paths: Paths = {
    others: join(layers.countries.features.filter((f) => !region.isFocus(f.properties))),
    focus: join(focus),
    land: join(layers.land.features),
    borders: join(layers.countries.features),
    states: join(layers.states.features),
    rivers: join(layers.rivers.features),
    lakes: join(layers.lakes.features),
    graticule: new Map(),
  };
  cache.set(region.id, paths);
  return paths;
}

function graticule(region: RegionMap, p: Paths, step: number): Path2D {
  let g = p.graticule.get(step);
  if (g) return g;
  const e = region.dataExtent;
  const proj = region.proj;
  const parts: string[] = [];
  const [x0, y0] = proj.project(e.lonMin, e.latMax);
  const [x1, y1] = proj.project(e.lonMax, e.latMin);
  for (let lon = Math.ceil(e.lonMin / step) * step; lon <= e.lonMax; lon += step) {
    const [x] = proj.project(lon, 0);
    parts.push(`M${x},${y0}V${y1}`);
  }
  for (let lat = Math.ceil(e.latMin / step) * step; lat <= e.latMax; lat += step) {
    const [, y] = proj.project(0, lat);
    parts.push(`M${x0},${y}H${x1}`);
  }
  g = new Path2D(parts.join(""));
  p.graticule.set(step, g);
  return g;
}

const STEPS = [1, 2, 5, 10];

/** CSS px per degree of longitude for `unit` CSS px per projected unit */
function degreePx(region: RegionMap, unit: number): number {
  return unit * (region.proj.project(1, 0)[0] - region.proj.project(0, 0)[0]);
}

/** graticule step (degrees) for the current zoom */
function graticuleStep(region: RegionMap, degPx: number): number {
  return STEPS.find((s) => s * degPx >= region.graticuleMinPx) ?? STEPS[STEPS.length - 1];
}

/** label step: a multiple of the graticule step, labels at least ~34 CSS px apart */
function labelStep(region: RegionMap, degPx: number): number {
  const g = graticuleStep(region, degPx);
  return [1, 2, 5, 10, 20].find((s) => s % g === 0 && s * degPx > 33) ?? 20;
}

export interface DrawOptions {
  ctx: CanvasRenderingContext2D;
  /** canvas size in device pixels */
  widthPx: number;
  heightPx: number;
  /** device pixels per projected map unit */
  scale: number;
  /** device pixel offset: device = scale · mapUnit + offset */
  offsetX: number;
  offsetY: number;
  /** device pixels per CSS pixel (line widths are given in CSS pixels) */
  dpr: number;
  style: MapStyle;
  showStates: boolean;
  region: RegionId;
}

/**
 * Draws the static base map (sea, land, water, borders, graticule) with the given affine mapping.
 * Returns false if the region's map data is not loaded yet (only the sea is drawn then).
 */
export function drawBaseMap(o: DrawOptions): boolean {
  const { ctx, widthPx, heightPx, scale, offsetX, offsetY, dpr, style } = o;
  const region = regionMap(o.region);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = style.sea;
  ctx.fillRect(0, 0, widthPx, heightPx);

  const p = basePaths(region);
  if (!p) return false;
  const px = dpr / scale; // one CSS pixel in map units

  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (style.coastGlow) {
    ctx.strokeStyle = style.coastGlow;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = style.coastGlowWidth * px;
    ctx.stroke(p.land);
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = (style.coastGlowWidth / 2) * px;
    ctx.stroke(p.land);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = style.landOther;
  ctx.fill(p.others);
  ctx.fillStyle = style.land;
  ctx.fill(p.focus);

  ctx.fillStyle = style.lake;
  ctx.fill(p.lakes);
  ctx.strokeStyle = style.river;
  ctx.lineWidth = 0.5 * px;
  ctx.stroke(p.lakes);
  ctx.lineWidth = style.riverWidth * px;
  ctx.stroke(p.rivers);

  if (o.showStates && region.hasStates) {
    ctx.strokeStyle = style.stateBorder;
    ctx.lineWidth = 0.7 * px;
    ctx.setLineDash([3 * px, 2 * px]);
    ctx.stroke(p.states);
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = style.border;
  ctx.lineWidth = style.borderWidth * px;
  ctx.stroke(p.borders);
  ctx.strokeStyle = style.coast;
  ctx.lineWidth = style.coastWidth * px;
  ctx.stroke(p.land);

  ctx.strokeStyle = style.graticule;
  ctx.lineWidth = 0.6 * px;
  ctx.setLineDash(style.graticuleDash.split(/\s+/).map((d) => Number(d) * px));
  ctx.stroke(graticule(region, p, graticuleStep(region, degreePx(region, scale / dpr))));
  ctx.setLineDash([]);
  return true;
}

export interface LabelOptions {
  ctx: CanvasRenderingContext2D;
  /** size in CSS pixels */
  width: number;
  height: number;
  dpr: number;
  /** CSS pixels per projected map unit */
  unit: number;
  /** projected map unit -> screen CSS pixel */
  toScreenX: (x: number) => number;
  toScreenY: (y: number) => number;
  style: MapStyle;
  region: RegionId;
}

/** Degree labels along the edges, in screen space, without any background (own transparent canvas). */
export function drawDegreeLabels(o: LabelOptions) {
  const { ctx, width, height, dpr, unit, style } = o;
  const region = regionMap(o.region);
  const proj = region.proj;
  const e = region.dataExtent;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width * dpr, height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fs = width < 520 ? 11 : 14;
  ctx.font = `${fs}px ${style.labelFont}`;
  ctx.fillStyle = style.graticuleLabel;
  // label every degree, or every 2nd/5th/10th degree when zoomed out (always on a graticule line)
  const step = labelStep(region, degreePx(region, unit));

  ctx.textAlign = "center";
  for (let lon = Math.ceil(e.lonMin / step) * step; lon <= e.lonMax; lon += step) {
    const x = o.toScreenX(proj.project(lon, 0)[0]);
    if (x < fs * 2.6 || x > width - fs * 2.6) continue;
    const text = `${Math.abs(lon)}°${lon < 0 ? "W" : "E"}`;
    ctx.textBaseline = "top";
    ctx.fillText(text, x, 4);
    ctx.textBaseline = "bottom";
    ctx.fillText(text, x, height - 3);
  }
  ctx.textBaseline = "middle";
  for (let lat = Math.ceil(e.latMin / step) * step; lat <= e.latMax; lat += step) {
    const y = o.toScreenY(proj.project(0, lat)[1]);
    if (y < fs * 1.8 || y > height - fs * 1.8) continue;
    const text = `${lat}°N`;
    ctx.textAlign = "left";
    ctx.fillText(text, 4, y);
    ctx.textAlign = "right";
    ctx.fillText(text, width - 4, y);
  }
}
