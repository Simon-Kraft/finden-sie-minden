import { describe, expect, it } from "vitest";
import { makeProjection } from "./projection";

describe("map projection", () => {
  const p = makeProjection();

  it("project and invert are inverse", () => {
    const [x, y] = p.project(8.9145, 52.2895);
    const [lon, lat] = p.invert(x, y);
    expect(lon).toBeCloseTo(8.9145, 9);
    expect(lat).toBeCloseTo(52.2895, 9);
  });

  it("matches the d3 projection used for the map paths", () => {
    for (const [lon, lat] of [
      [6, 47],
      [10, 51],
      [15, 55],
    ]) {
      const [x, y] = p.project(lon, lat);
      const [dx, dy] = p.d3([lon, lat])!;
      expect(dx).toBeCloseTo(x, 6);
      expect(dy).toBeCloseTo(y, 6);
    }
  });

  it("keeps parallels horizontal and meridians vertical", () => {
    expect(p.project(6, 50)[1]).toBeCloseTo(p.project(14, 50)[1], 9);
    expect(p.project(10, 48)[0]).toBeCloseTo(p.project(10, 54)[0], 9);
  });
});
