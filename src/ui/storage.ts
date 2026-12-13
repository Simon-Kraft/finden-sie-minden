// localStorage helpers. Every access is wrapped: storage may be unavailable (private mode etc.).

import type { GameState, GridConfig } from "../engine";
import { DEFAULT_REGION, type RegionId } from "../config/regions";

const PREFIX = "minden-finder:v1:";

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/** per-region keys; Germany keeps the original keys (saves from before Europe existed) */
const rkey = (region: RegionId, key: string) => (region === "germany" ? key : `${key}:${region}`);

// ---------- settings ----------

export interface Settings {
  sound: boolean;
  showStates: boolean;
  lang: "de" | "en";
  /** last chosen map (pre-selected on the start screen) */
  region: RegionId;
}

export const DEFAULT_SETTINGS: Settings = { sound: true, showStates: false, lang: "de", region: DEFAULT_REGION };

export const loadSettings = (): Settings => {
  // drop keys from older versions (e.g. the removed theme switch)
  const { theme: _theme, ...stored } = load<Partial<Settings> & { theme?: unknown }>("settings", {});
  return { ...DEFAULT_SETTINGS, ...stored };
};
export const saveSettings = (s: Settings) => save("settings", s);

// ---------- saved game ----------

export interface SavedGame {
  state: GameState;
  grid: GridConfig;
  /** map the game is played on (missing in saves from before Europe existed = Germany) */
  region?: RegionId;
  savedAt: string;
  /** solo: result already added to the best list (prevents double entries on reload) */
  soloRecord?: { rank: number; best: SoloRecord[] };
}

export const loadGame = (region: RegionId) => load<SavedGame | null>(rkey(region, "game"), null);
export const saveGame = (region: RegionId, g: SavedGame | null) => save(rkey(region, "game"), g);

// ---------- grid override (grid editor) ----------

export const loadGridOverride = (region: RegionId) => load<GridConfig | null>(rkey(region, "grid-override"), null);
export const saveGridOverride = (region: RegionId, g: GridConfig | null) => save(rkey(region, "grid-override"), g);

// ---------- solo best scores ----------

export interface SoloRecord {
  date: string;
  ruleset: string;
  rounds: number;
  reachedEnd: boolean;
  cardPoints: number;
  name: string;
}

/** fewer rounds first (only finished runs count as better), then more card points */
export function compareSolo(a: SoloRecord, b: SoloRecord): number {
  if (a.reachedEnd !== b.reachedEnd) return a.reachedEnd ? -1 : 1;
  return a.rounds - b.rounds || b.cardPoints - a.cardPoints;
}

export function loadSoloRecords(region: RegionId): SoloRecord[] {
  return load<SoloRecord[]>(rkey(region, "solo-records"), []);
}

export function addSoloRecord(region: RegionId, r: SoloRecord): { records: SoloRecord[]; rank: number } {
  const records = [...loadSoloRecords(region), r].sort(compareSolo).slice(0, 20);
  save(rkey(region, "solo-records"), records);
  return { records, rank: records.indexOf(r) + 1 };
}

// ---------- daily ----------

export interface DailyRecord {
  date: string;
  total: number;
  share: string;
}

export const loadDaily = (region: RegionId, date: string) => load<DailyRecord | null>(region === "germany" ? `daily:${date}` : `daily:${region}:${date}`, null);
export const saveDaily = (region: RegionId, r: DailyRecord) => save(region === "germany" ? `daily:${r.date}` : `daily:${region}:${r.date}`, r);
