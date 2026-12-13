import { describe, expect, it } from "vitest";
import gridJson from "../config/grid.json";
import rulesetsJson from "../config/rulesets.json";
import trackJson from "../config/track.json";
import gameJson from "../config/game.json";
import { buildGrid } from "./grid";
import { createEngine, EngineError, type Engine, type EngineContext, type TrackConfigFile } from "./game";
import { tipForLocation } from "./tip";
import type { GameOptions, GameRulesConfig, GameSetup, GameState, GridConfig, Place, RulesetConfig, RulesetId, Tip } from "./types";

const grid = buildGrid(gridJson as unknown as GridConfig);
const rulesets = rulesetsJson as unknown as Record<RulesetId, RulesetConfig>;
const baseTrack = trackJson as unknown as TrackConfigFile;
const baseRules = gameJson as unknown as GameRulesConfig;

// Small synthetic catalogue: points well inside their squares.
const coords: [number, number][] = [
  [52.29, 8.91], [51.05, 13.74], [48.6, 11.6], [53.5, 7.5], [50.5, 7.0], [54.3, 10.5],
  [49.5, 9.0], [51.5, 11.0], [52.5, 13.0], [48.0, 8.0], [50.3, 12.5], [53.0, 11.5],
];
const categories: Place["category"][] = ["city_large", "place", "nature", "water"];
const PLACES: Place[] = coords.map(([lat, lon], i) => ({
  id: `p${i}`,
  name: `Ort ${i}`,
  category: categories[i % categories.length],
  solutions: [{ lat, lon }],
}));

function makeEngine(over: { track?: Partial<TrackConfigFile["default"]>; places?: Place[]; rules?: Partial<GameRulesConfig> } = {}): Engine {
  const ctx: EngineContext = {
    places: over.places ?? PLACES,
    grid,
    rulesets,
    track: { default: { ...baseTrack.default, ...(over.track ?? {}) } },
    rules: { ...baseRules, deck: { fraction: 1, minSize: 1000, onEmpty: "reshuffle-discard" }, ...(over.rules ?? {}) },
  };
  return createEngine(ctx);
}

const OPTS: GameOptions = { multiTrade: false, challenge: false, expertCards: false };

function setup(n: number, extra: Partial<GameSetup> = {}): GameSetup {
  return {
    ruleset: "classic-2007",
    mode: n === 1 ? "solo" : "multi",
    players: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Spieler ${i}`, color: "#123456" })),
    seed: 42,
    options: OPTS,
    ...extra,
  };
}

const perfect = (e: Engine, cardId: string, stones = 4): Tip => {
  const s = e.place(cardId).solutions[0];
  const t = tipForLocation(e.ctx.grid, s.lat, s.lon);
  return [{ side: t.side }, { side: t.side, zone: t.zone }, { side: t.side, zone: t.zone, square: t.square }, t][stones - 1];
};
const wrong = (e: Engine, cardId: string): Tip => {
  const s = e.place(cardId).solutions[0];
  return { side: tipForLocation(e.ctx.grid, s.lat, s.lon).side === "W" ? "E" : "W" };
};

/** choose (first offered card), no trades, tips via callback, pass challenges, reveal everything */
function playRound(e: Engine, s: GameState, tipFor: (pid: string, cardId: string) => Tip): GameState {
  while (s.phase === "choose") s = e.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[0] });
  while (s.phase === "trade") s = e.apply(s, { type: "TRADE", playerId: s.tradeQueue[0], trade: false });
  for (const p of s.players) s = e.apply(s, { type: "TIP", playerId: p.id, tip: tipFor(p.id, s.hands[p.id]!) });
  while (s.phase === "challenge") s = e.apply(s, { type: "CHALLENGE", playerId: s.challengeQueue[0], targetId: null });
  while (s.scoreQueue.length > 0) s = e.apply(s, { type: "REVEAL" });
  return s;
}

const pos = (s: GameState, id: string) => s.players.find((p) => p.id === id)!.position;

describe("setup", () => {
  it("places players on the start fields by start order (index 0 in front)", () => {
    const e = makeEngine();
    const s = e.newGame(setup(3));
    expect(s.players.map((p) => p.position)).toEqual([3, 2, 1]);
    expect(s.players.every((p) => p.tradesLeft === 1)).toBe(true);
    expect(e.newGame(setup(3, { ruleset: "edition-2018" })).players[0].tradesLeft).toBe(2);
  });
  it("enforces the player limits of the ruleset", () => {
    const e = makeEngine();
    expect(() => e.newGame(setup(6))).toThrow(EngineError);
    expect(() => e.newGame(setup(6, { ruleset: "edition-2018" }))).not.toThrow();
  });
  it("builds a deck of half the catalogue (min size) and keeps the rest as reserve", () => {
    const e = makeEngine({ rules: { deck: { fraction: 0.5, minSize: 4, onEmpty: "reshuffle-discard" } } });
    const s = e.newGame(setup(2));
    expect(s.deck).toHaveLength(6);
    expect(s.reserve).toHaveLength(6);
  });
  it("is deterministic for a given seed", () => {
    const e = makeEngine();
    expect(e.newGame(setup(2)).deck).toEqual(e.newGame(setup(2)).deck);
    expect(e.newGame(setup(2)).deck).not.toEqual(e.newGame(setup(2, { seed: 7 })).deck);
  });
});

describe("choose phase", () => {
  it("deals one card per player; the player furthest back chooses first, the leader gets the rest", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(3)), { type: "START" });
    expect(s.phase).toBe("choose");
    expect(s.offer).toHaveLength(3);
    expect(s.chooseQueue).toEqual(["s2", "s1", "s0"]);
    const [c0, c1, c2] = s.offer;
    expect(() => e.apply(s, { type: "CHOOSE", playerId: "s0", cardId: c0 })).toThrow(/nicht mit Wählen dran/);
    s = e.apply(s, { type: "CHOOSE", playerId: "s2", cardId: c2 });
    s = e.apply(s, { type: "CHOOSE", playerId: "s1", cardId: c0 });
    expect(s.hands).toEqual({ s2: c2, s1: c0, s0: c1 });
    expect(s.phase).toBe("trade");
  });

  it("on equal positions the player further back in the start order chooses first", () => {
    const e = makeEngine({ track: { startPositions: { "3": [2, 2, 1] } } });
    const s = e.apply(e.newGame(setup(3)), { type: "START" });
    expect(s.chooseQueue).toEqual(["s2", "s1", "s0"]);
    const e2 = makeEngine({ track: { startPositions: { "3": [1, 1, 1] } } });
    expect(e2.apply(e2.newGame(setup(3)), { type: "START" }).chooseQueue).toEqual(["s2", "s1", "s0"]);
  });

  it("does not mutate the input state", () => {
    const e = makeEngine();
    const s = e.apply(e.newGame(setup(2)), { type: "START" });
    const copy = structuredClone(s);
    e.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[0] });
    expect(s).toEqual(copy);
  });
});

describe("trade phase", () => {
  it("goes back to front; trading uses the chip, discards the card and draws the top card", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = e.apply(s, { type: "CHOOSE", playerId: "s1", cardId: s.offer[0] });
    expect(s.tradeQueue).toEqual(["s1", "s0"]);
    const old = s.hands.s1!;
    const top = s.deck[0];
    s = e.apply(s, { type: "TRADE", playerId: "s1", trade: true });
    expect(s.hands.s1).toBe(top);
    expect(s.discard).toContain(old);
    expect(s.players.find((p) => p.id === "s1")!.tradesLeft).toBe(0);
    s = e.apply(s, { type: "TRADE", playerId: "s0", trade: false });
    expect(s.phase).toBe("tip");
    expect(s.players.find((p) => p.id === "s0")!.tradesLeft).toBe(1);
  });

  it("players without trades are skipped; with multi-trade they may trade a stone instead", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = e.apply(s, { type: "CHOOSE", playerId: "s1", cardId: s.offer[0] });
    s = e.apply(s, { type: "TRADE", playerId: "s1", trade: true });
    s = e.apply(s, { type: "TRADE", playerId: "s0", trade: true });
    s = playRound(e, s, (_p, c) => wrong(e, c));
    s = e.apply(s, { type: "NEXT_ROUND" });
    while (s.phase === "choose") s = e.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[0] });
    expect(s.phase).toBe("tip"); // nobody can trade any more

    const m = makeEngine();
    let t = m.apply(m.newGame(setup(2, { options: { ...OPTS, multiTrade: true } })), { type: "START" });
    t = m.apply(t, { type: "CHOOSE", playerId: "s1", cardId: t.offer[0] });
    t = m.apply(t, { type: "TRADE", playerId: "s1", trade: true }); // chip
    t = m.apply(t, { type: "TRADE", playerId: "s0", trade: false });
    t = m.apply(t, { type: "TIP", playerId: "s0", tip: wrong(m, t.hands.s0!) });
    t = m.apply(t, { type: "TIP", playerId: "s1", tip: wrong(m, t.hands.s1!) });
    while (t.scoreQueue.length) t = m.apply(t, { type: "REVEAL" });
    t = m.apply(t, { type: "NEXT_ROUND" });
    while (t.phase === "choose") t = m.apply(t, { type: "CHOOSE", playerId: t.chooseQueue[0], cardId: t.offer[0] });
    expect(t.tradeQueue).toContain("s1");
    while (t.phase === "trade") t = m.apply(t, { type: "TRADE", playerId: t.tradeQueue[0], trade: t.tradeQueue[0] === "s1" });
    expect(t.stoneLimit.s1).toBe(3);
    expect(() => m.apply(t, { type: "TIP", playerId: "s1", tip: perfect(m, t.hands.s1!, 4) })).toThrow(/Höchstens 3/);
    expect(() => m.apply(t, { type: "TIP", playerId: "s1", tip: perfect(m, t.hands.s1!, 3) })).not.toThrow();
  });
});

describe("tip + score", () => {
  it("tips are accepted once per player; scoring starts when all have tipped", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = e.apply(s, { type: "CHOOSE", playerId: "s1", cardId: s.offer[0] });
    while (s.phase === "trade") s = e.apply(s, { type: "TRADE", playerId: s.tradeQueue[0], trade: false });
    s = e.apply(s, { type: "TIP", playerId: "s0", tip: { side: "W" } });
    expect(() => e.apply(s, { type: "TIP", playerId: "s0", tip: { side: "E" } })).toThrow(/bereits/);
    expect(s.phase).toBe("tip");
    s = e.apply(s, { type: "TIP", playerId: "s1", tip: { side: "E" } });
    expect(s.phase).toBe("score");
    expect(s.scoreQueue).toEqual(["s1", "s0"]);
  });

  it("correct tip: advance one field per stone skipping opponents; wrong tip: stay", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(3)), { type: "START" }); // positions s0=3, s1=2, s2=1
    s = playRound(e, s, (pid, c) => (pid === "s2" ? perfect(e, c, 4) : pid === "s1" ? perfect(e, c, 2) : wrong(e, c)));
    // order: s2 (1) -> 4 stones: 2(occ),3(occ) skipped -> 4,5,6,7  => 7
    // then s1 (2) -> 2 stones: 3(occ) skipped, 4, 5 => 5
    // s0 wrong: stays on 3
    expect(pos(s, "s2")).toBe(7);
    expect(pos(s, "s1")).toBe(5);
    expect(pos(s, "s0")).toBe(3);
    const r = s.roundResults;
    expect(r.map((x) => x.playerId)).toEqual(["s2", "s1", "s0"]);
    expect(r[0].move).toMatchObject({ from: 1, to: 7, steps: 4 });
    expect(r[2].move).toBeNull();
  });

  it("keeps the card only with enough correct stones for its colour, otherwise discards it", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = playRound(e, s, (pid, c) => (pid === "s0" ? perfect(e, c, 4) : perfect(e, c, 1)));
    const r0 = s.roundResults.find((r) => r.playerId === "s0")!;
    const r1 = s.roundResults.find((r) => r.playerId === "s1")!;
    expect(r0.kept).toBe(true); // 4 stones always enough
    expect(s.players.find((p) => p.id === "s0")!.kept).toEqual([r0.cardId]);
    expect(r1.kept).toBe(false); // 1 stone never enough
    expect(s.discard).toContain(r1.cardId);
  });

  it("a card with several solutions is correct if the tip fits one of them", () => {
    const multi: Place = {
      id: "multi",
      name: "Grenzort",
      category: "city_large",
      solutions: [
        { lat: 53.55, lon: 9.99 },
        { lat: 53.55, lon: 10.01 },
      ],
    };
    const e = makeEngine({ places: [multi, { ...multi, id: "multi2" }] });
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = playRound(e, s, (pid) => (pid === "s0" ? { side: "W" } : { side: "E" }));
    expect(s.roundResults.every((r) => r.evaluation.correct)).toBe(true);
  });
});

describe("game end", () => {
  it("entering the end zone finishes the round, then final scoring follows", () => {
    const e = makeEngine({ track: { endZoneStart: 6 } });
    let s = e.apply(e.newGame(setup(2)), { type: "START" }); // s0=2, s1=1
    while (s.phase === "choose") s = e.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[0] });
    while (s.phase === "trade") s = e.apply(s, { type: "TRADE", playerId: s.tradeQueue[0], trade: false });
    s = e.apply(s, { type: "TIP", playerId: "s0", tip: perfect(e, s.hands.s0!, 1) });
    s = e.apply(s, { type: "TIP", playerId: "s1", tip: perfect(e, s.hands.s1!, 4) });
    s = e.apply(s, { type: "REVEAL" }); // s1: 1 -> (2 occupied) 3,4,5,6
    expect(pos(s, "s1")).toBe(6);
    expect(s.endTriggered).toBe(true);
    expect(s.phase).toBe("score");
    expect(() => e.apply(s, { type: "NEXT_ROUND" })).toThrow(/Erst alle Tipps/);
    s = e.apply(s, { type: "REVEAL" }); // s0 still gets scored
    expect(pos(s, "s0")).toBe(3);
    s = e.apply(s, { type: "NEXT_ROUND" });
    expect(s.phase).toBe("finalScoring");
    s = e.apply(s, { type: "FINAL_SCORING" });
    expect(s.phase).toBe("end");
    // s1 kept a 4-stone card -> majority in its colour -> +5
    expect(s.final!.winners).toEqual(["s1"]);
    expect(pos(s, "s1")).toBe(11);
  });

  it("ties on the front-most field produce several winners", () => {
    const e = makeEngine({ track: { endZoneStart: 3, skipOccupied: false, startPositions: { "2": [2, 2] } } });
    let s = e.apply(e.newGame(setup(2)), { type: "START" }); // both on 2
    s = playRound(e, s, (_pid, c) => perfect(e, c, 1)); // both -> 3, nobody keeps a card
    s = e.apply(s, { type: "NEXT_ROUND" });
    s = e.apply(s, { type: "FINAL_SCORING" });
    expect(s.final!.winners.sort()).toEqual(["s0", "s1"]);
  });
});

describe("deck handling", () => {
  it("an empty deck is refilled by shuffling the discard pile", () => {
    const e = makeEngine({ places: PLACES.slice(0, 4) });
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = playRound(e, s, (_p, c) => wrong(e, c));
    s = e.apply(s, { type: "NEXT_ROUND" });
    expect(s.deck).toHaveLength(0);
    s = playRound(e, s, (_p, c) => wrong(e, c));
    expect(s.discard).toHaveLength(4);
    s = e.apply(s, { type: "NEXT_ROUND" });
    expect(s.phase).toBe("choose");
    expect(s.offer).toHaveLength(2);
    expect(s.deck).toHaveLength(2);
    expect(s.discard).toHaveLength(0);
  });

  it("if no cards are left at all, the game goes to final scoring", () => {
    const e = makeEngine({ places: PLACES.slice(0, 2) });
    let s = e.apply(e.newGame(setup(2)), { type: "START" });
    s = playRound(e, s, (_p, c) => perfect(e, c, 4)); // both keep their card
    s = e.apply(s, { type: "NEXT_ROUND" });
    expect(s.phase).toBe("finalScoring");
    expect(s.outOfCards).toBe(true);
  });
});

describe("challenge variant", () => {
  const opts = { ...OPTS, challenge: true };

  it("challenger right: +1 field and chip back; challenger wrong: target keeps the chip", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(3, { options: opts })), { type: "START" }); // s0=3,s1=2,s2=1
    while (s.phase === "choose") s = e.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[0] });
    while (s.phase === "trade") s = e.apply(s, { type: "TRADE", playerId: s.tradeQueue[0], trade: false });
    s = e.apply(s, { type: "TIP", playerId: "s0", tip: wrong(e, s.hands.s0!) });
    s = e.apply(s, { type: "TIP", playerId: "s1", tip: perfect(e, s.hands.s1!, 1) });
    s = e.apply(s, { type: "TIP", playerId: "s2", tip: perfect(e, s.hands.s2!, 1) });
    expect(s.phase).toBe("challenge");
    expect(s.challengeQueue).toEqual(["s2", "s1", "s0"]);
    s = e.apply(s, { type: "CHALLENGE", playerId: "s2", targetId: "s0" }); // s0 is wrong
    expect(() => e.apply(s, { type: "CHALLENGE", playerId: "s1", targetId: "s0" })).toThrow(/bereits/);
    s = e.apply(s, { type: "CHALLENGE", playerId: "s1", targetId: "s2" }); // s2 is right
    s = e.apply(s, { type: "CHALLENGE", playerId: "s0", targetId: null });
    expect(s.phase).toBe("score");
    while (s.scoreQueue.length) s = e.apply(s, { type: "REVEAL" });
    const chips = Object.fromEntries(s.players.map((p) => [p.id, p.challengeChips]));
    expect(chips).toEqual({ s0: 1, s1: 0, s2: 2 });
    const r0 = s.roundResults.find((r) => r.playerId === "s0")!;
    expect(r0.challengedBy).toBe("s2");
    expect(r0.challengeOutcome).toBe("upheld");
    expect(r0.challengerMove).not.toBeNull();
    expect(s.roundResults.find((r) => r.playerId === "s2")!.challengeOutcome).toBe("rejected");
  });

  it("is not available in solo games", () => {
    const e = makeEngine();
    const s = e.newGame(setup(1, { options: opts }));
    expect(s.players[0].challengeChips).toBe(0);
  });
});

describe("solo marathon", () => {
  it("plays until the end zone and reports rounds and card points", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(1)), { type: "START" });
    expect(s.players[0].position).toBe(1);
    let guard = 0;
    while (s.phase !== "finalScoring" && guard++ < 100) {
      s = playRound(e, s, (_p, c) => perfect(e, c, 4));
      s = e.apply(s, { type: "NEXT_ROUND" });
    }
    s = e.apply(s, { type: "FINAL_SCORING" });
    expect(s.phase).toBe("end");
    expect(s.final!.solo).toMatchObject({ rounds: 9, reachedEnd: true }); // 1 + 9×4 = 37 >= 34
    const pts = s.players[0].kept.reduce((sum, id) => sum + e.cardColor(s, id).keepMinStones, 0);
    expect(s.final!.solo!.cardPoints).toBe(pts);
    expect(s.players[0].kept).toHaveLength(9);
  });

  it("stops after the maximum number of rounds", () => {
    const e = makeEngine({ rules: { solo: { maxRounds: 3, dailyCount: 5 } } });
    let s = e.apply(e.newGame(setup(1)), { type: "START" });
    for (let i = 0; i < 3; i++) {
      s = playRound(e, s, (_p, c) => wrong(e, c));
      s = e.apply(s, { type: "NEXT_ROUND" });
    }
    expect(s.phase).toBe("finalScoring");
    s = e.apply(s, { type: "FINAL_SCORING" });
    expect(s.final!.solo).toMatchObject({ rounds: 3, reachedEnd: false, cardPoints: 0 });
  });
});

describe("serialisation", () => {
  it("replaying the action history reproduces the exact state", () => {
    const e = makeEngine();
    let s = e.apply(e.newGame(setup(3, { options: { ...OPTS, challenge: true } })), { type: "START" });
    for (let i = 0; i < 4; i++) {
      s = playRound(e, s, (pid, c) => (pid === "s1" ? wrong(e, c) : perfect(e, c, 2)));
      s = e.apply(s, { type: "NEXT_ROUND" });
    }
    const json = JSON.parse(JSON.stringify(s)) as GameState;
    expect(e.replay(json.setup, json.history)).toEqual(s);
  });
});
