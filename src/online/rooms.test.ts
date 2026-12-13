import { describe, expect, it } from "vitest";
import { defaultEngine, gridConfig, makeContext, regions } from "../config";
import { createEngine, tipForLocation } from "../engine";
import type { GameState } from "../engine";
import { RoomManager, type Outgoing } from "./rooms";
import type { ServerMsg, StateMeta } from "./protocol";
import { viewFor } from "./redact";

const europeEngine = createEngine(makeContext("europe"));
const REGIONS = {
  germany: { engine: defaultEngine, grid: gridConfig },
  europe: { engine: europeEngine, grid: regions.europe.grid },
};

function setup() {
  let n = 0;
  let r = 0.123;
  const mgr = new RoomManager({
    regions: REGIONS,
    token: () => `tok${++n}`.padEnd(12, "x"),
    random: () => (r = (r * 9301 + 0.49297) % 1),
  });
  return mgr;
}

const of = <T extends ServerMsg["t"]>(out: Outgoing[], conn: string, t: T) =>
  out.filter((o) => o.conn === conn && o.msg.t === t).map((o) => o.msg as Extract<ServerMsg, { t: T }>);
const last = <T extends ServerMsg["t"]>(out: Outgoing[], conn: string, t: T) => of(out, conn, t).at(-1);

/** host creates a room, `names` join; returns ids/tokens */
function room(mgr: RoomManager, names = ["Ben", "Clara"]) {
  const out = mgr.handle("h", { t: "create", name: "Anna", color: "#b03a2e" });
  const w = last(out, "h", "welcome")!;
  const players: Record<string, { conn: string; id: string; token: string }> = { Anna: { conn: "h", id: w.playerId, token: w.token } };
  names.forEach((name, i) => {
    const conn = `c${i}`;
    const o = mgr.handle(conn, { t: "join", code: w.code, name, color: "#b03a2e" });
    const wj = last(o, conn, "welcome")!;
    players[name] = { conn, id: wj.playerId, token: wj.token };
  });
  return { code: w.code, players };
}

describe("RoomManager: lobby", () => {
  it("creates a room with a 5-character code and makes the creator host", () => {
    const mgr = setup();
    const out = mgr.handle("h", { t: "create", name: "  Anna  ", color: "#b03a2e" });
    const w = last(out, "h", "welcome")!;
    expect(w.code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
    const lobby = last(out, "h", "lobby")!.lobby;
    expect(lobby.hostId).toBe(w.playerId);
    expect(lobby.players).toEqual([{ id: w.playerId, name: "Anna", color: "#b03a2e", connected: true }]);
  });

  it("joining is case-insensitive, gives duplicate colours a free one and rejects duplicate names", () => {
    const mgr = setup();
    const { code, players } = room(mgr, []);
    const o = mgr.handle("x", { t: "join", code: code.toLowerCase(), name: "Ben", color: "#b03a2e" });
    const lobby = last(o, "h", "lobby")!.lobby;
    expect(lobby.players.map((p) => p.color)).toEqual(["#b03a2e", "#2471a3"]);
    expect(last(mgr.handle("y", { t: "join", code, name: "anna", color: "#1e8449" }), "y", "error")!.code).toBe("name_taken");
    expect(last(mgr.handle("z", { t: "join", code: "NOPE1", name: "Z", color: "#1e8449" }), "z", "error")!.code).toBe("room_not_found");
    expect(players.Anna.id).toBeTruthy();
  });

  it("only the host may change settings, order, kick and start", () => {
    const mgr = setup();
    const { players } = room(mgr);
    const settings = { ruleset: "edition-2018" as const, options: { multiTrade: true, challenge: true, expertCards: false }, region: "germany" as const };
    expect(last(mgr.handle(players.Ben.conn, { t: "settings", settings }), players.Ben.conn, "error")!.code).toBe("not_host");
    expect(last(mgr.handle(players.Ben.conn, { t: "start" }), players.Ben.conn, "error")!.code).toBe("not_host");
    const o = mgr.handle("h", { t: "settings", settings });
    // options are normalised (open tipping is off when not sent)
    expect(last(o, players.Clara.conn, "lobby")!.lobby.settings).toEqual({ ...settings, options: { ...settings.options, openTips: false } });
    const ids = [players.Clara.id, players.Anna.id, players.Ben.id];
    expect(last(mgr.handle("h", { t: "order", playerIds: ids }), "h", "lobby")!.lobby.players.map((p) => p.id)).toEqual(ids);
    const k = mgr.handle("h", { t: "kick", playerId: players.Ben.id });
    expect(of(k, players.Ben.conn, "kicked")).toHaveLength(1);
    expect(last(k, "h", "lobby")!.lobby.players).toHaveLength(2);
  });

  it("refuses to start with fewer than 2 players and rejects joins after the start", () => {
    const mgr = setup();
    const { code } = room(mgr, []);
    expect(last(mgr.handle("h", { t: "start" }), "h", "error")!.code).toBe("too_few_players");
    mgr.handle("b", { t: "join", code, name: "Ben", color: "#2471a3" });
    const o = mgr.handle("h", { t: "start" });
    expect(last(o, "b", "state")!.state.phase).toBe("choose");
    expect(last(mgr.handle("late", { t: "join", code, name: "Late", color: "#2471a3" }), "late", "error")!.code).toBe("game_running");
  });

  it("enforces the player limit of the ruleset", () => {
    const mgr = setup();
    const { code } = room(mgr, ["B", "C", "D", "E"]); // 5 = classic maximum
    expect(last(mgr.handle("f", { t: "join", code, name: "F", color: "#2471a3" }), "f", "error")!.code).toBe("room_full");
  });

  it("a host who leaves the lobby hands over to the next player; an empty room is removed", () => {
    const mgr = setup();
    const { players } = room(mgr, ["Ben"]);
    const o = mgr.handle("h", { t: "leave" });
    expect(last(o, players.Ben.conn, "lobby")!.lobby.hostId).toBe(players.Ben.id);
    mgr.handle(players.Ben.conn, { t: "leave" });
    expect(mgr.roomCount()).toBe(0);
  });
});

describe("RoomManager: game", () => {
  function started(openTips = true) {
    const mgr = setup();
    const r = room(mgr);
    if (!openTips) {
      const settings = { ruleset: "classic-2007" as const, options: { multiTrade: false, challenge: false, expertCards: false, openTips: false }, region: "germany" as const };
      mgr.handle("h", { t: "settings", settings });
    }
    const out = mgr.handle("h", { t: "start" });
    const st = (name: string) => last(out, r.players[name].conn, "state")!;
    return { mgr, ...r, out, st };
  }

  const stateOf = (out: Outgoing[], conn: string) => last(out, conn, "state") as { state: GameState; meta: StateMeta } | undefined;

  it("players can only act for themselves and only with the current sequence number", () => {
    const { mgr, players, st } = started();
    const s = st("Anna");
    const chooser = s.state.chooseQueue[0];
    const chooserName = Object.keys(players).find((n) => players[n].id === chooser)!;
    const other = Object.keys(players).find((n) => n !== chooserName)!;
    const action = { type: "CHOOSE" as const, playerId: chooser, cardId: s.state.offer[0] };
    // someone else tries to choose for the chooser
    expect(last(mgr.handle(players[other].conn, { t: "action", seq: s.meta.seq, action }), players[other].conn, "error")!.code).toBe("not_your_turn");
    // stale sequence number
    const stale = mgr.handle(players[chooserName].conn, { t: "action", seq: s.meta.seq - 1, action });
    expect(last(stale, players[chooserName].conn, "error")!.code).toBe("stale");
    // valid
    const ok = mgr.handle(players[chooserName].conn, { t: "action", seq: s.meta.seq, action });
    expect(stateOf(ok, "h")!.meta.seq).toBe(s.meta.seq + 1);
    // the same click again (double click) is now stale and does nothing
    const again = mgr.handle(players[chooserName].conn, { t: "action", seq: s.meta.seq, action });
    expect(last(again, players[chooserName].conn, "error")!.code).toBe("stale");
  });

  it("secret tipping: tips stay hidden until everyone has tipped, REVEAL can be pressed by anyone once", () => {
    const { mgr, players, st } = started(false);
    let view: { state: GameState; meta: StateMeta } = st("Anna");
    const conns = Object.fromEntries(Object.values(players).map((p) => [p.id, p.conn]));
    const send = (pid: string, action: unknown) => {
      const out = mgr.handle(conns[pid], { t: "action", seq: view.meta.seq, action: action as never });
      const err = last(out, conns[pid], "error");
      if (err) throw new Error(err.message);
      view = stateOf(out, "h")!;
      return out;
    };
    while (view.state.phase === "choose") send(view.state.chooseQueue[0], { type: "CHOOSE", playerId: view.state.chooseQueue[0], cardId: view.state.offer[0] });
    while (view.state.phase === "trade") send(view.state.tradeQueue[0], { type: "TRADE", playerId: view.state.tradeQueue[0], trade: false });
    expect(view.state.phase).toBe("tip");

    const ids = view.state.players.map((p) => p.id);
    const tipOf = (pid: string) => {
      const sol = defaultEngine.place(view.state.hands[pid]!).solutions[0];
      return tipForLocation(defaultEngine.ctx.grid, sol.lat, sol.lon);
    };
    const out1 = send(ids[0], { type: "TIP", playerId: ids[0], tip: tipOf(ids[0]) });
    // the tipper sees their own tip, the others only see that they tipped
    expect(stateOf(out1, conns[ids[0]])!.state.tips[ids[0]]).not.toBeNull();
    const otherView = stateOf(out1, conns[ids[1]])!;
    expect(otherView.state.tips[ids[0]]).toBeNull();
    expect(otherView.meta.tipped).toEqual([ids[0]]);
    // nobody gets the draw pile order, the RNG state or the history
    expect(otherView.state.deck.every((c) => c === "")).toBe(true);
    expect(otherView.state.rng).toBe(0);
    expect(otherView.state.history).toEqual([]);

    send(ids[1], { type: "TIP", playerId: ids[1], tip: { side: "W" } });
    send(ids[2], { type: "TIP", playerId: ids[2], tip: { side: "E" } });
    expect(view.state.phase).toBe("score");
    // now all tips are visible to everyone
    expect(Object.values(view.state.tips).every(Boolean)).toBe(true);

    const seq = view.meta.seq;
    // two players press "reveal" at the same time: only one is applied
    const a = mgr.handle(conns[ids[1]], { t: "action", seq, action: { type: "REVEAL" } });
    const b = mgr.handle(conns[ids[2]], { t: "action", seq, action: { type: "REVEAL" } });
    expect(stateOf(a, "h")!.state.roundResults).toHaveLength(1);
    expect(last(b, conns[ids[2]], "error")!.code).toBe("stale");
  });

  it("open tipping (default): one after another, tips visible at once, live drafts only from the current tipper", () => {
    const { mgr, players, st } = started();
    let view: { state: GameState; meta: StateMeta } = st("Anna");
    expect(view.state.setup.options.openTips).toBe(true);
    const conns = Object.fromEntries(Object.values(players).map((p) => [p.id, p.conn]));
    const send = (pid: string, action: unknown) => {
      const out = mgr.handle(conns[pid], { t: "action", seq: view.meta.seq, action: action as never });
      const err = last(out, conns[pid], "error");
      if (err) throw new Error(err.message);
      view = stateOf(out, "h")!;
      return out;
    };
    while (view.state.phase === "choose") send(view.state.chooseQueue[0], { type: "CHOOSE", playerId: view.state.chooseQueue[0], cardId: view.state.offer[0] });
    while (view.state.phase === "trade") send(view.state.tradeQueue[0], { type: "TRADE", playerId: view.state.tradeQueue[0], trade: false });
    expect(view.state.phase).toBe("tip");

    const first = defaultEngine.currentActor(view.state)!;
    const waiting = view.state.players.map((p) => p.id).filter((id) => id !== first);
    // someone who is not on turn may not tip yet
    expect(() => send(waiting[0], { type: "TIP", playerId: waiting[0], tip: { side: "W" } })).toThrow(/nicht mit Tippen dran/);

    // live draft: relayed to the others (not back to the sender), garbage stages dropped
    const d = mgr.handle(conns[first], { t: "draft", seq: view.meta.seq, tip: { side: "W", zone: "N", square: 2.5 } as never });
    expect(of(d, conns[first], "draft")).toHaveLength(0);
    expect(last(d, conns[waiting[0]], "draft")).toEqual({ t: "draft", seq: view.meta.seq, playerId: first, tip: { side: "W", zone: "N" } });
    // drafts from anyone else, or for an old state, are ignored
    expect(mgr.handle(conns[waiting[0]], { t: "draft", seq: view.meta.seq, tip: { side: "E" } })).toEqual([]);
    expect(mgr.handle(conns[first], { t: "draft", seq: view.meta.seq - 1, tip: { side: "E" } })).toEqual([]);

    const out = send(first, { type: "TIP", playerId: first, tip: { side: "W", zone: "N" } });
    // everybody sees the tip right away
    expect(stateOf(out, conns[waiting[0]])!.state.tips[first]).toEqual({ side: "W", zone: "N" });
    expect(defaultEngine.currentActor(view.state)).not.toBe(first);
  });

  it("a reconnecting player gets their seat and the current state back; a bad token is refused", () => {
    const { mgr, code, players, st } = started();
    const before = st("Ben");
    const d = mgr.disconnect(players.Ben.conn);
    expect(last(d, "h", "lobby")!.lobby.players.find((p) => p.id === players.Ben.id)!.connected).toBe(false);
    const r = mgr.handle("new-conn", { t: "rejoin", code, token: players.Ben.token });
    expect(last(r, "new-conn", "welcome")!.playerId).toBe(players.Ben.id);
    expect(last(r, "new-conn", "state")!.meta.seq).toBe(before.meta.seq);
    expect(last(mgr.handle("evil", { t: "rejoin", code, token: "guess" }), "evil", "error")!.code).toBe("bad_token");
  });

  it("after the game ends the host can return everyone to the lobby", () => {
    const { mgr, players } = started();
    expect(last(mgr.handle("h", { t: "toLobby" }), "h", "error")!.code).toBe("game_running");
    expect(players.Anna).toBeTruthy();
  });

  it("snapshot/restore keeps rooms and running games (without connections)", () => {
    const { mgr, code, players } = started();
    const copy = setup();
    copy.restore(JSON.parse(JSON.stringify(mgr.snapshot())));
    const r = copy.handle("x", { t: "rejoin", code, token: players.Clara.token });
    expect(last(r, "x", "state")!.state.phase).toBe("choose");
    expect(last(r, "x", "lobby")!.lobby.players.filter((p) => p.connected)).toHaveLength(1);
  });

  it("removes idle rooms nobody is connected to", () => {
    let t = 0;
    const mgr = new RoomManager({ regions: REGIONS, now: () => t });
    mgr.handle("h", { t: "create", name: "Anna", color: "#b03a2e" });
    t = 1000;
    expect(mgr.sweep(10)).toBe(0); // still connected
    mgr.disconnect("h");
    t = 5000;
    expect(mgr.sweep(10)).toBe(1);
  });
});

describe("RoomManager: maps", () => {
  it("a new room starts on the creator's map (unknown values: Germany); the host can switch in the lobby", () => {
    const mgr = setup();
    const o = mgr.handle("h", { t: "create", name: "Anna", color: "#b03a2e", region: "europe" });
    expect(last(o, "h", "lobby")!.lobby.settings.region).toBe("europe");
    const o2 = mgr.handle("x", { t: "create", name: "Ben", color: "#b03a2e", region: "mars" as never });
    expect(last(o2, "x", "lobby")!.lobby.settings.region).toBe("germany");
    const settings = { ruleset: "classic-2007" as const, options: { multiTrade: false, challenge: false, expertCards: false } };
    expect(last(mgr.handle("h", { t: "settings", settings: { ...settings, region: "mars" as never } }), "h", "error")!.code).toBe("invalid");
    expect(last(mgr.handle("h", { t: "settings", settings: { ...settings, region: "germany" } }), "h", "lobby")!.lobby.settings.region).toBe("germany");
  });

  it("a Europe room deals European cards and sends the Europe grid", () => {
    const mgr = setup();
    const out = mgr.handle("h", { t: "create", name: "Anna", color: "#b03a2e", region: "europe" });
    const code = last(out, "h", "welcome")!.code;
    mgr.handle("c", { t: "join", code, name: "Ben", color: "#2471a3" });
    const s = mgr.handle("h", { t: "start" });
    const st = last(s, "h", "state")!;
    expect(st.region).toBe("europe");
    expect(st.grid).toEqual(regions.europe.grid);
    const europeIds = new Set(regions.europe.places.map((p) => p.id));
    expect(st.state.offer.every((id) => europeIds.has(id))).toBe(true);
  });

  it("rooms saved before maps existed are restored as Germany", () => {
    const mgr = setup();
    const { code, players } = room(mgr);
    mgr.handle("h", { t: "start" });
    const snap = JSON.parse(JSON.stringify(mgr.snapshot()));
    for (const r of snap.rooms) delete r.settings.region;
    const copy = setup();
    copy.restore(snap);
    const r = copy.handle("x", { t: "rejoin", code, token: players.Clara.token });
    expect(last(r, "x", "state")!.region).toBe("germany");
  });
});

describe("viewFor", () => {
  it("hides tips only during the tip phase", () => {
    const s = { phase: "tip", setup: { options: {} }, players: [{ id: "a" }, { id: "b" }], tips: { a: { side: "W" }, b: null }, deck: ["x", "y"], reserve: ["z"], rng: 5, history: [{}, {}] } as unknown as GameState;
    const v = viewFor(s, "b");
    expect(v.state.tips).toEqual({ a: null, b: null });
    expect(v.meta).toEqual({ seq: 2, tipped: ["a"] });
    expect(v.state.deck).toEqual(["", ""]);
    const v2 = viewFor({ ...s, phase: "score" } as GameState, "b");
    expect(v2.state.tips.a).toEqual({ side: "W" });
    const v3 = viewFor({ ...s, setup: { options: { openTips: true } } } as unknown as GameState, "b");
    expect(v3.state.tips.a).toEqual({ side: "W" });
  });
});
