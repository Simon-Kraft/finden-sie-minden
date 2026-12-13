import { describe, expect, it } from "vitest";
import gridJson from "../config/grid.json";
import { buildGrid } from "./grid";
import { evaluateTip, nextStageFromPoint, quarterOptions, squareOptions, stoneCount, tipForLocation, truncateTip, validateTip } from "./tip";
import { getCell } from "./grid";
import { formatCoord, formatLocation } from "./format";
import type { GridConfig, Tip } from "./types";

const grid = buildGrid(gridJson as unknown as GridConfig);
const minden = [{ lat: 52.2895, lon: 8.9145 }]; // W N N12 C

describe("stoneCount / truncateTip", () => {
  it("counts consecutive stages", () => {
    expect(stoneCount({ side: "W" })).toBe(1);
    expect(stoneCount({ side: "W", zone: "N" })).toBe(2);
    expect(stoneCount({ side: "W", zone: "N", square: 12 })).toBe(3);
    expect(stoneCount({ side: "W", zone: "N", square: 12, quarter: "C" })).toBe(4);
  });
  it("truncates", () => {
    expect(truncateTip({ side: "W", zone: "N", square: 12, quarter: "C" }, 2)).toEqual({ side: "W", zone: "N" });
  });
});

describe("validateTip", () => {
  it("accepts valid tips of 1–4 stones", () => {
    expect(validateTip(grid, { side: "W" })).toBeNull();
    expect(validateTip(grid, { side: "W", zone: "N", square: 12, quarter: "C" })).toBeNull();
  });
  it("rejects skipped stages, unknown squares and squares on the wrong side", () => {
    expect(validateTip(grid, { side: "W", square: 3 } as Tip)).toMatch(/ohne Zone/);
    expect(validateTip(grid, { side: "W", zone: "N", quarter: "A" } as Tip)).toMatch(/ohne Planquadrat/);
    expect(validateTip(grid, { side: "W", zone: "M", square: 11 })).toMatch(/existiert nicht/);
    expect(validateTip(grid, { side: "W", zone: "M", square: 3 })).toMatch(/Seite/);
    expect(validateTip(grid, { side: "X" } as unknown as Tip)).toMatch(/Pflicht/);
  });
  it("respects a reduced stone limit (after trading a stone)", () => {
    expect(validateTip(grid, { side: "W", zone: "N", square: 12, quarter: "C" }, 3)).toMatch(/Höchstens 3/);
  });
});

describe("evaluateTip", () => {
  it("is correct only if ALL placed stones are correct", () => {
    expect(evaluateTip(grid, { side: "W" }, minden).correct).toBe(true);
    expect(evaluateTip(grid, { side: "W", zone: "N", square: 12, quarter: "C" }, minden)).toMatchObject({
      correct: true,
      stones: 4,
      stages: [true, true, true, true],
    });
    const wrongQuarter = evaluateTip(grid, { side: "W", zone: "N", square: 12, quarter: "D" }, minden);
    expect(wrongQuarter.correct).toBe(false);
    expect(wrongQuarter.stages).toEqual([true, true, true, false]);
    const wrongSide = evaluateTip(grid, { side: "E" }, minden);
    expect(wrongSide.correct).toBe(false);
  });

  it("judges the square only together with the zone", () => {
    // Square 12 exists in Nord and Süd; in Süd it is wrong.
    const e = evaluateTip(grid, { side: "W", zone: "S", square: 12 }, minden);
    expect(e.stages).toEqual([true, false, false]);
  });

  it("accepts a tip that matches ONE of several solutions (e.g. Hamburg on 10°E)", () => {
    const hamburg = [
      { lat: 53.5503, lon: 9.9922 },
      { lat: 53.553, lon: 10.0067 },
    ];
    const west = evaluateTip(grid, tipForLocation(grid, 53.5503, 9.9922), hamburg);
    const east = evaluateTip(grid, tipForLocation(grid, 53.553, 10.0067), hamburg);
    expect(west.correct && east.correct).toBe(true);
    expect(west.solutionIndex).toBe(0);
    expect(east.solutionIndex).toBe(1);
  });

  it("does not mix stages of different solutions", () => {
    // Solution A: West/Nord, solution B: East/Mitte. Tip West + Mitte matches neither completely.
    const sols = [
      { lat: 53, lon: 9 },
      { lat: 51, lon: 11 },
    ];
    expect(evaluateTip(grid, { side: "W", zone: "M" }, sols).correct).toBe(false);
  });
});

describe("tip building helpers", () => {
  it("offers only squares and quarters on the chosen side", () => {
    expect(squareOptions(grid, "W", "M").map((c) => c.number)).toEqual([1, 2, 6, 7]);
    expect(quarterOptions(grid, "W", getCell(grid, "M", 2)!)).toEqual(["A", "B", "C", "D"]);
  });
  it("derives the next stage from a map click and refuses clicks outside the chosen area", () => {
    expect(nextStageFromPoint(grid, {}, 52.29, 8.91)).toEqual({ side: "W" });
    expect(nextStageFromPoint(grid, { side: "W" }, 52.29, 8.91)).toEqual({ side: "W", zone: "N" });
    expect(nextStageFromPoint(grid, { side: "W", zone: "N" }, 52.29, 8.91)).toEqual({ side: "W", zone: "N", square: 12 });
    expect(nextStageFromPoint(grid, { side: "W", zone: "N" }, 52.29, 12)).toBeNull(); // East side
    expect(nextStageFromPoint(grid, { side: "W", zone: "N", square: 12 }, 52.29, 8.91)).toEqual({
      side: "W",
      zone: "N",
      square: 12,
      quarter: "C",
    });
  });
});

describe("format", () => {
  it("formats coordinates and locations in German", () => {
    expect(formatCoord(52.2895, 8.9145)).toBe("52,29°N, 8,91°E");
    const t = tipForLocation(grid, 52.2895, 8.9145);
    expect(t).toEqual({ side: "W", zone: "N", square: 12, quarter: "C" });
    expect(formatLocation({ side: "W", zone: "N", square: 12, squareLabel: "N12", quarter: "C", clamped: false })).toBe(
      "West · Nord · Planquadrat N12 · Viertel C",
    );
  });
});
