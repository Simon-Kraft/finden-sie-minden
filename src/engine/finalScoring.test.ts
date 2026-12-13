import { describe, expect, it } from "vitest";
import rulesetsJson from "../config/rulesets.json";
import { colorAwards, completeSets, runFinalScoring } from "./finalScoring";
import { activeColors } from "./rules";
import type { FinalScoringConfig, PlayerState, RulesetConfig, RulesetId } from "./types";

const rulesets = rulesetsJson as unknown as Record<RulesetId, RulesetConfig>;
const classic = rulesets["classic-2007"].finalScoring;
const ed2018 = rulesets["edition-2018"].finalScoring;

// card ids encode their colour: "yellow-1", "orange-2", …
const colorOf = (id: string) => id.split("-")[0];
const cards = (spec: Record<string, number>) =>
  Object.entries(spec).flatMap(([color, n]) => Array.from({ length: n }, (_, i) => `${color}-${i}-${Math.random()}`));

const P = (id: string, position: number, startOrder: number, kept: string[] = [], chips = 0): PlayerState => ({
  id,
  name: id,
  color: "#000",
  position,
  startOrder,
  tradesLeft: 0,
  challengeChips: chips,
  kept,
});

describe("colorAwards classic-2007 (5 fields, tie 2 fields)", () => {
  it("sole majority gets 5", () => {
    expect(colorAwards({ a: 3, b: 1, c: 0 }, classic)).toEqual({ a: 5 });
  });
  it("tie for most: 2 for each involved player", () => {
    expect(colorAwards({ a: 2, b: 2, c: 1 }, classic)).toEqual({ a: 2, b: 2 });
  });
  it("nobody has the colour: nothing", () => {
    expect(colorAwards({ a: 0, b: 0 }, classic)).toEqual({});
  });
});

describe("colorAwards edition-2018 (3/2, ties 2/1)", () => {
  it("first 3, second 2", () => {
    expect(colorAwards({ a: 4, b: 2, c: 1 }, ed2018)).toEqual({ a: 3, b: 2 });
  });
  it("several firsts: 2 each and no second place", () => {
    expect(colorAwards({ a: 3, b: 3, c: 2 }, ed2018)).toEqual({ a: 2, b: 2 });
  });
  it("sole first and several seconds: 3 and 1 each", () => {
    expect(colorAwards({ a: 3, b: 1, c: 1, d: 0 }, ed2018)).toEqual({ a: 3, b: 1, c: 1 });
  });
  it("only one player has the colour: just first place", () => {
    expect(colorAwards({ a: 1, b: 0 }, ed2018)).toEqual({ a: 3 });
  });
});

describe("completeSets", () => {
  it("counts the minimum over all set colours", () => {
    expect(completeSets({ yellow: 2, red: 3, blue: 2 }, ["yellow", "red", "blue"])).toBe(2);
    expect(completeSets({ yellow: 2, red: 3, blue: 0 }, ["yellow", "red", "blue"])).toBe(0);
    expect(completeSets({ yellow: 2, red: 3, blue: 2, purple: 1 }, ["yellow", "red", "blue", "purple"])).toBe(1);
  });
});

describe("runFinalScoring", () => {
  it("classic-2007: colours in order yellow, orange, green; the player further back moves first", () => {
    const colors = activeColors(rulesets["classic-2007"], { expertCards: false });
    const players = [
      P("a", 30, 0, cards({ yellow: 2, orange: 1 })),
      P("b", 20, 1, cards({ yellow: 1, orange: 1, green: 3 })),
    ];
    const { players: out, awards } = runFinalScoring({
      players,
      colors,
      colorOf,
      config: classic as FinalScoringConfig,
      skipOccupied: true,
      scoreChallengeChips: false,
    });
    // yellow: a +5 (30->35); orange tie: b first (20->22), then a (35->37); green: b +5 (22->27)
    expect(awards.map((a) => `${a.reason}:${a.playerId}:${a.move.from}->${a.move.to}`)).toEqual([
      "yellow:a:30->35",
      "orange:b:20->22",
      "orange:a:35->37",
      "green:b:22->27",
    ]);
    expect(out.find((p) => p.id === "a")!.position).toBe(37);
  });

  it("movement in the final scoring also skips occupied fields", () => {
    const colors = activeColors(rulesets["classic-2007"], { expertCards: false });
    const players = [P("a", 10, 0, cards({ yellow: 1 })), P("b", 12, 1)];
    const { players: out } = runFinalScoring({
      players,
      colors,
      colorOf,
      config: classic as FinalScoringConfig,
      skipOccupied: true,
      scoreChallengeChips: false,
    });
    expect(out.find((p) => p.id === "a")!.position).toBe(16); // 11,13,14,15,16 (12 skipped)
  });

  it("classic-2007 with challenge variant: remaining chips first, 1 field each", () => {
    const colors = activeColors(rulesets["classic-2007"], { expertCards: false });
    const players = [P("a", 10, 0, [], 2), P("b", 20, 1, [], 0)];
    const { awards } = runFinalScoring({
      players,
      colors,
      colorOf,
      config: classic as FinalScoringConfig,
      skipOccupied: true,
      scoreChallengeChips: true,
    });
    expect(awards).toHaveLength(1);
    expect(awards[0]).toMatchObject({ playerId: "a", reason: "chips", points: 2 });
  });

  it("edition-2018: ranked points plus 3 per complete set", () => {
    const colors = activeColors(rulesets["edition-2018"], { expertCards: false });
    const players = [
      P("a", 30, 0, cards({ yellow: 2, red: 2, blue: 2 })),
      P("b", 25, 1, cards({ yellow: 1, red: 3, blue: 1 })),
      P("c", 20, 2, cards({ blue: 1 })),
    ];
    const { awards } = runFinalScoring({
      players,
      colors,
      colorOf,
      config: ed2018 as FinalScoringConfig,
      skipOccupied: false,
      scoreChallengeChips: false,
    });
    const total = (id: string) => awards.filter((a) => a.playerId === id).reduce((s, a) => s + a.points, 0);
    // yellow: a 3, b 2 | red: b 3, a 2 | blue: a 3, b+c 1 each | sets: a 2×3, b 1×3
    expect(total("a")).toBe(3 + 2 + 3 + 6);
    expect(total("b")).toBe(2 + 3 + 1 + 3);
    expect(total("c")).toBe(1);
  });
});
