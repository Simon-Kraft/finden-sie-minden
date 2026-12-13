// Bundled Natural Earth data (public domain), see docs/DATA_SOURCES.md.
// Loaded per region on first use (separate chunks), then cached.

import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";
import type { RegionId } from "../../config/regions";
import { regionMap } from "./regionMaps";

export interface MapLayers {
  countries: FeatureCollection<Geometry>;
  land: FeatureCollection<Geometry>;
  states: FeatureCollection<Geometry>;
  rivers: FeatureCollection<Geometry>;
  lakes: FeatureCollection<Geometry>;
}

const loaded = new Map<RegionId, MapLayers>();
const pending = new Map<RegionId, Promise<MapLayers>>();

function toLayers(topo: Topology): MapLayers {
  const fc = (name: string): FeatureCollection<Geometry> =>
    topo.objects[name] ? (feature(topo, topo.objects[name]) as unknown as FeatureCollection<Geometry>) : { type: "FeatureCollection", features: [] };
  return { countries: fc("countries"), land: fc("land"), states: fc("states"), rivers: fc("rivers"), lakes: fc("lakes") };
}

/** layers of a region, or null if they are not loaded yet */
export function mapLayers(region: RegionId): MapLayers | null {
  return loaded.get(region) ?? null;
}

/** load (once) and cache the layers of a region */
export function loadMapLayers(region: RegionId): Promise<MapLayers> {
  const done = loaded.get(region);
  if (done) return Promise.resolve(done);
  let p = pending.get(region);
  if (!p) {
    p = regionMap(region)
      .load()
      .then((topo) => {
        const layers = toLayers(topo);
        loaded.set(region, layers);
        return layers;
      })
      .finally(() => pending.delete(region));
    pending.set(region, p);
  }
  return p;
}
