// Final scoring for both rulesets. Pure functions over player states.

import { advance, applyMove, backToFront } from "./track";
import type { ColorConfig, FinalAward, FinalScoringConfig, PlayerState } from "./types";

export type CardColorLookup = (cardId: string) => string;

export function countByColor(player: PlayerState, colorOf: CardColorLookup, colors: ColorConfig[]): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(colors.map((c) => [c.key, 0]));
  for (const id of player.kept) {
    const k = colorOf(id);
    if (k in counts) counts[k] += 1;
  }
  return counts;
}

/** Points per player for one colour. Pure, no movement. */
export function colorAwards(counts: Record<string, number>, cfg: FinalScoringConfig): Record<string, number> {
  const entries = Object.entries(counts).filter(([, n]) => n > 0);
  const out: Record<string, number> = {};
  if (entries.length === 0) return out;
  const max = Math.max(...entries.map(([, n]) => n));
  const firsts = entries.filter(([, n]) => n === max).map(([id]) => id);

  if (cfg.type === "majority-fields") {
    const pts = firsts.length === 1 ? cfg.winner : cfg.tie;
    for (const id of firsts) out[id] = pts;
    return out;
  }

  // ranked-points (2018)
  if (firsts.length > 1) {
    for (const id of firsts) out[id] = cfg.tiedFirst;
    return out;
  }
  out[firsts[0]] = cfg.first;
  const rest = entries.filter(([, n]) => n < max);
  if (rest.length === 0) return out;
  const second = Math.max(...rest.map(([, n]) => n));
  const seconds = rest.filter(([, n]) => n === second).map(([id]) => id);
  const pts = seconds.length === 1 ? cfg.second : cfg.tiedSecond;
  for (const id of seconds) out[id] = pts;
  return out;
}

export function completeSets(counts: Record<string, number>, setColors: string[]): number {
  if (setColors.length === 0) return 0;
  return Math.min(...setColors.map((k) => counts[k] ?? 0));
}

export interface FinalScoringInput {
  players: PlayerState[];
  colors: ColorConfig[];
  colorOf: CardColorLookup;
  config: FinalScoringConfig;
  skipOccupied: boolean;
  /** remaining challenge chips are worth 1 field each, before the colour scoring */
  scoreChallengeChips: boolean;
}

/**
 * Run the final scoring. Awards are executed one after another (movement with
 * skipping); within each step the player furthest back moves first.
 */
export function runFinalScoring(input: FinalScoringInput): { players: PlayerState[]; awards: FinalAward[] } {
  let players = input.players.map((p) => ({ ...p }));
  const awards: FinalAward[] = [];

  const award = (points: Record<string, number>, reason: string) => {
    const ids = backToFront(players)
      .map((p) => p.id)
      .filter((id) => (points[id] ?? 0) > 0);
    for (const id of ids) {
      const move = advance(players, id, points[id], input.skipOccupied, reason);
      players = applyMove(players, move);
      awards.push({ playerId: id, reason, points: points[id], move });
    }
  };

  if (input.scoreChallengeChips) {
    award(Object.fromEntries(players.map((p) => [p.id, p.challengeChips])), "chips");
  }

  const countsByPlayer = Object.fromEntries(players.map((p) => [p.id, countByColor(p, input.colorOf, input.colors)]));

  for (const color of input.colors) {
    const counts = Object.fromEntries(players.map((p) => [p.id, countsByPlayer[p.id][color.key]]));
    award(colorAwards(counts, input.config), color.key);
  }

  if (input.config.type === "ranked-points" && input.config.setBonus > 0) {
    const setColors = input.colors.map((c) => c.key);
    const bonus = input.config.setBonus;
    award(
      Object.fromEntries(players.map((p) => [p.id, completeSets(countsByPlayer[p.id], setColors) * bonus])),
      "sets",
    );
  }

  return { players, awards };
}
