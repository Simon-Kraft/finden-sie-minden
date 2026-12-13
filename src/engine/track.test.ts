import { describe, expect, it } from "vitest";
import rulesetsJson from "../config/rulesets.json";
import { advance, applyMove, backToFront, leaders } from "./track";
import { activeColors, colorForCategory, deckSize, keepsCard } from "./rules";
import type { PlayerState, RulesetConfig, RulesetId } from "./types";

const rulesets = rulesetsJson as unknown as Record<RulesetId, RulesetConfig>;

const P = (id: string, position: number, startOrder: number): PlayerState => ({
  id,
  name: id,
  color: "#000",
  position,
  startOrder,
  tradesLeft: 1,
  challengeChips: 0,
  kept: [],
});

describe("advance (skipping occupied fields)", () => {
  it("moves one field per stone on a free track", () => {
    const players = [P("a", 3, 0), P("b", 10, 1)];
    expect(advance(players, "a", 4, true, "tip").to).toBe(7);
  });

  it("skips fields occupied by opponents; they do not count", () => {
    // a on 3, opponents on 4 and 6 -> 3 steps: 5, 7, 8
    const players = [P("a", 3, 0), P("b", 4, 1), P("c", 6, 2)];
    expect(advance(players, "a", 3, true, "tip").to).toBe(8);
  });

  it("skips a whole block of occupied fields", () => {
    const players = [P("a", 1, 0), P("b", 2, 1), P("c", 3, 2), P("d", 4, 3)];
    expect(advance(players, "a", 1, true, "tip").to).toBe(5);
  });

  it("does not skip when skipping is disabled", () => {
    const players = [P("a", 3, 0), P("b", 4, 1)];
    expect(advance(players, "a", 1, false, "tip").to).toBe(4);
  });

  it("keeps counting past the end of the drawn track", () => {
    const players = [P("a", 39, 0), P("b", 40, 1)];
    expect(advance(players, "a", 3, true, "tip").to).toBe(43);
  });

  it("applyMove is immutable", () => {
    const players = [P("a", 3, 0)];
    const moved = applyMove(players, { playerId: "a", steps: 1, from: 3, to: 4, reason: "tip" });
    expect(players[0].position).toBe(3);
    expect(moved[0].position).toBe(4);
  });
});

describe("backToFront ordering", () => {
  it("orders by position, lowest first", () => {
    const players = [P("a", 9, 0), P("b", 2, 1), P("c", 5, 2)];
    expect(backToFront(players).map((p) => p.id)).toEqual(["b", "c", "a"]);
  });
  it("on a tie, the player further back in the start order goes first", () => {
    const players = [P("a", 4, 0), P("b", 4, 1), P("c", 4, 2), P("d", 1, 3)];
    expect(backToFront(players).map((p) => p.id)).toEqual(["d", "c", "b", "a"]);
  });
  it("leaders returns all players on the front-most field", () => {
    expect(leaders([P("a", 9, 0), P("b", 9, 1), P("c", 2, 2)])).toEqual(["a", "b"]);
  });
});

describe("keeping cards per ruleset", () => {
  const cases: [RulesetId, string, number][] = [
    ["classic-2007", "city_large", 4],
    ["classic-2007", "place", 3],
    ["classic-2007", "nature", 2],
    ["classic-2007", "water", 2],
    ["classic-2007", "sight_expert", 3],
    ["edition-2018", "city_large", 4],
    ["edition-2018", "place", 3],
    ["edition-2018", "water", 2],
    ["edition-2018", "sight_expert", 2],
  ];
  it.each(cases)("%s / %s: keep with >= %i correct stones", (rs, cat, min) => {
    const color = colorForCategory(rulesets[rs], cat as never)!;
    expect(keepsCard(color, min, true)).toBe(true);
    expect(keepsCard(color, min - 1, true)).toBe(false);
    expect(keepsCard(color, 4, false)).toBe(false);
  });

  it("maps categories onto colours", () => {
    expect(colorForCategory(rulesets["classic-2007"], "water")!.key).toBe("green");
    expect(colorForCategory(rulesets["edition-2018"], "water")!.key).toBe("blue");
    expect(colorForCategory(rulesets["edition-2018"], "place")!.key).toBe("red");
  });

  it("the optional colour is only active with expertCards", () => {
    expect(activeColors(rulesets["classic-2007"], { expertCards: false }).map((c) => c.key)).toEqual(["yellow", "orange", "green"]);
    expect(activeColors(rulesets["edition-2018"], { expertCards: true }).map((c) => c.key)).toEqual(["yellow", "red", "blue", "purple"]);
  });
});

describe("deckSize", () => {
  it("uses half the catalogue, at least minSize, at most the catalogue", () => {
    expect(deckSize(200, 0.5, 60)).toBe(100);
    expect(deckSize(100, 0.5, 60)).toBe(60);
    expect(deckSize(40, 0.5, 60)).toBe(40);
  });
});
