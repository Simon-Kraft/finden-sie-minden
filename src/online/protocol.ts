// Messages between browser and game server (JSON over WebSocket at /ws).
// Shared by client and server; contains no runtime dependencies.

import type { Action, GameOptions, GameState, GridConfig, RulesetId, Tip } from "../engine/types";
import type { RegionId } from "../config/regions";

export const PROTOCOL_VERSION = 1;
export const MAX_NAME_LENGTH = 16;
export const ROOM_CODE_LENGTH = 5;
/** unambiguous characters for room codes (no 0/O, 1/I) */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface RoomSettings {
  ruleset: RulesetId;
  options: GameOptions;
  /** map of the room (Germany or Europe) */
  region: RegionId;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  color: string;
  connected: boolean;
}

export interface LobbyInfo {
  code: string;
  hostId: string;
  /** in start order: index 0 starts in front */
  players: LobbyPlayer[];
  settings: RoomSettings;
  status: "lobby" | "playing";
  maxPlayers: number;
}

export interface StateMeta {
  /** number of actions applied so far – every action must quote it (optimistic concurrency) */
  seq: number;
  /** players who have already tipped this round (tips themselves stay hidden until the reveal) */
  tipped: string[];
}

export type ClientMsg =
  | { t: "create"; name: string; color: string; region?: RegionId; v?: number }
  | { t: "join"; code: string; name: string; color: string; v?: number }
  | { t: "rejoin"; code: string; token: string; v?: number }
  /** host only, in the lobby */
  | { t: "settings"; settings: RoomSettings }
  /** host only, in the lobby: new start order */
  | { t: "order"; playerIds: string[] }
  /** host only, in the lobby */
  | { t: "kick"; playerId: string }
  /** host only */
  | { t: "start" }
  /** host only, after the game has ended: back to the lobby for a rematch */
  | { t: "toLobby" }
  | { t: "action"; seq: number; action: Action }
  /** open tipping: the stones the current tipper has placed so far (shown live to the others) */
  | { t: "draft"; seq: number; tip: Partial<Tip> }
  | { t: "leave" }
  | { t: "ping" };

export type ErrorCode =
  | "invalid"
  | "room_not_found"
  | "room_full"
  | "game_running"
  | "name_taken"
  | "bad_token"
  | "not_host"
  | "not_in_room"
  | "not_your_turn"
  | "stale"
  | "too_few_players"
  | "engine"
  | "server_full";

export type ServerMsg =
  | { t: "welcome"; code: string; playerId: string; token: string; v: number }
  | { t: "lobby"; lobby: LobbyInfo }
  | { t: "state"; state: GameState; meta: StateMeta; grid: GridConfig; region: RegionId }
  /** the game was ended / room went back to the lobby */
  | { t: "noState" }
  /** open tipping: live, unconfirmed stones of the current tipper (valid for game state `seq`) */
  | { t: "draft"; seq: number; playerId: string; tip: Partial<Tip> }
  | { t: "error"; code: ErrorCode; message: string }
  | { t: "kicked" }
  | { t: "pong" };

/** Best-effort shape check for incoming client messages (the server must never trust input). */
export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const str = (k: string, max = 64) => typeof m[k] === "string" && (m[k] as string).length <= max;
  switch (m.t) {
    case "create":
      return str("name") && str("color", 16) ? (m as ClientMsg) : null;
    case "join":
      return str("code", 16) && str("name") && str("color", 16) ? (m as ClientMsg) : null;
    case "rejoin":
      return str("code", 16) && str("token", 128) ? (m as ClientMsg) : null;
    case "settings":
      return m.settings && typeof m.settings === "object" ? (m as ClientMsg) : null;
    case "order":
      return Array.isArray(m.playerIds) && m.playerIds.length <= 16 && m.playerIds.every((x) => typeof x === "string") ? (m as ClientMsg) : null;
    case "kick":
      return str("playerId") ? (m as ClientMsg) : null;
    case "action":
      return typeof m.seq === "number" && m.action && typeof m.action === "object" && typeof (m.action as { type?: unknown }).type === "string"
        ? (m as ClientMsg)
        : null;
    case "draft":
      return typeof m.seq === "number" && !!m.tip && typeof m.tip === "object" ? (m as ClientMsg) : null;
    case "start":
    case "toLobby":
    case "leave":
    case "ping":
      return m as ClientMsg;
    default:
      return null;
  }
}
