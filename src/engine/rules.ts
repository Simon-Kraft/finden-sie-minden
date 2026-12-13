// Ruleset helpers: colours, keep thresholds, deck building.

import type { ColorConfig, GameOptions, Place, PlaceCategory, RulesetConfig, TrackConfig } from "./types";

export function activeColors(ruleset: RulesetConfig, options: Pick<GameOptions, "expertCards">): ColorConfig[] {
  return ruleset.colors.filter((c) => !c.optional || options.expertCards);
}

export function colorForCategory(ruleset: RulesetConfig, category: PlaceCategory): ColorConfig | undefined {
  return ruleset.colors.find((c) => c.categories.includes(category));
}

export function colorOfPlace(ruleset: RulesetConfig, place: Place): ColorConfig {
  const c = colorForCategory(ruleset, place.category);
  if (!c) throw new Error(`Kategorie ${place.category} hat im Regelsatz ${ruleset.id} keine Farbe`);
  return c;
}

/** Keep the card only if enough stones were placed AND all were correct. */
export function keepsCard(color: ColorConfig, stones: number, correct: boolean): boolean {
  return correct && stones >= color.keepMinStones;
}

export function startPositions(track: TrackConfig, playerCount: number): number[] {
  const list = track.startPositions[String(playerCount)];
  if (!list || list.length !== playerCount) {
    // fallback: 1..N, front player on N
    return Array.from({ length: playerCount }, (_, i) => playerCount - i);
  }
  return list;
}

/** Deck size: fraction of the catalogue, but at least minSize (or the whole catalogue if smaller). */
export function deckSize(catalogSize: number, fraction: number, minSize: number): number {
  return Math.min(catalogSize, Math.max(minSize, Math.floor(catalogSize * fraction)));
}
