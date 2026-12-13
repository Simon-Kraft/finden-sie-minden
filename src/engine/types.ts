// Core types of the game engine ("Finden Sie Minden?"). No DOM, no map, no UI.

export type Side = "W" | "E";
export type ZoneId = "N" | "M" | "S";
export type Quarter = "A" | "B" | "C" | "D";

export type PlaceCategory = "city_large" | "place" | "nature" | "water" | "sight_expert";

export interface Solution {
  lat: number;
  lon: number;
  note?: string;
  /** English note (UI only) */
  note_en?: string;
}

export interface Place {
  id: string;
  /** German name – shown in both languages (proper names stay German) */
  name: string;
  /** English name, only for descriptive card names (UI only) */
  name_en?: string;
  category: PlaceCategory;
  hint?: string;
  /** English hint, if the generic hint table does not fit (UI only) */
  hint_en?: string;
  solutions: Solution[];
  /** Wikidata item the coordinates come from */
  wikidata?: string;
}

// ---------- Grid configuration ----------

export interface ColumnSpec {
  mode: "split-at-meridian" | "uniform";
  /** split-at-meridian: columns west of the meridian */
  west?: number;
  /** split-at-meridian: columns east of the meridian */
  east?: number;
  /** uniform: total number of columns */
  count?: number;
}

export interface ZoneConfig {
  id: ZoneId;
  label: string;
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
  rows: number;
  columns: ColumnSpec;
}

export interface CellConfig {
  zone: ZoneId;
  number: number;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

export interface GridConfig {
  meridian: number;
  latNorth: number;
  latSouth: number;
  zones: ZoneConfig[];
  cells?: CellConfig[];
}

export interface Rect {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

export interface Cell extends Rect {
  zone: ZoneId;
  number: number;
  /** e.g. "M7" */
  label: string;
  /** sides of the meridian this cell touches */
  sides: Side[];
}

export interface Grid {
  meridian: number;
  latNorth: number;
  latSouth: number;
  zones: ZoneConfig[];
  cells: Cell[];
  /** bounding box of all cells */
  bounds: Rect;
}

export interface GridLocation {
  side: Side;
  zone: ZoneId;
  square: number;
  /** e.g. "M7" */
  squareLabel: string;
  quarter: Quarter;
  /** true if the point lies outside every cell and was assigned to the nearest one */
  clamped: boolean;
}

// ---------- Tips ----------

/** A tip: stage 1 (side) is mandatory, stages 2–4 optional but must be filled in order. */
export interface Tip {
  side: Side;
  zone?: ZoneId;
  square?: number;
  quarter?: Quarter;
}

export interface TipEvaluation {
  correct: boolean;
  stones: number;
  /** per placed stone: correct or not (judged against the best matching solution) */
  stages: boolean[];
  /** index into place.solutions used for judging */
  solutionIndex: number;
  location: GridLocation;
}

// ---------- Rules configuration ----------

export type RulesetId = "classic-2007" | "edition-2018";

export interface ColorConfig {
  key: string;
  label: string;
  meaning: string;
  categories: PlaceCategory[];
  keepMinStones: number;
  optional: boolean;
}

export type FinalScoringConfig =
  | { type: "majority-fields"; winner: number; tie: number }
  | {
      type: "ranked-points";
      first: number;
      second: number;
      tiedFirst: number;
      tiedSecond: number;
      setBonus: number;
    };

export interface RulesetConfig {
  id: RulesetId;
  label: string;
  maxPlayers: number;
  tradesPerPlayer: number;
  colors: ColorConfig[];
  endZoneLabel: string;
  finalScoring: FinalScoringConfig;
}

export interface TrackConfig {
  length: number;
  endZoneStart: number;
  skipOccupied: boolean;
  /** player count -> start field per start-order index (0 = front) */
  startPositions: Record<string, number[]>;
}

export interface GameRulesConfig {
  deck: { fraction: number; minSize: number; onEmpty: "reshuffle-discard" };
  solo: { maxRounds: number; dailyCount: number };
  challengeChipsPerPlayer: number;
}

// ---------- Game ----------

export type GameMode = "multi" | "solo";

export interface GameOptions {
  /** after the trade chips are gone, trade by giving up one tipping stone (2007 variant) */
  multiTrade: boolean;
  /** challenge chips (2007 variant) */
  challenge: boolean;
  /** include the optional colour (2007: blue expert cards, 2018: purple sights) */
  expertCards: boolean;
  /**
   * open tipping (online): players tip one after another in turn order (back to front) and
   * everybody sees the tips already given. Off/missing: everybody tips secretly at once.
   */
  openTips?: boolean;
}

export interface PlayerSetup {
  id: string;
  name: string;
  color: string;
}

export interface GameSetup {
  ruleset: RulesetId;
  mode: GameMode;
  /** in start order: index 0 starts at the front (e.g. the oldest player) */
  players: PlayerSetup[];
  seed: number;
  options: GameOptions;
}

export interface PlayerState extends PlayerSetup {
  startOrder: number;
  position: number;
  tradesLeft: number;
  challengeChips: number;
  /** kept card ids (place ids) */
  kept: string[];
}

export type Phase = "setup" | "choose" | "trade" | "tip" | "challenge" | "score" | "finalScoring" | "end";

export interface Move {
  playerId: string;
  steps: number;
  from: number;
  to: number;
  reason: string;
}

export interface RoundResult {
  playerId: string;
  cardId: string;
  tip: Tip;
  evaluation: TipEvaluation;
  move: Move | null;
  kept: boolean;
  challengedBy?: string;
  /** "upheld" = challenger was right (tip wrong), "rejected" = tip was right */
  challengeOutcome?: "upheld" | "rejected";
  challengerMove?: Move | null;
}

export interface FinalAward {
  playerId: string;
  /** colour key, "chips" or "sets" */
  reason: string;
  points: number;
  move: Move;
}

export interface SoloResult {
  rounds: number;
  reachedEnd: boolean;
  cardPoints: number;
  keptByColor: Record<string, number>;
}

export interface FinalResult {
  awards: FinalAward[];
  winners: string[];
  solo?: SoloResult;
}

export interface GameState {
  version: 1;
  setup: GameSetup;
  phase: Phase;
  round: number;
  rng: number;
  deck: string[];
  discard: string[];
  /** catalog cards not used for this game's deck (fallback if everything runs out) */
  reserve: string[];
  players: PlayerState[];
  /** cards on the table during the choose phase */
  offer: string[];
  /** cards held this round */
  hands: Record<string, string | null>;
  chooseQueue: string[];
  tradeQueue: string[];
  tips: Record<string, Tip | null>;
  /** max stones a player may place this round (4, or 3 after a stone trade) */
  stoneLimit: Record<string, number>;
  /** challengerId -> targetId */
  challenges: Record<string, string>;
  challengeQueue: string[];
  scoreQueue: string[];
  roundResults: RoundResult[];
  endTriggered: boolean;
  /** set when the game ends because no cards are left */
  outOfCards: boolean;
  final: FinalResult | null;
  history: Action[];
}

export type Action =
  | { type: "START" }
  | { type: "CHOOSE"; playerId: string; cardId: string }
  | { type: "TRADE"; playerId: string; trade: boolean }
  | { type: "TIP"; playerId: string; tip: Tip }
  | { type: "CHALLENGE"; playerId: string; targetId: string | null }
  | { type: "REVEAL" }
  | { type: "NEXT_ROUND" }
  | { type: "FINAL_SCORING" };
