// Map look per region: projection, visible / pannable extent, highlighted land and the
// (lazily loaded) Natural Earth data. Game logic (grid, places) lives in src/config/regions.ts.

import type { Topology } from "topojson-specification";
import type { Rect } from "../../engine";
import type { RegionId } from "../../config/regions";
import { K, makeProjection, VIEW, type MapProjection } from "./projection";

export interface RegionMap {
  id: RegionId;
  proj: MapProjection;
  /** extent of the bundled map data (see scripts/build-map.mjs) */
  dataExtent: Rect;
  /** area the user may pan to – a bit smaller than the data, so the data edge is never visible */
  panExtent: Rect;
  /** land drawn in the "home" colour (theme `land`), everything else uses `landOther` */
  isFocus: (props: { iso?: string; cont?: string } | null | undefined) => boolean;
  /** has an optional layer of state borders */
  hasStates: boolean;
  maxZoom: number;
  /** maximum zoom when the map flies to an area (reveal) */
  maxFocusZoom: number;
  /** graticule lines are drawn every 1°, 2°, 5° or 10° – the finest step at least this many CSS px apart */
  graticuleMinPx: number;
  load: () => Promise<Topology>;
}

const json = (m: { default: unknown }) => m.default as Topology;

const EUROPE_EXTRA = new Set(["CYP", "CYN"]);

export const REGION_MAPS: Record<RegionId, RegionMap> = {
  germany: {
    id: "germany",
    proj: makeProjection(VIEW, K, 51),
    dataExtent: { lonMin: -14, lonMax: 36, latMin: 34, latMax: 67 },
    panExtent: { lonMin: -12, lonMax: 34, latMin: 36, latMax: 65 },
    isFocus: (p) => p?.iso === "DEU",
    hasStates: true,
    maxZoom: 12,
    maxFocusZoom: 6,
    graticuleMinPx: 12,
    load: () => import("../../data/map/germany.topo.json").then(json),
  },
  europe: {
    id: "europe",
    proj: makeProjection({ lonMin: -13, lonMax: 42, latMin: 33.2, latMax: 72.8 }, K, 53),
    dataExtent: { lonMin: -50, lonMax: 80, latMin: 22, latMax: 80 },
    panExtent: { lonMin: -46, lonMax: 76, latMin: 25, latMax: 78.5 },
    isFocus: (p) => p?.cont === "Europe" || EUROPE_EXTRA.has(p?.iso ?? ""),
    hasStates: false,
    maxZoom: 16,
    maxFocusZoom: 10,
    graticuleMinPx: 40,
    load: () => import("../../data/map/europe.topo.json").then(json),
  },
};

export const regionMap = (id: RegionId): RegionMap => REGION_MAPS[id];
