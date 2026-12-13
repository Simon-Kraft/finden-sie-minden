// "Tagesauswahl" (own rule): a fixed set of places per calendar day, seeded from the date.

import { seedFromString, shuffle } from "./rng";
import { evaluateTip } from "./tip";
import type { Grid, Place, Tip, TipEvaluation } from "./types";

export function dailyPlaces(places: Place[], date: string, count: number): Place[] {
  const sorted = places.slice().sort((a, b) => a.id.localeCompare(b.id));
  const [shuffled] = shuffle(sorted, seedFromString(`minden-finder:${date}`));
  return shuffled.slice(0, count);
}

/** Points: a correct tip scores its number of stones, a wrong tip scores 0 (same as the track). */
export function dailyScore(grid: Grid, entries: { place: Place; tip: Tip }[]): { total: number; results: TipEvaluation[] } {
  const results = entries.map((e) => evaluateTip(grid, e.tip, e.place.solutions));
  return { total: results.reduce((sum, r) => sum + (r.correct ? r.stones : 0), 0), results };
}

/** Emoji summary to share, e.g. "🟩🟩🟥⬜ …" (one row per place, one square per possible stone). */
export function dailyShareText(
  date: string,
  results: TipEvaluation[],
  total: number,
  labels: { title: string; points: string } = {
    title: `Finden Sie Minden? · Tagesauswahl ${date}`,
    points: `${total} / ${results.length * 4} Punkte`,
  },
): string {
  const rows = results.map((r) => {
    const cells = [0, 1, 2, 3].map((i) => (i >= r.stones ? "⬜" : r.correct ? "🟩" : r.stages[i] ? "🟨" : "🟥"));
    return cells.join("");
  });
  return [labels.title, ...rows, labels.points].join("\n");
}

export function todayString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
