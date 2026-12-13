// UI state for building a tip stone by stone (keyboard, buttons and map clicks).

import { useCallback, useMemo, useState } from "react";
import { getCell, nextStageFromPoint, quarterOptions, squareOptions, stoneCount } from "../../engine";
import type { Cell, Grid, Quarter, Side, Tip, ZoneId } from "../../engine";
import { sfx } from "../sound";

export type Stage = 1 | 2 | 3 | 4;

export interface TipBuilder {
  placed: Partial<Tip>;
  /** stones placed */
  count: number;
  /** stage the next stone would fill (null if limit reached) */
  nextStage: Stage | null;
  candidate: Partial<Tip> | null;
  hover: Partial<Tip> | null;
  limit: number;
  options: { value: string; label: string; tip: Partial<Tip> }[];
  setCandidate(t: Partial<Tip> | null): void;
  setHoverPoint(lat: number, lon: number): void;
  clearHover(): void;
  /** place the candidate (or a given value) as next stone */
  place(t?: Partial<Tip>): boolean;
  removeLast(): void;
  reset(): void;
  clickPoint(lat: number, lon: number): "placed" | "invalid" | "full";
  moveCandidate(dir: "left" | "right" | "up" | "down"): void;
  tip(): Tip | null;
}

const count = (t: Partial<Tip>) => (t.side ? stoneCount(t as Tip) : 0);

function sameStage(a: Partial<Tip> | null, b: Partial<Tip> | null): boolean {
  if (!a || !b) return false;
  return a.side === b.side && a.zone === b.zone && a.square === b.square && a.quarter === b.quarter;
}

export function useTipBuilder(grid: Grid, limit = 4): TipBuilder {
  const [placed, setPlaced] = useState<Partial<Tip>>({});
  const [candidate, setCandidateState] = useState<Partial<Tip> | null>(null);
  const [hover, setHover] = useState<Partial<Tip> | null>(null);

  const n = count(placed);
  const nextStage: Stage | null = n >= limit ? null : ((n + 1) as Stage);

  const options = useMemo(() => {
    const out: { value: string; label: string; tip: Partial<Tip> }[] = [];
    if (nextStage === 1) {
      out.push({ value: "W", label: "West", tip: { side: "W" } }, { value: "E", label: "Ost", tip: { side: "E" } });
    } else if (nextStage === 2) {
      for (const [z, l] of [
        ["N", "Nord"],
        ["M", "Mitte"],
        ["S", "Süd"],
      ] as [ZoneId, string][])
        out.push({ value: z, label: l, tip: { ...placed, zone: z } });
    } else if (nextStage === 3) {
      for (const c of squareOptions(grid, placed.side as Side, placed.zone as ZoneId))
        out.push({ value: String(c.number), label: c.label, tip: { ...placed, square: c.number } });
    } else if (nextStage === 4) {
      const cell = getCell(grid, placed.zone as ZoneId, placed.square as number)!;
      for (const q of quarterOptions(grid, placed.side as Side, cell)) out.push({ value: q, label: q, tip: { ...placed, quarter: q } });
    }
    return out;
  }, [grid, placed, nextStage]);

  const setCandidate = useCallback((t: Partial<Tip> | null) => {
    setCandidateState(t);
    if (t) sfx.select();
  }, []);

  const place = useCallback(
    (t?: Partial<Tip>) => {
      const value = t ?? candidate;
      if (!value || nextStage === null || count(value) !== n + 1) return false;
      setPlaced(value);
      setCandidateState(null);
      sfx.place();
      return true;
    },
    [candidate, n, nextStage],
  );

  const removeLast = useCallback(() => {
    if (n === 0) return;
    const next: Partial<Tip> = { ...placed };
    if (next.quarter) delete next.quarter;
    else if (next.square !== undefined) delete next.square;
    else if (next.zone) delete next.zone;
    else delete next.side;
    setCandidateState(placed); // the removed stone becomes the candidate again
    setPlaced(next);
    sfx.remove();
  }, [n, placed]);

  const reset = useCallback(() => {
    setPlaced({});
    setCandidateState(null);
    setHover(null);
  }, []);

  // a mouse click places the stone right away (the hover highlight already shows where it
  // goes); the two-step candidate → place flow is only used by the keyboard
  const clickPoint = useCallback(
    (lat: number, lon: number) => {
      if (nextStage === null) return "full" as const;
      const next = nextStageFromPoint(grid, placed, lat, lon);
      if (!next) return "invalid" as const;
      place(next);
      return "placed" as const;
    },
    [grid, placed, nextStage, place],
  );

  const setHoverPoint = useCallback(
    (lat: number, lon: number) => {
      if (nextStage === null) return setHover(null);
      const next = nextStageFromPoint(grid, placed, lat, lon);
      setHover((h) => (sameStage(h, next) ? h : next));
    },
    [grid, placed, nextStage],
  );

  const moveCandidate = useCallback(
    (dir: "left" | "right" | "up" | "down") => {
      if (nextStage === null || options.length === 0) return;
      const cur = candidate && count(candidate) === n + 1 ? candidate : null;
      if (!cur) {
        setCandidate(options[0].tip);
        return;
      }
      if (nextStage === 1) {
        setCandidate({ side: dir === "left" ? "W" : dir === "right" ? "E" : cur.side === "W" ? "E" : "W" });
      } else if (nextStage === 2) {
        const order: ZoneId[] = ["N", "M", "S"];
        const i = order.indexOf(cur.zone as ZoneId);
        const j = dir === "up" ? Math.max(0, i - 1) : dir === "down" ? Math.min(2, i + 1) : i;
        setCandidate({ ...placed, zone: order[j] });
      } else if (nextStage === 3) {
        const cells = squareOptions(grid, placed.side as Side, placed.zone as ZoneId);
        const curCell = cells.find((c) => c.number === cur.square)!;
        const best = neighbour(curCell, cells, dir);
        if (best) setCandidate({ ...placed, square: best.number });
      } else {
        const map: Record<Quarter, Partial<Record<typeof dir, Quarter>>> = {
          A: { right: "B", down: "C" },
          B: { left: "A", down: "D" },
          C: { right: "D", up: "A" },
          D: { left: "C", up: "B" },
        };
        const q = map[cur.quarter as Quarter][dir];
        if (q && options.some((o) => o.value === q)) setCandidate({ ...placed, quarter: q });
      }
    },
    [nextStage, options, candidate, n, placed, grid, setCandidate],
  );

  return {
    placed,
    count: n,
    nextStage,
    candidate,
    hover,
    limit,
    options,
    setCandidate,
    setHoverPoint,
    clearHover: () => setHover(null),
    place,
    removeLast,
    reset,
    clickPoint,
    moveCandidate,
    tip: () => (placed.side ? (placed as Tip) : null),
  };
}

/** nearest cell in a direction (by centre points) */
function neighbour(cur: Cell, cells: Cell[], dir: "left" | "right" | "up" | "down"): Cell | null {
  const cx = (c: Cell) => (c.lonMin + c.lonMax) / 2;
  const cy = (c: Cell) => (c.latMin + c.latMax) / 2;
  const x0 = cx(cur);
  const y0 = cy(cur);
  let best: Cell | null = null;
  let bestScore = Infinity;
  for (const c of cells) {
    if (c === cur) continue;
    const dx = cx(c) - x0;
    const dy = cy(c) - y0;
    const ok = dir === "left" ? dx < -1e-9 : dir === "right" ? dx > 1e-9 : dir === "up" ? dy > 1e-9 : dy < -1e-9;
    if (!ok) continue;
    const along = dir === "left" || dir === "right" ? Math.abs(dx) : Math.abs(dy);
    const across = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
    const score = along + across * 3;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}
