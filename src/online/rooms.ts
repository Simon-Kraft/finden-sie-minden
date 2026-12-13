// Room management for online games. Pure logic without any networking:
// `handle(conn, msg)` returns the messages to send, so it is fully unit-testable.
// The server (server/index.ts) only moves JSON between WebSockets and this class.

import { EngineError, type Engine } from "../engine/game";
import type { Action, GameState, GridConfig, Tip } from "../engine/types";
import { PLAYER_COLORS } from "../config/colors";
import { isRegionId, regionOf, type RegionId } from "../config/regions";
import {
  MAX_NAME_LENGTH,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClientMsg,
  type ErrorCode,
  type LobbyInfo,
  type RoomSettings,
  type ServerMsg,
} from "./protocol";
import { viewFor } from "./redact";

export interface Outgoing {
  conn: string;
  msg: ServerMsg;
}

interface Member {
  id: string;
  name: string;
  color: string;
  token: string;
  conns: Set<string>;
}

interface Room {
  code: string;
  hostId: string;
  members: Member[];
  settings: RoomSettings;
  state: GameState | null;
  updatedAt: number;
}

/** serialisable snapshot for persistence (connections are not persisted) */
export interface RoomsSnapshot {
  rooms: (Omit<Room, "members"> & { members: Omit<Member, "conns">[] })[];
}

export interface RegionEngine {
  engine: Engine;
  grid: GridConfig;
}

export interface RoomManagerOptions {
  /** engine + grid per map; a room is played on the map chosen by its host */
  regions: Partial<Record<RegionId, RegionEngine>> & { germany: RegionEngine };
  /** random source (0 <= x < 1); injectable for tests */
  random?: () => number;
  /** token generator; injectable for tests */
  token?: () => string;
  now?: () => number;
  maxRooms?: number;
}

const ACTOR_ACTIONS = new Set(["CHOOSE", "TRADE", "TIP", "CHALLENGE"]);
const SHARED_ACTIONS = new Set(["REVEAL", "NEXT_ROUND", "FINAL_SCORING"]);

export class RoomManager {
  private rooms = new Map<string, Room>();
  /** connection -> room code + player id */
  private conns = new Map<string, { code: string; playerId: string }>();
  private regions: RoomManagerOptions["regions"];
  private random: () => number;
  private makeToken: () => string;
  private now: () => number;
  private maxRooms: number;
  /** set whenever persistent state changed (the server saves and resets it) */
  dirty = false;

  constructor(o: RoomManagerOptions) {
    this.regions = o.regions;
    this.random = o.random ?? Math.random;
    this.makeToken = o.token ?? (() => globalThis.crypto.randomUUID().replace(/-/g, ""));
    this.now = o.now ?? Date.now;
    this.maxRooms = o.maxRooms ?? 500;
  }

  // ---------------- public API ----------------

  handle(conn: string, msg: ClientMsg): Outgoing[] {
    switch (msg.t) {
      case "ping":
        return [{ conn, msg: { t: "pong" } }];
      case "create":
        return this.create(conn, msg.name, msg.color, msg.region);
      case "join":
        return this.join(conn, msg.code, msg.name, msg.color);
      case "rejoin":
        return this.rejoin(conn, msg.code, msg.token);
      default:
        break;
    }
    const ctx = this.conns.get(conn);
    const room = ctx && this.rooms.get(ctx.code);
    if (!ctx || !room) return this.err(conn, "not_in_room", "Not in a room.");
    const isHost = room.hostId === ctx.playerId;

    switch (msg.t) {
      case "settings":
        if (!isHost) return this.err(conn, "not_host", "Only the host can change settings.");
        if (room.state) return this.err(conn, "game_running", "The game is already running.");
        if (!this.validSettings(msg.settings)) return this.err(conn, "invalid", "Invalid settings.");
        {
          const o = msg.settings.options;
          room.settings = {
            ruleset: msg.settings.ruleset,
            options: { multiTrade: o.multiTrade, challenge: o.challenge, expertCards: o.expertCards, openTips: o.openTips ?? false },
            region: msg.settings.region,
          };
        }
        return this.touch(room, this.lobbyToAll(room));
      case "order": {
        if (!isHost) return this.err(conn, "not_host", "Only the host can change the order.");
        if (room.state) return this.err(conn, "game_running", "The game is already running.");
        const ids = msg.playerIds;
        if (ids.length !== room.members.length || !room.members.every((m) => ids.includes(m.id))) return this.err(conn, "invalid", "Invalid order.");
        room.members = ids.map((id) => room.members.find((m) => m.id === id)!);
        return this.touch(room, this.lobbyToAll(room));
      }
      case "kick": {
        if (!isHost) return this.err(conn, "not_host", "Only the host can remove players.");
        if (room.state) return this.err(conn, "game_running", "Players cannot be removed during a game.");
        const target = room.members.find((m) => m.id === msg.playerId);
        if (!target || target.id === room.hostId) return this.err(conn, "invalid", "Invalid player.");
        const out: Outgoing[] = [...target.conns].map((c) => ({ conn: c, msg: { t: "kicked" } as ServerMsg }));
        for (const c of target.conns) this.conns.delete(c);
        room.members = room.members.filter((m) => m !== target);
        return this.touch(room, [...out, ...this.lobbyToAll(room)]);
      }
      case "start":
        return this.start(conn, room, isHost);
      case "toLobby":
        if (!isHost) return this.err(conn, "not_host", "Only the host can do this.");
        if (room.state && room.state.phase !== "end") return this.err(conn, "game_running", "The game is still running.");
        room.state = null;
        return this.touch(room, [...this.toAll(room, { t: "noState" }), ...this.lobbyToAll(room)]);
      case "action":
        return this.action(conn, room, ctx.playerId, msg.seq, msg.action);
      case "draft":
        return this.draft(conn, room, ctx.playerId, msg.seq, msg.tip);
      case "leave":
        return this.leave(room, ctx.playerId);
      default:
        return this.err(conn, "invalid", "Unknown message.");
    }
  }

  /** a connection was closed */
  disconnect(conn: string): Outgoing[] {
    const ctx = this.conns.get(conn);
    this.conns.delete(conn);
    if (!ctx) return [];
    const room = this.rooms.get(ctx.code);
    const member = room?.members.find((m) => m.id === ctx.playerId);
    if (!room || !member) return [];
    member.conns.delete(conn);
    return this.lobbyToAll(room);
  }

  /** remove rooms nobody is connected to and that were idle for `maxIdleMs` */
  sweep(maxIdleMs: number): number {
    let removed = 0;
    const t = this.now();
    for (const [code, room] of this.rooms) {
      const online = room.members.some((m) => m.conns.size > 0);
      if (!online && t - room.updatedAt > maxIdleMs) {
        this.rooms.delete(code);
        removed++;
        this.dirty = true;
      }
    }
    return removed;
  }

  roomCount(): number {
    return this.rooms.size;
  }

  snapshot(): RoomsSnapshot {
    return {
      rooms: [...this.rooms.values()].map((r) => ({ ...r, members: r.members.map(({ conns: _c, ...m }) => m) })),
    };
  }

  restore(snap: RoomsSnapshot) {
    for (const r of snap.rooms ?? []) {
      // rooms saved before Europe existed have no region: Germany
      // rooms saved before open tipping existed: offer it in the lobby (running games keep their own options)
      const settings = {
        ...r.settings,
        options: { ...r.settings?.options, openTips: r.settings?.options?.openTips ?? true },
        region: this.knownRegion(r.settings?.region),
      };
      this.rooms.set(r.code, { ...r, settings, members: r.members.map((m) => ({ ...m, conns: new Set<string>() })) });
    }
  }

  // ---------------- membership ----------------

  private create(conn: string, rawName: string, color: string, region: unknown): Outgoing[] {
    if (this.conns.has(conn)) return this.err(conn, "invalid", "Already in a room.");
    if (this.rooms.size >= this.maxRooms) return this.err(conn, "server_full", "Too many rooms on this server.");
    const name = cleanName(rawName);
    if (!name) return this.err(conn, "invalid", "Invalid name.");
    const code = this.newCode();
    const member = this.newMember(name, color, []);
    member.conns.add(conn);
    const room: Room = {
      code,
      hostId: member.id,
      members: [member],
      settings: {
        ruleset: "classic-2007",
        options: { multiTrade: false, challenge: false, expertCards: false, openTips: true },
        region: this.knownRegion(region),
      },
      state: null,
      updatedAt: this.now(),
    };
    this.rooms.set(code, room);
    this.conns.set(conn, { code, playerId: member.id });
    return this.touch(room, [this.welcome(conn, room, member), ...this.lobbyToAll(room)]);
  }

  private join(conn: string, rawCode: string, rawName: string, color: string): Outgoing[] {
    if (this.conns.has(conn)) return this.err(conn, "invalid", "Already in a room.");
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room) return this.err(conn, "room_not_found", "Room not found.");
    if (room.state) return this.err(conn, "game_running", "The game has already started.");
    if (room.members.length >= this.maxPlayers(room)) return this.err(conn, "room_full", "The room is full.");
    const name = cleanName(rawName);
    if (!name) return this.err(conn, "invalid", "Invalid name.");
    if (room.members.some((m) => m.name.toLowerCase() === name.toLowerCase())) return this.err(conn, "name_taken", "This name is already taken.");
    const member = this.newMember(name, color, room.members);
    member.conns.add(conn);
    room.members.push(member);
    this.conns.set(conn, { code: room.code, playerId: member.id });
    return this.touch(room, [this.welcome(conn, room, member), ...this.lobbyToAll(room)]);
  }

  private rejoin(conn: string, rawCode: string, token: string): Outgoing[] {
    const room = this.rooms.get(normalizeCode(rawCode));
    if (!room) return this.err(conn, "room_not_found", "Room not found.");
    const member = room.members.find((m) => m.token === token);
    if (!member) return this.err(conn, "bad_token", "Unknown player.");
    const prev = this.conns.get(conn);
    if (prev && (prev.code !== room.code || prev.playerId !== member.id)) return this.err(conn, "invalid", "Already in another room.");
    member.conns.add(conn);
    this.conns.set(conn, { code: room.code, playerId: member.id });
    const out: Outgoing[] = [this.welcome(conn, room, member), ...this.lobbyToAll(room)];
    if (room.state) out.push(this.stateFor(conn, room, member.id));
    return out;
  }

  private leave(room: Room, playerId: string): Outgoing[] {
    const member = room.members.find((m) => m.id === playerId)!;
    for (const c of member.conns) this.conns.delete(c);
    member.conns.clear();
    // during a game the seat stays (the game cannot continue without the player)
    if (room.state) return this.lobbyToAll(room);
    room.members = room.members.filter((m) => m !== member);
    if (room.members.length === 0) {
      this.rooms.delete(room.code);
      this.dirty = true;
      return [];
    }
    if (room.hostId === playerId) room.hostId = room.members[0].id;
    return this.touch(room, this.lobbyToAll(room));
  }

  // ---------------- game ----------------

  private start(conn: string, room: Room, isHost: boolean): Outgoing[] {
    if (!isHost) return this.err(conn, "not_host", "Only the host can start the game.");
    if (room.state) return this.err(conn, "game_running", "The game is already running.");
    if (room.members.length < 2) return this.err(conn, "too_few_players", "At least 2 players are needed.");
    if (room.members.length > this.maxPlayers(room)) return this.err(conn, "room_full", "Too many players for this ruleset.");
    const engine = this.engineOf(room);
    try {
      let state = engine.newGame({
        ruleset: room.settings.ruleset,
        mode: "multi",
        players: room.members.map((m) => ({ id: m.id, name: m.name, color: m.color })),
        seed: Math.floor(this.random() * 2 ** 32) >>> 0,
        options: room.settings.options,
      });
      state = engine.apply(state, { type: "START" });
      room.state = state;
    } catch (e) {
      return this.err(conn, "engine", (e as Error).message);
    }
    return this.touch(room, [...this.lobbyToAll(room), ...this.statesToAll(room)]);
  }

  private action(conn: string, room: Room, playerId: string, seq: number, action: Action): Outgoing[] {
    const state = room.state;
    if (!state) return this.err(conn, "invalid", "No game is running.");
    // optimistic concurrency: double clicks or two players pressing "next" at once
    if (seq !== state.history.length) return [{ conn, msg: { t: "error", code: "stale", message: "Outdated action." } }, this.stateFor(conn, room, playerId)];
    if (ACTOR_ACTIONS.has(action.type)) {
      if ((action as { playerId?: string }).playerId !== playerId) return this.err(conn, "not_your_turn", "You can only act for yourself.");
    } else if (!SHARED_ACTIONS.has(action.type)) {
      return this.err(conn, "invalid", "This action is not allowed.");
    }
    try {
      room.state = this.engineOf(room).apply(state, action);
    } catch (e) {
      if (e instanceof EngineError) return this.err(conn, "engine", e.message);
      throw e;
    }
    return this.touch(room, this.statesToAll(room));
  }

  /**
   * Open tipping: relay the current tipper's unconfirmed stones to everybody else.
   * Not part of the game state (not persisted); silently ignored when it does not apply.
   */
  private draft(conn: string, room: Room, playerId: string, seq: number, raw: Partial<Tip>): Outgoing[] {
    const state = room.state;
    if (!state || state.phase !== "tip" || !state.setup.options.openTips || seq !== state.history.length) return [];
    if (this.engineOf(room).currentActor(state) !== playerId) return [];
    const tip = cleanDraft(raw);
    const msg: ServerMsg = { t: "draft", seq, playerId, tip };
    return this.allConns(room)
      .filter((c) => c.conn !== conn)
      .map((c) => ({ conn: c.conn, msg }));
  }

  // ---------------- helpers ----------------

  /** a region this server can play, otherwise Germany */
  private knownRegion(r: unknown): RegionId {
    const id = regionOf(r);
    return this.regions[id] ? id : "germany";
  }

  private regionOf(room: Room): RegionEngine {
    return this.regions[room.settings.region] ?? this.regions.germany;
  }

  private engineOf(room: Room): Engine {
    return this.regionOf(room).engine;
  }

  private maxPlayers(room: Room): number {
    return this.engineOf(room).ctx.rulesets[room.settings.ruleset]?.maxPlayers ?? 5;
  }

  private validSettings(s: RoomSettings): boolean {
    if (!s || !(s.ruleset in this.regions.germany.engine.ctx.rulesets)) return false;
    if (!isRegionId(s.region) || !this.regions[s.region]) return false;
    const o = s.options as unknown as Record<string, unknown> | undefined;
    return (
      !!o &&
      ["multiTrade", "challenge", "expertCards"].every((k) => typeof o[k] === "boolean") &&
      (o.openTips === undefined || typeof o.openTips === "boolean")
    );
  }

  private newCode(): string {
    for (;;) {
      let code = "";
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[Math.floor(this.random() * ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  private newMember(name: string, color: string, others: Member[]): Member {
    const used = new Set(others.map((m) => m.color));
    const c = PLAYER_COLORS.includes(color) && !used.has(color) ? color : PLAYER_COLORS.find((x) => !used.has(x)) ?? PLAYER_COLORS[0];
    return { id: `p${this.makeToken().slice(0, 8)}`, name, color: c, token: this.makeToken(), conns: new Set() };
  }

  private lobby(room: Room): LobbyInfo {
    return {
      code: room.code,
      hostId: room.hostId,
      players: room.members.map((m) => ({ id: m.id, name: m.name, color: m.color, connected: m.conns.size > 0 })),
      settings: room.settings,
      status: room.state ? "playing" : "lobby",
      maxPlayers: this.maxPlayers(room),
    };
  }

  private allConns(room: Room): { conn: string; playerId: string }[] {
    return room.members.flatMap((m) => [...m.conns].map((conn) => ({ conn, playerId: m.id })));
  }

  private toAll(room: Room, msg: ServerMsg): Outgoing[] {
    return this.allConns(room).map(({ conn }) => ({ conn, msg }));
  }

  private lobbyToAll(room: Room): Outgoing[] {
    return this.toAll(room, { t: "lobby", lobby: this.lobby(room) });
  }

  private stateFor(conn: string, room: Room, playerId: string): Outgoing {
    const v = viewFor(room.state!, playerId);
    return { conn, msg: { t: "state", state: v.state, meta: v.meta, grid: this.regionOf(room).grid, region: room.settings.region } };
  }

  private statesToAll(room: Room): Outgoing[] {
    return this.allConns(room).map(({ conn, playerId }) => this.stateFor(conn, room, playerId));
  }

  private welcome(conn: string, room: Room, m: Member): Outgoing {
    return { conn, msg: { t: "welcome", code: room.code, playerId: m.id, token: m.token, v: PROTOCOL_VERSION } };
  }

  private err(conn: string, code: ErrorCode, message: string): Outgoing[] {
    return [{ conn, msg: { t: "error", code, message } }];
  }

  private touch(room: Room, out: Outgoing[]): Outgoing[] {
    room.updatedAt = this.now();
    this.dirty = true;
    return out;
  }
}

function cleanName(raw: string): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, MAX_NAME_LENGTH);
}

/** only well-formed stages, in order (a draft is display-only; the engine validates the real tip) */
function cleanDraft(raw: Partial<Tip>): Partial<Tip> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const out: Partial<Tip> = {};
  if (r.side !== "W" && r.side !== "E") return out;
  out.side = r.side;
  if (r.zone !== "N" && r.zone !== "M" && r.zone !== "S") return out;
  out.zone = r.zone;
  if (typeof r.square !== "number" || !Number.isInteger(r.square) || r.square < 1 || r.square > 99) return out;
  out.square = r.square;
  if (r.quarter === "A" || r.quarter === "B" || r.quarter === "C" || r.quarter === "D") out.quarter = r.quarter;
  return out;
}

function normalizeCode(raw: string): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

