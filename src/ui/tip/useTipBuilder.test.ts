// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { buildGrid } from "../../engine";
import { gridConfig } from "../../config";
import { useTipBuilder } from "./useTipBuilder";

const grid = buildGrid(gridConfig);
const MINDEN = [52.2895, 8.9145] as const; // W N N12 C

describe("useTipBuilder", () => {
  it("a single map click places the next stone", () => {
    const { result } = renderHook(() => useTipBuilder(grid, 4));
    act(() => void result.current.clickPoint(...MINDEN));
    expect(result.current.placed).toEqual({ side: "W" });
    expect(result.current.candidate).toBeNull();
    for (let i = 0; i < 3; i++) act(() => void result.current.clickPoint(...MINDEN));
    expect(result.current.placed).toEqual({ side: "W", zone: "N", square: 12, quarter: "C" });
    expect(result.current.nextStage).toBeNull();
    expect(result.current.clickPoint(...MINDEN)).toBe("full");
  });

  it("refuses clicks outside the area chosen so far", () => {
    const { result } = renderHook(() => useTipBuilder(grid, 4));
    act(() => void result.current.place({ side: "W" }));
    act(() => void result.current.place({ side: "W", zone: "N" }));
    let r = "";
    act(() => void (r = result.current.clickPoint(52.5, 13))); // east
    expect(r).toBe("invalid");
  });

  it("keyboard: arrows move the candidate, only valid options are reachable", () => {
    const { result } = renderHook(() => useTipBuilder(grid, 4));
    act(() => result.current.moveCandidate("right")); // first press selects the first option
    act(() => result.current.moveCandidate("right"));
    expect(result.current.candidate).toEqual({ side: "E" });
    act(() => void result.current.place());
    act(() => result.current.moveCandidate("down")); // -> N
    act(() => result.current.moveCandidate("down")); // -> M
    expect(result.current.candidate).toEqual({ side: "E", zone: "M" });
    act(() => void result.current.place());
    expect(result.current.options.map((o) => o.label)).toEqual(["M3", "M4", "M5", "M8", "M9", "M10"]);
    act(() => result.current.moveCandidate("right")); // first option M3
    act(() => result.current.moveCandidate("down")); // M8 below M3
    expect(result.current.candidate?.square).toBe(8);
  });

  it("backspace removes the last stone and makes it the candidate again", () => {
    const { result } = renderHook(() => useTipBuilder(grid, 4));
    act(() => void result.current.place({ side: "W" }));
    act(() => void result.current.place({ side: "W", zone: "S" }));
    act(() => result.current.removeLast());
    expect(result.current.placed).toEqual({ side: "W" });
    expect(result.current.candidate).toEqual({ side: "W", zone: "S" });
  });

  it("respects a reduced stone limit", () => {
    const { result } = renderHook(() => useTipBuilder(grid, 3));
    for (const t of [{ side: "W" as const }, { side: "W" as const, zone: "N" as const }, { side: "W" as const, zone: "N" as const, square: 12 }])
      act(() => void result.current.place(t));
    expect(result.current.nextStage).toBeNull();
    expect(result.current.place({ side: "W", zone: "N", square: 12, quarter: "C" })).toBe(false);
  });
});
