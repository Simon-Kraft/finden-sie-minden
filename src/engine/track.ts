// Victory-point track: movement with skipping of occupied fields, turn order.

import type { Move, PlayerState } from "./types";

/**
 * Move `playerId` forward by `steps` fields. Fields occupied by OTHER figures are
 * skipped and do not count (if `skipOccupied`). The track has no hard end:
 * positions beyond the last drawn field keep counting.
 */
export function advance(
  players: readonly PlayerState[],
  playerId: string,
  steps: number,
  skipOccupied: boolean,
  reason: string,
): Move {
  const me = players.find((p) => p.id === playerId);
  if (!me) throw new Error(`Unbekannter Spieler ${playerId}`);
  const occupied = new Set(players.filter((p) => p.id !== playerId).map((p) => p.position));
  let pos = me.position;
  let remaining = steps;
  while (remaining > 0) {
    pos += 1;
    if (skipOccupied && occupied.has(pos)) continue;
    remaining -= 1;
  }
  return { playerId, steps, from: me.position, to: pos, reason };
}

/** Apply a move immutably. */
export function applyMove(players: readonly PlayerState[], move: Move): PlayerState[] {
  return players.map((p) => (p.id === move.playerId ? { ...p, position: move.to } : p));
}

/**
 * Order "from back to front": lowest position first. Ties: the player placed
 * further back in the start order (higher startOrder index) goes first.
 */
export function backToFront(players: readonly PlayerState[]): PlayerState[] {
  return players.slice().sort((a, b) => a.position - b.position || b.startOrder - a.startOrder);
}

export function backToFrontIds(players: readonly PlayerState[], filter?: (p: PlayerState) => boolean): string[] {
  return backToFront(filter ? players.filter(filter) : players).map((p) => p.id);
}

export function leaders(players: readonly PlayerState[]): string[] {
  const max = Math.max(...players.map((p) => p.position));
  return players.filter((p) => p.position === max).map((p) => p.id);
}
