import { describe, expect, it } from "vitest";
import gridJson from "../config/grid.json";
import { buildGrid, cellsInZone, getCell, locate, quarterOf, quarterRect } from "./grid";
import type { GridConfig } from "./types";

const config = gridJson as unknown as GridConfig;
const grid = buildGrid(config);

describe("buildGrid (default config)", () => {
  it("creates 15 / 10 / 15 squares for Nord / Mitte / Süd", () => {
    expect(cellsInZone(grid, "N")).toHaveLength(15);
    expect(cellsInZone(grid, "M")).toHaveLength(10);
    expect(cellsInZone(grid, "S")).toHaveLength(15);
  });

  it("numbers squares row-major from the top-left and labels them N1…, M1…, S1…", () => {
    const m1 = getCell(grid, "M", 1)!;
    const m5 = getCell(grid, "M", 5)!;
    const m6 = getCell(grid, "M", 6)!;
    expect(m1.label).toBe("M1");
    expect(m1.lonMin).toBe(5.8);
    expect(m1.latMax).toBe(52);
    expect(m5.lonMax).toBe(15.1);
    expect(m6.latMax).toBe(51);
    expect(m6.lonMin).toBe(5.8);
  });

  it("puts a column edge exactly on the 10th meridian; every square lies on one side", () => {
    for (const c of grid.cells) expect(c.sides).toHaveLength(1);
    expect(cellsInZone(grid, "M").filter((c) => c.sides[0] === "W")).toHaveLength(4);
    expect(cellsInZone(grid, "M").filter((c) => c.sides[0] === "E")).toHaveLength(6);
    expect(grid.cells.some((c) => c.lonMin === 10)).toBe(true);
  });

  it("keeps squares roughly square (aspect ratio in km between 0.6 and 1.6)", () => {
    for (const c of grid.cells) {
      const midLat = (c.latMin + c.latMax) / 2;
      const w = (c.lonMax - c.lonMin) * Math.cos((midLat * Math.PI) / 180);
      const h = c.latMax - c.latMin;
      expect(w / h).toBeGreaterThan(0.6);
      expect(w / h).toBeLessThan(1.6);
    }
  });
});

describe("locate: boundary rules (boundary belongs to the north/east side)", () => {
  it("exactly on 10°E is East, just west of it is West", () => {
    expect(locate(grid, 51, 10).side).toBe("E");
    expect(locate(grid, 51, 9.999999).side).toBe("W");
  });

  it("exactly on 52°N is Nord, exactly on 50°N is Mitte, below is Süd", () => {
    expect(locate(grid, 52, 9).zone).toBe("N");
    expect(locate(grid, 51.999999, 9).zone).toBe("M");
    expect(locate(grid, 50, 9).zone).toBe("M");
    expect(locate(grid, 49.999999, 9).zone).toBe("S");
  });

  it("a point on a vertical square edge belongs to the eastern square", () => {
    // edge between M1 (5.8–7.9) and M2 (7.9–10)
    expect(locate(grid, 51.5, 7.9).square).toBe(2);
    expect(locate(grid, 51.5, 7.8999).square).toBe(1);
    // the meridian itself: M3 starts at 10
    expect(locate(grid, 51.5, 10).square).toBe(3);
  });

  it("a point on a horizontal square edge belongs to the northern square", () => {
    expect(locate(grid, 51, 9).square).toBe(2); // top row
    expect(locate(grid, 50.9999, 9).square).toBe(7); // bottom row
  });

  it("quarters: A top-left, B top-right, C bottom-left, D bottom-right; midlines go north/east", () => {
    const c = getCell(grid, "M", 2)!; // 7.9–10 × 51–52, mid 8.95 / 51.5
    expect(quarterOf(c, 51.75, 8.5)).toBe("A");
    expect(quarterOf(c, 51.75, 9.5)).toBe("B");
    expect(quarterOf(c, 51.25, 8.5)).toBe("C");
    expect(quarterOf(c, 51.25, 9.5)).toBe("D");
    expect(quarterOf(c, 51.5, 8.95)).toBe("B"); // centre point -> north + east
    expect(quarterOf(c, 51.5, 8.5)).toBe("A");
    expect(quarterOf(c, 51.25, 8.95)).toBe("D");
    const qa = quarterRect(c, "A");
    expect(qa).toEqual({ lonMin: 7.9, lonMax: 8.95, latMin: 51.5, latMax: 52 });
  });

  it("points outside every square are clamped to the nearest square on the same side", () => {
    const loc = locate(grid, 51, 4.5);
    expect(loc.clamped).toBe(true);
    expect(loc.side).toBe("W");
    expect(loc.squareLabel).toBe("M1");
    const north = locate(grid, 56, 12);
    expect(north.clamped).toBe(true);
    expect(north.squareLabel).toBe("N4");
  });
});

describe("locate: example places", () => {
  const cases: [string, number, number, string][] = [
    ["Minden", 52.2895, 8.9145, "W N N12 C"],
    ["Berlin", 52.52, 13.405, "E N N15 A"],
    ["München (0,4 km nördlich einer Reihengrenze)", 48.1372, 11.5755, "E S S8 D"],
    ["Köln", 50.9375, 6.9603, "W M M6 B"],
    ["Dresden", 51.0504, 13.7373, "E M M5 C"],
    ["Freiburg", 47.999, 7.8421, "W S S11 B"],
    ["Kiel", 54.3233, 10.1228, "E N N3 C"],
  ];
  it.each(cases)("%s", (_name, lat, lon, expected) => {
    const l = locate(grid, lat, lon);
    expect(`${l.side} ${l.zone} ${l.squareLabel} ${l.quarter}`).toBe(expected);
    expect(l.clamped).toBe(false);
  });
});

describe("alternative grid configurations", () => {
  it("uniform columns may straddle the meridian (square touches both sides)", () => {
    const g = buildGrid({
      ...config,
      zones: config.zones.map((z) => ({ ...z, columns: { mode: "uniform", count: 5 } })),
    });
    const straddling = g.cells.filter((c) => c.sides.length === 2);
    expect(straddling.length).toBeGreaterThan(0);
    const l = locate(g, 51.5, 9.9);
    expect(l.side).toBe("W");
    expect(getCell(g, l.zone, l.square)!.sides).toEqual(["W", "E"]);
  });

  it("explicit cells replace the generator for their zone (squares of different sizes)", () => {
    const g = buildGrid({
      ...config,
      cells: [
        { zone: "M", number: 1, lonMin: 5.8, lonMax: 10, latMin: 50, latMax: 52 },
        { zone: "M", number: 2, lonMin: 10, lonMax: 12, latMin: 51, latMax: 52 },
        { zone: "M", number: 3, lonMin: 10, lonMax: 12, latMin: 50, latMax: 51 },
        { zone: "M", number: 4, lonMin: 12, lonMax: 15.1, latMin: 50, latMax: 52 },
      ],
    });
    expect(cellsInZone(g, "M")).toHaveLength(4);
    expect(cellsInZone(g, "N")).toHaveLength(15);
    expect(locate(g, 50.5, 11).squareLabel).toBe("M3");
    expect(locate(g, 51, 11).squareLabel).toBe("M2");
  });

  it("rejects duplicate square numbers", () => {
    expect(() =>
      buildGrid({
        ...config,
        cells: [
          { zone: "M", number: 1, lonMin: 5.8, lonMax: 10, latMin: 50, latMax: 52 },
          { zone: "M", number: 1, lonMin: 10, lonMax: 15.1, latMin: 50, latMax: 52 },
        ],
      }),
    ).toThrow(/Doppelte/);
  });
});
