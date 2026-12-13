// Regions: the same game on different maps. A region bundles the grid and the place catalogue;
// the map look (projection, extent, map data) lives in src/ui/map/regionMaps.ts.

import gridGermany from "./grid.json";
import gridEurope from "./grid-europe.json";
import placesGermany from "../data/places.json";
import placesEurope from "../data/places-europe.json";
import type { GridConfig, Place } from "../engine/types";

export type RegionId = "germany" | "europe";
export const REGION_IDS: RegionId[] = ["germany", "europe"];
export const DEFAULT_REGION: RegionId = "germany";

export interface RegionData {
  id: RegionId;
  grid: GridConfig;
  places: Place[];
}

export const regions: Record<RegionId, RegionData> = {
  germany: { id: "germany", grid: gridGermany as unknown as GridConfig, places: placesGermany as unknown as Place[] },
  europe: { id: "europe", grid: gridEurope as unknown as GridConfig, places: placesEurope as unknown as Place[] },
};

export function isRegionId(x: unknown): x is RegionId {
  return typeof x === "string" && (REGION_IDS as string[]).includes(x);
}

/** unknown / missing values (old saves, old rooms) mean Germany */
export function regionOf(x: unknown): RegionId {
  return isRegionId(x) ? x : DEFAULT_REGION;
}
