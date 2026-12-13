// Typed access to the JSON configuration and the default engine.

import rulesetsJson from "./rulesets.json";
import trackJson from "./track.json";
import gameJson from "./game.json";
import { buildGrid, createEngine } from "../engine";
import type { GameRulesConfig, RulesetConfig, RulesetId } from "../engine";
import type { EngineContext, TrackConfigFile } from "../engine/game";
import { DEFAULT_REGION, regions, type RegionId } from "./regions";

export * from "./regions";

export const rulesets = rulesetsJson as unknown as Record<RulesetId, RulesetConfig>;
export const trackConfigFile = trackJson as unknown as TrackConfigFile;
export const gameRules = gameJson as unknown as GameRulesConfig;

/** Germany (the original region) – kept as plain exports for scripts and tests */
export const gridConfig = regions.germany.grid;
export const places = regions.germany.places;

export function makeContext(region: RegionId = DEFAULT_REGION, overrides: Partial<EngineContext> = {}): EngineContext {
  const r = regions[region];
  return {
    places: r.places,
    grid: buildGrid(r.grid),
    rulesets,
    track: trackConfigFile,
    rules: gameRules,
    ...overrides,
  };
}

export const defaultEngine = createEngine(makeContext());
