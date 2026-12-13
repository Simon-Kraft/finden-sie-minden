// Full-game simulations with random decisions: every game must end, cards are never lost or duplicated,
// figures never share a field (with skipping), and replays are exact.
import { describe, expect, it } from "vitest";
import { defaultEngine as engine } from "../config";
import { nextRandom } from "./rng";
import { quarterOptions, squareOptions, tipForLocation } from "./tip";
import { getCell } from "./grid";
import { activeColors } from "./rules";
import type { GameSetup, GameState, RulesetId, Tip } from "./types";

function randomTip(rand: () => number, limit: number, correct: Tip): Tip {
  const grid = engine.ctx.grid;
  const n = 1 + Math.floor(rand() * limit);
  if (rand() < 0.5) {
    const t: Tip = { side: correct.side };
    if (n >= 2) t.zone = correct.zone;
    if (n >= 3) t.square = correct.square;
    if (n >= 4) t.quarter = correct.quarter;
    return t;
  }
  const t: Tip = { side: rand() < 0.5 ? "W" : "E" };
  if (n >= 2) t.zone = (["N", "M", "S"] as const)[Math.floor(rand() * 3)];
  if (n >= 3) {
    const cells = squareOptions(grid, t.side, t.zone!);
    t.square = cells[Math.floor(rand() * cells.length)].number;
  }
  if (n >= 4) {
    const qs = quarterOptions(grid, t.side, getCell(grid, t.zone!, t.square!)!);
    t.quarter = qs[Math.floor(rand() * qs.length)];
  }
  return t;
}

function catalogSize(s: GameState): number {
  const colors = activeColors(engine.ruleset(s), s.setup.options);
  return engine.ctx.places.filter((p) => colors.some((c) => c.categories.includes(p.category))).length;
}

function play(setup: GameSetup) {
  let rs = setup.seed ^ 0x9e3779b9;
  const rand = () => {
    const [v, n] = nextRandom(rs);
    rs = n;
    return v;
  };
  let s = engine.apply(engine.newGame(setup), { type: "START" });
  const total = catalogSize(s);
  let steps = 0;
  while (s.phase !== "end" && steps++ < 5000) {
    switch (s.phase) {
      case "choose": {
        const inHands = Object.values(s.hands).filter(Boolean).length;
        const kept = s.players.reduce((n, p) => n + p.kept.length, 0);
        expect(s.deck.length + s.discard.length + s.reserve.length + s.offer.length + inHands + kept).toBe(total);
        s = engine.apply(s, { type: "CHOOSE", playerId: s.chooseQueue[0], cardId: s.offer[Math.floor(rand() * s.offer.length)] });
        break;
      }
      case "trade":
        s = engine.apply(s, { type: "TRADE", playerId: s.tradeQueue[0], trade: rand() < 0.3 });
        break;
      case "tip": {
        const pid = engine.currentActor(s)!;
        const sol = engine.place(s.hands[pid]!).solutions[0];
        const correct = tipForLocation(engine.ctx.grid, sol.lat, sol.lon);
        s = engine.apply(s, { type: "TIP", playerId: pid, tip: randomTip(rand, s.stoneLimit[pid], correct) });
        break;
      }
      case "challenge": {
        const pid = s.challengeQueue[0];
        const taken = new Set(Object.values(s.challenges));
        const targets = s.players.filter((p) => p.id !== pid && !taken.has(p.id));
        const target = rand() < 0.5 && targets.length ? targets[Math.floor(rand() * targets.length)].id : null;
        s = engine.apply(s, { type: "CHALLENGE", playerId: pid, targetId: target });
        break;
      }
      case "score":
        s = engine.apply(s, s.scoreQueue.length ? { type: "REVEAL" } : { type: "NEXT_ROUND" });
        if (setup.mode === "multi") {
          const positions = s.players.map((p) => p.position);
          expect(new Set(positions).size).toBe(positions.length);
        }
        break;
      case "finalScoring":
        s = engine.apply(s, { type: "FINAL_SCORING" });
        break;
      default:
        throw new Error(`unexpected phase ${s.phase}`);
    }
  }
  return s;
}

describe("random full games", () => {
  const rulesetsToTest: RulesetId[] = ["classic-2007", "edition-2018"];
  for (const ruleset of rulesetsToTest) {
    it(`${ruleset}: 40 random games with all variants end correctly`, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const max = ruleset === "classic-2007" ? 5 : 6;
        const n = 2 + (seed % (max - 1));
        const setup: GameSetup = {
          ruleset,
          mode: "multi",
          players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, color: "#000" })),
          seed,
          options: { multiTrade: seed % 2 === 0, challenge: seed % 3 !== 0, expertCards: seed % 4 === 0 },
        };
        const s = play(setup);
        expect(s.phase).toBe("end");
        expect(s.final!.winners.length).toBeGreaterThan(0);
        const max_ = Math.max(...s.players.map((p) => p.position));
        for (const w of s.final!.winners) expect(s.players.find((p) => p.id === w)!.position).toBe(max_);
        expect(engine.replay(setup, s.history)).toEqual(s);
      }
    });
  }

  it("solo marathon: 20 random games end with a result", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = play({
        ruleset: seed % 2 ? "classic-2007" : "edition-2018",
        mode: "solo",
        players: [{ id: "me", name: "Ich", color: "#000" }],
        seed,
        options: { multiTrade: true, challenge: false, expertCards: seed % 3 === 0 },
      });
      expect(s.phase).toBe("end");
      expect(s.final!.solo!.rounds).toBeGreaterThan(0);
    }
  });
});
