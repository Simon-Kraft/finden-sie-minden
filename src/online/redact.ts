// What each player is allowed to see of the authoritative game state.

import type { GameState } from "../engine/types";
import type { StateMeta } from "./protocol";

/**
 * View of the game for one player:
 * - other players' tips are hidden while tipping (only *that* they tipped is visible),
 *   unless the room plays with open tips (one after another, everybody sees them),
 * - the order of the draw pile, the unused reserve and the RNG state are hidden
 *   (they would reveal upcoming cards); only the pile size remains,
 * - the action history is dropped (it contains the tips).
 */
export function viewFor(state: GameState, playerId: string): { state: GameState; meta: StateMeta } {
  const tipped = state.players.filter((p) => state.tips[p.id]).map((p) => p.id);
  const hideTips = state.phase === "tip" && !state.setup.options.openTips;
  const tips = hideTips ? Object.fromEntries(Object.entries(state.tips).map(([id, tip]) => [id, id === playerId ? tip : null])) : state.tips;
  return {
    state: {
      ...state,
      tips,
      deck: state.deck.map(() => ""),
      reserve: [],
      rng: 0,
      history: [],
    },
    meta: { seq: state.history.length, tipped },
  };
}
