// Game state machine:
//   setup -> (deal) -> choose -> trade -> tip -> [challenge] -> score -> (next round: deal) | finalScoring -> end
//
// `apply(state, action)` is pure: it never mutates its input and returns a new state.
// Every accepted action is appended to `state.history`, so a game can be replayed
// from (setup, history) – the basis for save games and a possible online mode.

import { runFinalScoring } from "./finalScoring";
import { shuffle } from "./rng";
import { activeColors, colorOfPlace, deckSize, keepsCard, startPositions } from "./rules";
import { evaluateTip, MAX_STONES, stoneCount, validateTip } from "./tip";
import { advance, applyMove, backToFront, backToFrontIds, leaders } from "./track";
import type {
  Action,
  ColorConfig,
  GameRulesConfig,
  GameSetup,
  GameState,
  Grid,
  Place,
  PlayerState,
  RoundResult,
  RulesetConfig,
  RulesetId,
  SoloResult,
  TrackConfig,
} from "./types";

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineError";
  }
}

export interface TrackConfigFile {
  default: TrackConfig;
  overrides?: Partial<Record<RulesetId, Partial<TrackConfig>>>;
}

export interface EngineContext {
  places: Place[];
  grid: Grid;
  rulesets: Record<RulesetId, RulesetConfig>;
  track: TrackConfigFile;
  rules: GameRulesConfig;
}

export interface Engine {
  ctx: EngineContext;
  newGame(setup: GameSetup): GameState;
  apply(state: GameState, action: Action): GameState;
  replay(setup: GameSetup, actions: Action[]): GameState;
  ruleset(state: GameState): RulesetConfig;
  trackConfig(state: GameState): TrackConfig;
  colors(state: GameState): ColorConfig[];
  place(cardId: string): Place;
  cardColor(state: GameState, cardId: string): ColorConfig;
  /** who has to act next (null if nobody in particular, e.g. REVEAL / NEXT_ROUND) */
  currentActor(state: GameState): string | null;
  /** players that can still trade this round */
  canTrade(state: GameState, playerId: string): boolean;
  soloScore(state: GameState): SoloResult;
}

const fail = (msg: string): never => {
  throw new EngineError(msg);
};

export function createEngine(ctx: EngineContext): Engine {
  const placeById = new Map(ctx.places.map((p) => [p.id, p]));

  const ruleset = (s: GameState | GameSetup): RulesetConfig => {
    const id = "setup" in s ? s.setup.ruleset : s.ruleset;
    return ctx.rulesets[id] ?? fail(`Unbekannter Regelsatz ${id}`);
  };
  const setupOf = (s: GameState) => s.setup;
  const trackConfig = (s: GameState | GameSetup): TrackConfig => {
    const id = "setup" in s ? s.setup.ruleset : s.ruleset;
    return { ...ctx.track.default, ...(ctx.track.overrides?.[id] ?? {}) };
  };
  const colors = (s: GameState) => activeColors(ruleset(s), setupOf(s).options);
  const place = (id: string) => placeById.get(id) ?? fail(`Unbekannte Karte ${id}`);
  const cardColor = (s: GameState, id: string) => colorOfPlace(ruleset(s), place(id));
  const player = (s: GameState, id: string) => s.players.find((p) => p.id === id) ?? fail(`Unbekannter Spieler ${id}`);
  const isSolo = (s: GameState) => s.setup.mode === "solo";
  const challengesEnabled = (s: GameState) => s.setup.options.challenge && !isSolo(s);

  // ---------- setup ----------

  function newGame(setup: GameSetup): GameState {
    const rs = ruleset(setup);
    const n = setup.players.length;
    if (setup.mode === "solo" && n !== 1) fail("Solo braucht genau einen Spieler.");
    if (setup.mode === "multi" && (n < 2 || n > rs.maxPlayers)) fail(`${rs.label}: 2–${rs.maxPlayers} Spieler.`);
    if (new Set(setup.players.map((p) => p.id)).size !== n) fail("Spieler-IDs müssen eindeutig sein.");

    const enabled = activeColors(rs, setup.options);
    const catalog = ctx.places.filter((p) => enabled.some((c) => c.categories.includes(p.category))).map((p) => p.id);
    if (catalog.length < n) fail("Zu wenige Karten im Katalog.");
    const [shuffled, rng] = shuffle(catalog, setup.seed >>> 0);
    const size = deckSize(catalog.length, ctx.rules.deck.fraction, ctx.rules.deck.minSize);

    const track = trackConfig(setup);
    const starts = startPositions(track, n);
    const chips = setup.options.challenge && setup.mode === "multi" ? ctx.rules.challengeChipsPerPlayer : 0;
    const players: PlayerState[] = setup.players.map((p, i) => ({
      ...p,
      startOrder: i,
      position: starts[i],
      tradesLeft: rs.tradesPerPlayer,
      challengeChips: chips,
      kept: [],
    }));

    return {
      version: 1,
      setup,
      phase: "setup",
      round: 0,
      rng,
      deck: shuffled.slice(0, size),
      discard: [],
      reserve: shuffled.slice(size),
      players,
      offer: [],
      hands: {},
      chooseQueue: [],
      tradeQueue: [],
      tips: {},
      stoneLimit: {},
      challenges: {},
      challengeQueue: [],
      scoreQueue: [],
      roundResults: [],
      endTriggered: false,
      outOfCards: false,
      final: null,
      history: [],
    };
  }

  // ---------- internal steps (operate on a private draft) ----------

  function cardsAvailable(s: GameState): number {
    return s.deck.length + s.discard.length + s.reserve.length;
  }

  function draw(s: GameState): string | null {
    if (s.deck.length === 0) {
      // Assumption: an empty deck is refilled by shuffling the discard pile;
      // only if that is empty too, unused catalogue cards (reserve) are used.
      const source = s.discard.length > 0 ? "discard" : "reserve";
      const pile = s[source];
      if (pile.length === 0) return null;
      const [shuffled, rng] = shuffle(pile, s.rng);
      s.rng = rng;
      s.deck = shuffled;
      s[source] = [];
    }
    return s.deck.shift() ?? null;
  }

  function deal(s: GameState) {
    const n = s.players.length;
    if (cardsAvailable(s) < n) {
      s.outOfCards = true;
      s.endTriggered = true;
      s.phase = "finalScoring";
      return;
    }
    s.round += 1;
    s.offer = [];
    for (let i = 0; i < n; i++) s.offer.push(draw(s)!);
    s.hands = Object.fromEntries(s.players.map((p) => [p.id, null]));
    s.tips = Object.fromEntries(s.players.map((p) => [p.id, null]));
    s.stoneLimit = Object.fromEntries(s.players.map((p) => [p.id, MAX_STONES]));
    s.challenges = {};
    s.challengeQueue = [];
    s.scoreQueue = [];
    s.roundResults = [];
    s.chooseQueue = backToFrontIds(s.players);
    s.phase = "choose";
    autoChoose(s);
  }

  function autoChoose(s: GameState) {
    // The last player in the queue (the leader) gets the remaining card.
    if (s.chooseQueue.length === 1 && s.offer.length === 1) {
      s.hands[s.chooseQueue[0]] = s.offer[0];
      s.offer = [];
      s.chooseQueue = [];
    }
    if (s.chooseQueue.length === 0) startTrade(s);
  }

  function canTradeDraft(s: GameState, p: PlayerState): boolean {
    if (s.deck.length + s.discard.length + s.reserve.length === 0) return false;
    return p.tradesLeft > 0 || (s.setup.options.multiTrade && (s.stoneLimit[p.id] ?? MAX_STONES) > 1);
  }

  function startTrade(s: GameState) {
    s.phase = "trade";
    s.tradeQueue = backToFrontIds(s.players, (p) => canTradeDraft(s, p));
    if (s.tradeQueue.length === 0) startTip(s);
  }

  function startTip(s: GameState) {
    s.phase = "tip";
    s.tradeQueue = [];
  }

  function startChallengeOrScore(s: GameState) {
    if (challengesEnabled(s)) {
      s.challengeQueue = backToFrontIds(s.players, (p) => p.challengeChips > 0);
      if (s.challengeQueue.length > 0) {
        s.phase = "challenge";
        return;
      }
    }
    startScore(s);
  }

  function startScore(s: GameState) {
    s.phase = "score";
    s.challengeQueue = [];
    s.scoreQueue = backToFrontIds(s.players);
    s.roundResults = [];
  }

  function reveal(s: GameState) {
    const pid = s.scoreQueue.shift()!;
    const cardId = s.hands[pid] ?? fail(`Spieler ${pid} hat keine Karte`);
    const tip = s.tips[pid] ?? fail(`Spieler ${pid} hat keinen Tipp`);
    const card = place(cardId);
    const color = colorOfPlace(ruleset(s), card);
    const evaluation = evaluateTip(ctx.grid, tip, card.solutions);
    const track = trackConfig(s);

    let move = null;
    if (evaluation.correct) {
      move = advance(s.players, pid, evaluation.stones, track.skipOccupied, "tip");
      s.players = applyMove(s.players, move);
    }
    const kept = keepsCard(color, evaluation.stones, evaluation.correct);
    if (kept) {
      s.players = s.players.map((p) => (p.id === pid ? { ...p, kept: [...p.kept, cardId] } : p));
    } else {
      s.discard.push(cardId);
    }

    const result: RoundResult = { playerId: pid, cardId, tip, evaluation, move, kept };

    const challenger = Object.keys(s.challenges).find((c) => s.challenges[c] === pid);
    if (challenger) {
      result.challengedBy = challenger;
      if (!evaluation.correct) {
        // challenger was right: +1 field and the chip comes back
        result.challengeOutcome = "upheld";
        const cm = advance(s.players, challenger, 1, track.skipOccupied, "challenge");
        s.players = applyMove(s.players, cm).map((p) =>
          p.id === challenger ? { ...p, challengeChips: p.challengeChips + 1 } : p,
        );
        result.challengerMove = cm;
      } else {
        // challenged player keeps the chip
        result.challengeOutcome = "rejected";
        result.challengerMove = null;
        s.players = s.players.map((p) => (p.id === pid ? { ...p, challengeChips: p.challengeChips + 1 } : p));
      }
    }

    s.roundResults.push(result);
    if (s.players.some((p) => p.position >= track.endZoneStart)) s.endTriggered = true;
  }

  function computeSolo(s: GameState): SoloResult {
    const p = s.players[0];
    const cols = colors(s);
    const keptByColor: Record<string, number> = Object.fromEntries(cols.map((c) => [c.key, 0]));
    let cardPoints = 0;
    for (const id of p.kept) {
      const c = cardColor(s, id);
      keptByColor[c.key] = (keptByColor[c.key] ?? 0) + 1;
      cardPoints += c.keepMinStones;
    }
    return {
      rounds: s.round,
      reachedEnd: p.position >= trackConfig(s).endZoneStart,
      cardPoints,
      keptByColor,
    };
  }

  function finalScoring(s: GameState) {
    if (isSolo(s)) {
      s.final = { awards: [], winners: [s.players[0].id], solo: computeSolo(s) };
    } else {
      const res = runFinalScoring({
        players: s.players,
        colors: colors(s),
        colorOf: (id) => cardColor(s, id).key,
        config: ruleset(s).finalScoring,
        skipOccupied: trackConfig(s).skipOccupied,
        scoreChallengeChips: challengesEnabled(s),
      });
      s.players = res.players;
      s.final = { awards: res.awards, winners: leaders(s.players) };
    }
    s.phase = "end";
  }

  // ---------- public apply ----------

  function apply(state: GameState, action: Action): GameState {
    const s: GameState = structuredClone(state);
    const expectPhase = (...phases: GameState["phase"][]) => {
      if (!phases.includes(s.phase)) fail(`Aktion ${action.type} ist in Phase ${s.phase} nicht erlaubt.`);
    };

    switch (action.type) {
      case "START": {
        expectPhase("setup");
        deal(s);
        break;
      }
      case "CHOOSE": {
        expectPhase("choose");
        if (s.chooseQueue[0] !== action.playerId) fail(`${action.playerId} ist nicht mit Wählen dran.`);
        const idx = s.offer.indexOf(action.cardId);
        if (idx < 0) fail(`Karte ${action.cardId} liegt nicht aus.`);
        s.hands[action.playerId] = action.cardId;
        s.offer.splice(idx, 1);
        s.chooseQueue.shift();
        autoChoose(s);
        break;
      }
      case "TRADE": {
        expectPhase("trade");
        if (s.tradeQueue[0] !== action.playerId) fail(`${action.playerId} ist nicht mit Tauschen dran.`);
        if (action.trade) {
          const p = player(s, action.playerId);
          if (!canTradeDraft(s, p)) fail("Tauschen nicht möglich.");
          if (p.tradesLeft > 0) {
            s.players = s.players.map((q) => (q.id === p.id ? { ...q, tradesLeft: q.tradesLeft - 1 } : q));
          } else {
            s.stoneLimit[p.id] = (s.stoneLimit[p.id] ?? MAX_STONES) - 1;
          }
          const old = s.hands[p.id]!;
          const fresh = draw(s)!;
          s.discard.push(old);
          s.hands[p.id] = fresh;
        }
        s.tradeQueue.shift();
        if (s.tradeQueue.length === 0) startTip(s);
        break;
      }
      case "TIP": {
        expectPhase("tip");
        player(s, action.playerId);
        if (s.tips[action.playerId]) fail(`${action.playerId} hat bereits getippt.`);
        if (s.setup.options.openTips && currentActor(s) !== action.playerId) fail(`${action.playerId} ist nicht mit Tippen dran.`);
        const err = validateTip(ctx.grid, action.tip, s.stoneLimit[action.playerId] ?? MAX_STONES);
        if (err) fail(err);
        // store a normalised copy (only the stages that are set)
        const t = action.tip;
        const n = stoneCount(t);
        s.tips[action.playerId] = {
          side: t.side,
          ...(n >= 2 ? { zone: t.zone } : {}),
          ...(n >= 3 ? { square: t.square } : {}),
          ...(n >= 4 ? { quarter: t.quarter } : {}),
        };
        if (s.players.every((p) => s.tips[p.id])) startChallengeOrScore(s);
        break;
      }
      case "CHALLENGE": {
        expectPhase("challenge");
        if (s.challengeQueue[0] !== action.playerId) fail(`${action.playerId} ist nicht mit Anzweifeln dran.`);
        if (action.targetId !== null) {
          if (action.targetId === action.playerId) fail("Man kann sich nicht selbst anzweifeln.");
          player(s, action.targetId);
          if (Object.values(s.challenges).includes(action.targetId)) fail("Dieser Tipp wird bereits angezweifelt.");
          s.challenges[action.playerId] = action.targetId;
          s.players = s.players.map((p) =>
            p.id === action.playerId ? { ...p, challengeChips: p.challengeChips - 1 } : p,
          );
        }
        s.challengeQueue.shift();
        if (s.challengeQueue.length === 0) startScore(s);
        break;
      }
      case "REVEAL": {
        expectPhase("score");
        if (s.scoreQueue.length === 0) fail("Alle Tipps sind bereits ausgewertet.");
        reveal(s);
        break;
      }
      case "NEXT_ROUND": {
        expectPhase("score");
        if (s.scoreQueue.length > 0) fail("Erst alle Tipps auswerten.");
        const maxRoundsReached = isSolo(s) && s.round >= ctx.rules.solo.maxRounds;
        if (s.endTriggered || maxRoundsReached) {
          s.phase = "finalScoring";
        } else {
          deal(s);
        }
        break;
      }
      case "FINAL_SCORING": {
        expectPhase("finalScoring");
        finalScoring(s);
        break;
      }
      default: {
        const never: never = action;
        fail(`Unbekannte Aktion ${(never as Action).type}`);
      }
    }

    s.history.push(action);
    return s;
  }

  function replay(setup: GameSetup, actions: Action[]): GameState {
    return actions.reduce((st, a) => apply(st, a), newGame(setup));
  }

  function currentActor(s: GameState): string | null {
    switch (s.phase) {
      case "choose":
        return s.chooseQueue[0] ?? null;
      case "trade":
        return s.tradeQueue[0] ?? null;
      case "tip":
        return backToFront(s.players).find((p) => !s.tips[p.id])?.id ?? null;
      case "challenge":
        return s.challengeQueue[0] ?? null;
      default:
        return null;
    }
  }

  return {
    ctx,
    newGame,
    apply,
    replay,
    ruleset,
    trackConfig,
    colors,
    place,
    cardColor,
    currentActor,
    canTrade: (s, id) => s.phase === "trade" && s.tradeQueue.includes(id) && canTradeDraft(s, player(s, id)),
    soloScore: computeSolo,
  };
}
