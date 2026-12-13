import { describe, expect, it } from "vitest";
import { buildGrid, evaluateTip, locate, tipForLocation } from "../engine";
import { gridConfig, places, regions, rulesets } from "../config";
import { checkPlaces } from "./checkPlaces";

const grid = buildGrid(gridConfig);

describe("places.json quality", () => {
  const report = checkPlaces(places, grid, Object.values(rulesets));

  it("has no errors (count, duplicates, inside grid, categories, colour mapping)", () => {
    expect(report.errors).toEqual([]);
  });

  it("contains at least 120 places", () => {
    expect(places.length).toBeGreaterThanOrEqual(120);
  });

  it("has no leftover helper fields", () => {
    for (const p of places) expect(Object.keys(p)).not.toContain("_q");
  });

  it("every place is solvable with a perfect 4-stone tip", () => {
    for (const p of places) {
      const s = p.solutions[0];
      expect(evaluateTip(grid, tipForLocation(grid, s.lat, s.lon), p.solutions).correct).toBe(true);
    }
  });

  it("Minden lies west of 10°E in zone Nord", () => {
    const m = places.find((p) => p.id === "minden")!;
    const l = locate(grid, m.solutions[0].lat, m.solutions[0].lon);
    expect([l.side, l.zone]).toEqual(["W", "N"]);
  });

  it("border cases with several solutions accept both sides (Hamburg, Mainz)", () => {
    const hh = places.find((p) => p.id === "hamburg")!;
    expect(evaluateTip(grid, { side: "W" }, hh.solutions).correct).toBe(true);
    expect(evaluateTip(grid, { side: "E" }, hh.solutions).correct).toBe(true);
    const mz = places.find((p) => p.id === "mainz")!;
    expect(evaluateTip(grid, { side: "W", zone: "M" }, mz.solutions).correct).toBe(true);
    expect(evaluateTip(grid, { side: "W", zone: "S" }, mz.solutions).correct).toBe(true);
  });
});

describe("places-europe.json quality", () => {
  const eu = regions.europe;
  const euGrid = buildGrid(eu.grid);
  const report = checkPlaces(eu.places, euGrid, Object.values(rulesets));

  it("has no errors (count, duplicates, inside grid, categories, colour mapping)", () => {
    expect(report.errors).toEqual([]);
  });

  it("has the same grid structure as Germany: 15 / 10 / 15 squares, split at 10°E", () => {
    const n = (z: string) => euGrid.cells.filter((c) => c.zone === z).length;
    expect([n("N"), n("M"), n("S")]).toEqual([15, 10, 15]);
    expect(euGrid.meridian).toBe(10);
  });

  it("every place has a Wikidata item and no helper fields", () => {
    for (const p of eu.places) {
      expect(p.wikidata, p.id).toMatch(/^Q\d+$/);
      expect(Object.keys(p)).not.toContain("_q");
    }
  });

  it("every place is solvable with a perfect 4-stone tip", () => {
    for (const p of eu.places) {
      const s = p.solutions[0];
      expect(evaluateTip(euGrid, tipForLocation(euGrid, s.lat, s.lon), p.solutions).correct).toBe(true);
    }
  });

  it("some well-known places land where expected", () => {
    const at = (id: string) => {
      const s = eu.places.find((p) => p.id === id)!.solutions[0];
      return locate(euGrid, s.lat, s.lon);
    };
    expect([at("lissabon").side, at("lissabon").zone]).toEqual(["W", "S"]);
    expect([at("moskau").side, at("moskau").zone]).toEqual(["E", "N"]);
    expect([at("paris").side, at("paris").zone]).toEqual(["W", "M"]);
    expect(at("nordkap").squareLabel).toBe("N4");
  });

  it("cities and islands crossing a grid line accept both sides (Hamburg, Kraków, Corsica)", () => {
    const sol = (id: string) => eu.places.find((p) => p.id === id)!.solutions;
    expect(evaluateTip(euGrid, { side: "W" }, sol("hamburg")).correct).toBe(true);
    expect(evaluateTip(euGrid, { side: "E" }, sol("hamburg")).correct).toBe(true);
    expect(evaluateTip(euGrid, { side: "E", zone: "M", square: 8 }, sol("krakau")).correct).toBe(true);
    expect(evaluateTip(euGrid, { side: "E", zone: "M", square: 9 }, sol("krakau")).correct).toBe(true);
    expect(evaluateTip(euGrid, { side: "W", zone: "S", square: 2 }, sol("korsika")).correct).toBe(true);
    expect(evaluateTip(euGrid, { side: "W", zone: "S", square: 7 }, sol("korsika")).correct).toBe(true);
  });

  it("place ids may repeat between regions, but not within one", () => {
    expect(new Set(eu.places.map((p) => p.id)).size).toBe(eu.places.length);
  });
});
