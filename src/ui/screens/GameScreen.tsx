import { useEffect, useMemo, useRef, useState } from "react";
import type { Action, Engine, GameState, PlayerState, Rect, RoundResult, Tip } from "../../engine";
import { backToFront, getCell } from "../../engine";
import type { Theme } from "../../themes";
import { PlayerPanel, PrivacyScreen, Stones, TaskCard, TrackBar, useKeys } from "../components";
import { MapView, type MapHandle, type OtherTip } from "../map/MapView";
import { stageAreas } from "../map/areas";
import { TipStage } from "../tip/TipStage";
import { sfx } from "../sound";
import { useI18n, type I18n, type TKey } from "../i18n";

export interface SoloRecordInfo {
  rank: number;
  best: { rounds: number; cardPoints: number; reachedEnd: boolean; date: string }[];
}

/** set when the game is played online: each player acts on their own device */
export interface OnlineContext {
  me: string;
  tipped: string[];
  /** open tipping: live, unconfirmed stones of the current tipper */
  draft?: { playerId: string; tip: Partial<Tip> } | null;
  /** open tipping: report my placed stones while I tip */
  onDraft?: (tip: Partial<Tip>) => void;
  offline: string[];
  isHost: boolean;
  onToLobby: () => void;
  onLeave: () => void;
}

export interface GameScreenProps {
  online?: OnlineContext;
  engine: Engine;
  state: GameState;
  dispatch: (a: Action) => void;
  theme: Theme;
  debugGrid: boolean;
  showStates: boolean;
  onNewGame: () => void;
  onMenu: () => void;
  onSoloFinished?: (state: GameState) => SoloRecordInfo | null;
}

function unionRect(a: Rect, b: Rect): Rect {
  return {
    lonMin: Math.min(a.lonMin, b.lonMin),
    lonMax: Math.max(a.lonMax, b.lonMax),
    latMin: Math.min(a.latMin, b.latMin),
    latMax: Math.max(a.latMax, b.latMax),
  };
}

export function GameScreen(props: GameScreenProps) {
  const { engine, state, theme } = props;
  const { t } = useI18n();
  const solo = state.setup.mode === "solo";
  const colors = engine.colors(state);
  const track = engine.trackConfig(state);
  const rs = engine.ruleset(state);
  const cardHex = (key: string) => theme.cardColors[key] ?? "#999";
  const colorOf = (id: string) => engine.cardColor(state, id).key;
  const online = props.online;
  // online with secret tips everybody tips at the same time – nobody in particular is "current"
  const openTips = !!state.setup.options.openTips;
  const actor = online && state.phase === "tip" && !openTips ? null : engine.currentActor(state);

  // online: chime when it becomes my turn (also when I act again in a new phase or round)
  const myTurn = !!online && (actor === online.me || (state.phase === "tip" && !openTips && !online.tipped.includes(online.me)));
  const prevTurn = useRef<{ myTurn: boolean; phase: string; round: number } | null>(null);
  useEffect(() => {
    const prev = prevTurn.current;
    if (myTurn && (!prev || !prev.myTurn || prev.phase !== state.phase || prev.round !== state.round)) sfx.yourTurn();
    prevTurn.current = { myTurn, phase: state.phase, round: state.round };
  }, [myTurn, state.phase, state.round]);

  let content: JSX.Element;
  switch (state.phase) {
    case "setup":
      content = (
        <Centered>
          <button className="btn primary big" onClick={() => props.dispatch({ type: "START" })}>
            {t("game.start")}
          </button>
        </Centered>
      );
      break;
    case "choose":
      content = <ChooseView {...props} />;
      break;
    case "trade":
      content = <TradeView {...props} />;
      break;
    case "tip":
      content = online && openTips ? (
        <OpenTipView {...props} online={online} key={`tip-${state.round}-${actor}`} />
      ) : online ? (
        <OnlineTipView {...props} online={online} key={`tip-${state.round}`} />
      ) : (
        <TipView {...props} key={`tip-${state.round}-${actor}`} />
      );
      break;
    case "challenge":
      content = <ChallengeView {...props} />;
      break;
    case "score":
      content = <RevealView {...props} />;
      break;
    case "finalScoring":
      content = (
        <Centered>
          <div className="panel center-panel">
            <div className="label">{t("final.label")}</div>
            <h2>{state.outOfCards ? t("final.noCards") : solo ? t("final.soloEnd") : t("final.multiEnd")}</h2>
            <p>{solo ? t("final.soloText") : t("final.multiText")}</p>
            <button className="btn primary big" onClick={() => props.dispatch({ type: "FINAL_SCORING" })} autoFocus>
              {t("final.button")}
            </button>
          </div>
        </Centered>
      );
      break;
    case "end":
      content = <EndView {...props} />;
      break;
  }

  return (
    <div className="game">
      <div className="game-main">{content}</div>
      <footer className="board">
        <PlayerPanel
          players={state.players}
          colors={colors}
          colorOf={colorOf}
          cardHex={cardHex}
          current={actor}
          multipleTrades={rs.tradesPerPlayer > 1}
          showChips={state.setup.options.challenge && !solo}
          offline={online?.offline}
          pending={online && state.phase === "tip" && !openTips ? state.players.filter((p) => !online.tipped.includes(p.id)).map((p) => p.id) : undefined}
        />
        <TrackBar players={state.players} track={track} endLabel={t(`endzone.${rs.id}` as TKey)} />
        <div className="label board-legend">
          {solo ? t("board.goal", { n: track.endZoneStart }) : t("board.endzone", { n: track.endZoneStart })}
          {state.endTriggered && state.phase !== "end" && <span className="warn"> · {t("board.lastRound")}</span>}
          {" · " + t("board.deck", { n: state.deck.length }) + " · " + t("board.discard", { n: state.discard.length })}
        </div>
      </footer>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="centered">{children}</div>;
}

/** task card for a card id, localised */
function Card({ engine, state, theme, cardId, ...rest }: Pick<GameScreenProps, "engine" | "state" | "theme"> & { cardId: string } & Partial<React.ComponentProps<typeof TaskCard>>) {
  const i18n = useI18n();
  const pl = engine.place(cardId);
  const c = engine.cardColor(state, cardId);
  return <TaskCard ruleset={state.setup.ruleset} color={c} colorHex={theme.cardColors[c.key]} name={i18n.placeName(pl)} hint={i18n.placeHint(pl)} {...rest} />;
}

// ---------------- choose ----------------

function ChooseView({ engine, state, dispatch, theme, online }: GameScreenProps) {
  const { t } = useI18n();
  const chooser = state.chooseQueue[0];
  const canAct = !online || online.me === chooser;
  const p = state.players.find((x) => x.id === chooser)!;
  const order = state.chooseQueue.map((id) => state.players.find((x) => x.id === id)!.name);
  return (
    <div className="phase-view">
      <div className="phase-head">
        <div className="label">{t("choose.head", { n: state.round })}</div>
        <h2>
          <span style={{ color: p.color }}>{p.name}</span>
          {t("choose.title")}
        </h2>
        <p className="muted">{t("choose.order", { order: order.join(" → ") })}</p>
        {!canAct && <p className="waiting">{t("online.waitingFor", { name: p.name })}</p>}
      </div>
      <div className="card-grid">
        {state.offer.map((id) => (
          <Card
            key={id}
            engine={engine}
            state={state}
            theme={theme}
            cardId={id}
            onClick={
              canAct
                ? () => {
                    sfx.select();
                    dispatch({ type: "CHOOSE", playerId: chooser, cardId: id });
                  }
                : undefined
            }
            extra={<div className="label keep-note">{t("card.keep", { n: engine.cardColor(state, id).keepMinStones })}</div>}
          />
        ))}
      </div>
      <HandsOverview engine={engine} state={state} theme={theme} />
    </div>
  );
}

function HandsOverview({ engine, state, theme }: Pick<GameScreenProps, "engine" | "state" | "theme">) {
  const { t } = useI18n();
  const held = state.players.filter((p) => state.hands[p.id]);
  if (!held.length) return null;
  return (
    <div className="hands">
      <div className="label">{t("hands.label")}</div>
      <div className="card-grid small">
        {held.map((p) => (
          <Card key={p.id} compact engine={engine} state={state} theme={theme} cardId={state.hands[p.id]!} hint={undefined} owner={p.name} />
        ))}
      </div>
    </div>
  );
}

// ---------------- trade ----------------

function TradeView({ engine, state, dispatch, theme, online }: GameScreenProps) {
  const { t } = useI18n();
  const pid = state.tradeQueue[0];
  const canAct = !online || online.me === pid;
  const p = state.players.find((x) => x.id === pid)!;
  const card = state.hands[pid]!;
  const viaStone = p.tradesLeft === 0;
  const solo = state.setup.mode === "solo";
  useKeys(
    (e) => {
      if (!canAct) return;
      if (e.key === "Enter") dispatch({ type: "TRADE", playerId: pid, trade: false });
      if (e.key.toLowerCase() === "t") dispatch({ type: "TRADE", playerId: pid, trade: true });
    },
    [pid, canAct],
  );
  return (
    <div className="phase-view">
      <div className="phase-head">
        <div className="label">{t("trade.head", { n: state.round })}</div>
        <h2>
          <span style={{ color: p.color }}>{p.name}</span>
          {t("trade.title")}
        </h2>
        <p className="muted">{viaStone ? t("trade.viaStone") : t("trade.text", { n: p.tradesLeft })}</p>
      </div>
      <div className="card-grid single">
        <Card engine={engine} state={state} theme={theme} cardId={card} round={state.round} owner={solo ? undefined : p.name} />
      </div>
      {canAct ? (
        <div className="row gap center">
          <button className="btn big" onClick={() => dispatch({ type: "TRADE", playerId: pid, trade: true })}>
            {viaStone ? t("trade.buttonStone") : t("trade.button")} <span className="key">T</span>
          </button>
          <button className="btn primary big" onClick={() => dispatch({ type: "TRADE", playerId: pid, trade: false })} autoFocus>
            {t("trade.keep")} <span className="key">Enter</span>
          </button>
        </div>
      ) : (
        <p className="waiting center-text">{t("online.waitingFor", { name: p.name })}</p>
      )}
      {!solo && <HandsOverview engine={engine} state={state} theme={theme} />}
    </div>
  );
}

// ---------------- tip ----------------

function TipView({ engine, state, dispatch, theme, debugGrid, showStates }: GameScreenProps) {
  const { t } = useI18n();
  const solo = state.setup.mode === "solo";
  const pid = engine.currentActor(state)!;
  const p = state.players.find((x) => x.id === pid)!;
  const [ready, setReady] = useState(solo);
  const card = state.hands[pid]!;
  const done = state.players.filter((x) => state.tips[x.id]).length;

  if (!ready) {
    return <PrivacyScreen name={p.name} color={p.color} message={t("privacy.progress", { done, total: state.players.length })} onReady={() => setReady(true)} />;
  }
  return (
    <TipStage
      grid={engine.ctx.grid}
      theme={theme}
      limit={state.stoneLimit[pid] ?? 4}
      debugGrid={debugGrid}
      showStates={showStates}
      playerColor={p.color}
      card={
        <Card
          engine={engine}
          state={state}
          theme={theme}
          cardId={card}
          round={state.round}
          owner={solo ? undefined : p.name}
          extra={<div className="label keep-note">{t("card.keepCorrect", { n: engine.cardColor(state, card).keepMinStones })}</div>}
        />
      }
      onConfirm={(tip) => dispatch({ type: "TIP", playerId: pid, tip })}
    />
  );
}

function OnlineTipView({ engine, state, dispatch, theme, debugGrid, showStates, online }: GameScreenProps & { online: OnlineContext }) {
  const i18n = useI18n();
  const { t } = i18n;
  const me = online.me;
  const myTip = state.tips[me];
  const card = state.hands[me]!;
  if (myTip) {
    const waiting = state.players.filter((p) => !online.tipped.includes(p.id));
    return (
      <div className="phase-view">
        <div className="phase-head">
          <div className="label">{t("online.tipHead", { n: state.round })}</div>
          <h2>{t("online.tipSent")}</h2>
          <p className="mono">{i18n.tip(myTip)}</p>
          <p className="waiting">{t("online.waitingForTips", { names: waiting.map((p) => p.name).join(", ") })}</p>
        </div>
        <div className="card-grid single">
          <Card engine={engine} state={state} theme={theme} cardId={card} round={state.round} />
        </div>
      </div>
    );
  }
  const p = state.players.find((x) => x.id === me)!;
  return (
    <TipStage
      grid={engine.ctx.grid}
      theme={theme}
      limit={state.stoneLimit[me] ?? 4}
      debugGrid={debugGrid}
      showStates={showStates}
      playerColor={p.color}
      card={
        <Card
          engine={engine}
          state={state}
          theme={theme}
          cardId={card}
          round={state.round}
          extra={
            <div className="label keep-note">
              {t("card.keepCorrect", { n: engine.cardColor(state, card).keepMinStones })} · {t("online.tippedCount", { n: online.tipped.length, total: state.players.length })}
            </div>
          }
        />
      }
      onConfirm={(tip) => dispatch({ type: "TIP", playerId: me, tip })}
    />
  );
}

/** confirmed tips of this round (open tipping), optionally without one player */
function confirmedTips(state: GameState, without?: string): OtherTip[] {
  return backToFront(state.players)
    .filter((p) => p.id !== without && state.tips[p.id])
    .map((p) => ({ id: p.id, name: p.name, color: p.color, tip: state.tips[p.id]! }));
}

/**
 * Online with open tipping: players tip one after another (back to front). The current player
 * tips on the map and sees the tips given so far; everybody else watches live.
 */
function OpenTipView(props: GameScreenProps & { online: OnlineContext }) {
  const { engine, state, dispatch, theme, debugGrid, showStates, online } = props;
  const i18n = useI18n();
  const { t } = i18n;
  const me = online.me;
  const actorId = engine.currentActor(state);
  const order = backToFront(state.players);

  if (actorId === me) {
    const p = state.players.find((x) => x.id === me)!;
    const card = state.hands[me]!;
    return (
      <TipStage
        grid={engine.ctx.grid}
        theme={theme}
        limit={state.stoneLimit[me] ?? 4}
        debugGrid={debugGrid}
        showStates={showStates}
        playerColor={p.color}
        others={confirmedTips(state, me)}
        onDraft={online.onDraft}
        card={
          <Card
            engine={engine}
            state={state}
            theme={theme}
            cardId={card}
            round={state.round}
            owner={p.name}
            extra={
              <div className="label keep-note">
                {t("online.yourTurnTip")} · {t("card.keepCorrect", { n: engine.cardColor(state, card).keepMinStones })}
              </div>
            }
          />
        }
        onConfirm={(tip) => dispatch({ type: "TIP", playerId: me, tip })}
      />
    );
  }
  return <WatchTips {...props} actorId={actorId} order={order} />;
}

function WatchTips({ engine, state, theme, debugGrid, showStates, online, actorId, order }: GameScreenProps & { online: OnlineContext; actorId: string | null; order: PlayerState[] }) {
  const i18n = useI18n();
  const { t } = i18n;
  const mapRef = useRef<MapHandle>(null);
  const actor = state.players.find((p) => p.id === actorId);
  const draft = online.draft && online.draft.playerId === actorId && online.draft.tip.side ? online.draft : null;
  const others: OtherTip[] = [...confirmedTips(state)];
  if (actor && draft) others.push({ id: actor.id, name: actor.name, color: actor.color, tip: draft.tip, live: true });

  return (
    <div className="play">
      <div className="play-map">
        <MapView
          ref={mapRef}
          grid={engine.ctx.grid}
          style={theme.map}
          overlay={debugGrid ? "debug" : "game"}
          others={others}
          showStates={showStates}
          zoneLabels={i18n.zoneLabels}
          ariaLabel={t("map.aria")}
        />
        <div className="zoombar">
          <button className="btn small" onClick={() => mapRef.current?.zoomBy(1.5)} aria-label={t("map.zoomIn")}>
            +
          </button>
          <button className="btn small" onClick={() => mapRef.current?.zoomBy(1 / 1.5)} aria-label={t("map.zoomOut")}>
            −
          </button>
          <button className="btn small" onClick={() => mapRef.current?.reset()} aria-label={t("map.reset")}>
            ⟲
          </button>
        </div>
      </div>
      <aside className="play-side">
        <section className="panel">
          <div className="label">{t("online.tipHead", { n: state.round })}</div>
          {actor && (
            <h2 className="waiting-title">
              <span style={{ color: actor.color }}>{actor.name}</span>
              {t("online.tipping")}
            </h2>
          )}
          <p className="muted small">{t("online.othersOnMap")}</p>
        </section>
        {actor && <Card engine={engine} state={state} theme={theme} cardId={state.hands[actor.id]!} round={state.round} owner={actor.name} />}
        <section className="panel">
          <div className="label panel-title">{t("online.tipsSoFar")}</div>
          <ul className="roundtips">
            {order.map((p) => {
              const card = state.hands[p.id]!;
              const c = engine.cardColor(state, card);
              const tip = state.tips[p.id];
              const live = p.id === actorId && draft ? draft.tip : null;
              return (
                <li key={p.id} className={p.id === actorId ? "current" : ""}>
                  <span className="player-dot" style={{ background: p.color }} />
                  <span className="rt-name">{p.name}</span>
                  <span className="colorchip" style={{ background: theme.cardColors[c.key] }} />
                  <span className="rt-card">{i18n.placeName(engine.place(card))}</span>
                  <span className="mono rt-tip">{tip ? i18n.tip(tip) : live ? `${i18n.tip(live as Tip)} …` : p.id === actorId ? "…" : "–"}</span>
                  <span className="rt-res">{tip ? "✓" : ""}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </aside>
    </div>
  );
}

// ---------------- challenge ----------------

function ChallengeView({ engine, state, dispatch, theme, online }: GameScreenProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const pid = state.challengeQueue[0];
  const canAct = !online || online.me === pid;
  const p = state.players.find((x) => x.id === pid)!;
  const challenged = new Set(Object.values(state.challenges));
  return (
    <div className="phase-view">
      <div className="phase-head">
        <div className="label">{t("challenge.head", { n: state.round })}</div>
        <h2>
          <span style={{ color: p.color }}>{p.name}</span>
          {t("challenge.title")}
        </h2>
        <p className="muted">{t("challenge.text")}</p>
      </div>
      <table className="tips-table">
        <thead>
          <tr>
            <th>{t("challenge.player")}</th>
            <th>{t("challenge.card")}</th>
            <th>{t("challenge.tip")}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {state.players.map((x) => {
            const card = state.hands[x.id]!;
            const c = engine.cardColor(state, card);
            const by = Object.keys(state.challenges).find((k) => state.challenges[k] === x.id);
            return (
              <tr key={x.id}>
                <td>
                  <span className="player-dot" style={{ background: x.color }} /> {x.name}
                </td>
                <td>
                  <span className="colorchip" style={{ background: theme.cardColors[c.key] }} /> {i18n.placeName(engine.place(card))}
                </td>
                <td className="mono">{i18n.tip(state.tips[x.id]!)}</td>
                <td>
                  {by ? (
                    <span className="label">{t("challenge.by", { name: state.players.find((q) => q.id === by)!.name })}</span>
                  ) : canAct && x.id !== pid && !challenged.has(x.id) ? (
                    <button className="btn small" onClick={() => dispatch({ type: "CHALLENGE", playerId: pid, targetId: x.id })}>
                      {t("challenge.button")}
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {canAct ? (
        <div className="row center">
          <button className="btn primary big" onClick={() => dispatch({ type: "CHALLENGE", playerId: pid, targetId: null })} autoFocus>
            {t("challenge.pass")}
          </button>
        </div>
      ) : (
        <p className="waiting center-text">{t("online.waitingFor", { name: p.name })}</p>
      )}
    </div>
  );
}

// ---------------- reveal ----------------

function moveText(i18n: I18n, r: RoundResult, name: string, you: boolean): string {
  const { t } = i18n;
  if (!r.evaluation.correct) return you ? t("move.stayYou") : t("move.stay", { name });
  const m = r.move!;
  const skippedN = m.to - m.from - m.steps;
  const skipped = skippedN <= 0 ? "" : skippedN === 1 ? t("move.skipped1") : t("move.skipped", { n: skippedN });
  const vars = { name, n: m.steps, fields: m.steps === 1 ? t("move.field") : t("move.fields"), from: m.from, to: m.to, skipped };
  return you ? t("move.advanceYou", vars) : t("move.advance", vars);
}

function RevealView(props: GameScreenProps) {
  const { engine, state, dispatch, theme, debugGrid, showStates } = props;
  const i18n = useI18n();
  const { t } = i18n;
  const solo = state.setup.mode === "solo";
  const latest = state.roundResults[state.roundResults.length - 1] as RoundResult | undefined;
  const [revealed, setRevealed] = useState(0);
  const mapRef = useRef<MapHandle>(null);
  const resultKey = `${state.round}-${state.roundResults.length}`;
  const nextId = state.scoreQueue[0];

  // solo: reveal immediately (guarded – effects may run twice in StrictMode)
  const autoRevealed = useRef(-1);
  useEffect(() => {
    if (solo && state.roundResults.length === 0 && state.scoreQueue.length > 0 && autoRevealed.current !== state.round) {
      autoRevealed.current = state.round;
      dispatch({ type: "REVEAL" });
    }
  }, [solo, state.round, state.roundResults.length, state.scoreQueue.length, dispatch]);

  // stone-by-stone animation
  useEffect(() => {
    if (!latest) return;
    setRevealed(0);
    const n = latest.evaluation.stones;
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setRevealed(i);
      if (i <= n) (latest.evaluation.stages[i - 1] ? sfx.correct : sfx.wrong)();
      if (i > n) {
        clearInterval(timer);
        if (latest.evaluation.correct) sfx.step();
      }
    }, 550);
    // zoom so that both the solution square and the tipped area are visible
    const loc = latest.evaluation.location;
    const cell = getCell(engine.ctx.grid, loc.zone, loc.square);
    const areas = stageAreas(engine.ctx.grid, latest.tip);
    const tipArea = areas[areas.length - 1];
    const focusTimer = setTimeout(() => {
      if (!cell) return;
      const r = tipArea ? unionRect(cell, tipArea) : cell;
      // margin: 0.6°/0.4° (Germany), or 15 % of a square on maps with larger squares (Europe)
      const mx = Math.max(0.6, 0.15 * (cell.lonMax - cell.lonMin));
      const my = Math.max(0.4, 0.15 * (cell.latMax - cell.latMin));
      mapRef.current?.focus({ lonMin: r.lonMin - mx, lonMax: r.lonMax + mx, latMin: r.latMin - my, latMax: r.latMax + my });
    }, 50);
    return () => {
      clearInterval(timer);
      clearTimeout(focusTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultKey]);

  const animDone = !latest || revealed > latest.evaluation.stones;
  const next = () => {
    if (!animDone && latest) return setRevealed(latest.evaluation.stones + 1);
    if (state.scoreQueue.length > 0) dispatch({ type: "REVEAL" });
    else dispatch({ type: "NEXT_ROUND" });
  };
  useKeys(
    (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      }
    },
    [next],
  );

  const nextLabel =
    state.scoreQueue.length > 0
      ? t("reveal.next", { name: state.players.find((p) => p.id === nextId)!.name.toUpperCase() })
      : state.endTriggered || (solo && state.round >= engine.ctx.rules.solo.maxRounds)
        ? t("reveal.final")
        : t("reveal.nextRound");

  const card = latest ? engine.place(latest.cardId) : null;
  const color = latest ? engine.cardColor(state, latest.cardId) : null;
  const player = latest ? state.players.find((p) => p.id === latest.playerId)! : null;
  const sol = latest && card ? card.solutions[latest.evaluation.solutionIndex] : null;
  const note = sol ? i18n.solutionNote(sol) : undefined;

  return (
    <div className="play">
      <div className="play-map">
        <MapView
          ref={mapRef}
          grid={engine.ctx.grid}
          style={theme.map}
          overlay={debugGrid ? "debug" : "game"}
          tip={latest && revealed > 0 ? truncate(latest, revealed) : {}}
          stageResults={latest ? latest.evaluation.stages.slice(0, revealed) : undefined}
          solutions={latest && animDone ? card!.solutions : undefined}
          showStates={showStates}
          zoneLabels={i18n.zoneLabels}
          ariaLabel={t("map.aria")}
        />
      </div>
      <aside className="play-side">
        {!latest && (
          <div className="panel">
            <div className="label">{t("reveal.head", { n: state.round })}</div>
            <h2>{t("reveal.allTipped")}</h2>
            <p className="muted">{t("reveal.order")}</p>
            <RoundTips {...props} />
          </div>
        )}
        {latest && card && color && player && sol && (
          <>
            <Card engine={engine} state={state} theme={theme} cardId={latest.cardId} round={state.round} owner={solo ? undefined : player.name} />
            <section className="panel">
              <div className="label panel-title">{solo ? t("reveal.yourTip") : t("reveal.tipOf", { name: player.name.toUpperCase() })}</div>
              <Stones tip={latest.tip} results={latest.evaluation.stages} revealed={revealed} playerColor={player.color} />
              {animDone && (
                <div className="reveal-result" role="status">
                  <div className={`verdict ${latest.evaluation.correct ? "good" : "bad"}`}>{latest.evaluation.correct ? t("verdict.right") : t("verdict.wrong")}</div>
                  <p className="mono">
                    {t("reveal.at", { coord: i18n.coord(sol.lat, sol.lon) })}
                    <br />
                    {i18n.location(latest.evaluation.location)}
                  </p>
                  {note && <p className="muted small">{t("reveal.ref", { note })}</p>}
                  {card.solutions.length > 1 && <p className="muted small">{t("reveal.multi", { n: card.solutions.length })}</p>}
                  <p>{moveText(i18n, latest, player.name, solo)}</p>
                  <p className="muted">
                    {latest.kept
                      ? t("reveal.kept", { color: i18n.colorLabel(color.key) })
                      : latest.evaluation.correct
                        ? t("reveal.discardMin", { n: color.keepMinStones })
                        : t("reveal.discard")}
                  </p>
                  {latest.challengedBy && (
                    <p>
                      {t("reveal.challenged", { name: state.players.find((p) => p.id === latest.challengedBy)!.name })}
                      {latest.challengeOutcome === "upheld" ? t("reveal.upheld") : t("reveal.rejected")}
                    </p>
                  )}
                </div>
              )}
            </section>
            {!solo && <RoundTips {...props} />}
          </>
        )}
        {state.endTriggered && <div className="msg warn">{t("reveal.endWarn")}</div>}
        <button className="btn primary big confirm" onClick={next} autoFocus>
          {animDone ? nextLabel : t("reveal.skip")} <span className="key">Enter</span>
        </button>
      </aside>
    </div>
  );
}

function truncate(r: RoundResult, n: number) {
  const tp = r.tip;
  return {
    side: tp.side,
    ...(n >= 2 && tp.zone ? { zone: tp.zone } : {}),
    ...(n >= 3 && tp.square !== undefined ? { square: tp.square } : {}),
    ...(n >= 4 && tp.quarter ? { quarter: tp.quarter } : {}),
  };
}

function RoundTips({ engine, state, theme }: GameScreenProps) {
  const i18n = useI18n();
  const done = new Map(state.roundResults.map((r) => [r.playerId, r]));
  const order = [...state.roundResults.map((r) => r.playerId), ...state.scoreQueue];
  return (
    <ul className="roundtips">
      {order.map((pid) => {
        const p = state.players.find((x) => x.id === pid)!;
        const r = done.get(pid);
        const card = state.hands[pid]!;
        const c = engine.cardColor(state, card);
        return (
          <li key={pid} className={r ? (r.evaluation.correct ? "good" : "bad") : ""}>
            <span className="player-dot" style={{ background: p.color }} />
            <span className="rt-name">{p.name}</span>
            <span className="colorchip" style={{ background: theme.cardColors[c.key] }} />
            <span className="rt-card">{i18n.placeName(engine.place(card))}</span>
            <span className="mono rt-tip">{i18n.tip(state.tips[pid]!)}</span>
            <span className="rt-res">{r ? (r.evaluation.correct ? `+${r.move!.to - r.move!.from}` : "✗") : "…"}</span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------- end ----------------

function EndView(props: GameScreenProps) {
  const { state, theme } = props;
  const i18n = useI18n();
  const { t } = i18n;
  const final = state.final!;
  const solo = state.setup.mode === "solo";
  const [shown, setShown] = useState(0);
  const [rec, setRec] = useState<SoloRecordInfo | null>(null);

  useEffect(() => {
    if (solo) setRec(props.onSoloFinished?.(state) ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solo]);

  useEffect(() => {
    sfx.fanfare();
    if (!final.awards.length) return;
    let i = 0;
    const timer = setInterval(() => {
      i += 1;
      setShown(i);
      sfx.step();
      if (i >= final.awards.length) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [final]);

  const reasonLabel = (key: string) => (key === "chips" ? t("reason.chips") : key === "sets" ? t("reason.sets") : i18n.colorLabel(key));
  const ranking = useMemo(() => backToFront(state.players).reverse(), [state.players]);

  if (solo && final.solo) {
    const s = final.solo;
    return (
      <div className="phase-view">
        <div className="phase-head">
          <div className="label">{t("end.soloLabel")}</div>
          <h2>{s.reachedEnd ? t("end.soloReached", { n: s.rounds }) : t("end.soloAborted", { n: s.rounds })}</h2>
          <p>
            {t("end.cardPoints")} <strong>{s.cardPoints}</strong> ({Object.entries(s.keptByColor).map(([k, n]) => `${reasonLabel(k)} ${n}`).join(" · ")})
          </p>
          {rec && <p className="label">{t("end.rank", { n: rec.rank })}</p>}
        </div>
        {rec && (
          <ol className="records">
            {rec.best.slice(0, 5).map((r, i) => (
              <li key={i}>
                {r.reachedEnd ? t("end.recRounds", { n: r.rounds }) : `– (${t("end.recRounds", { n: r.rounds })})`} · {t("end.recCards", { n: r.cardPoints })} ·{" "}
                <span className="muted">{r.date}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="row gap center">
          <button className="btn primary big" onClick={props.onNewGame}>
            {t("end.again")}
          </button>
          <button className="btn big" onClick={props.onMenu}>
            {t("end.menu")}
          </button>
        </div>
      </div>
    );
  }

  const winners = final.winners.map((id) => state.players.find((p) => p.id === id)!.name);
  return (
    <div className="phase-view">
      <div className="phase-head">
        <div className="label">{t("end.label")}</div>
        <h2>
          {shown >= final.awards.length
            ? winners.length > 1
              ? t("end.winsTie", { names: winners.join(" & ") })
              : t("end.wins", { name: winners[0] })
            : t("end.running")}
        </h2>
      </div>
      <ul className="awards">
        {final.awards.slice(0, shown).map((a, i) => {
          const p = state.players.find((x) => x.id === a.playerId)!;
          return (
            <li key={i} className="pop">
              <span className="colorchip" style={{ background: theme.cardColors[a.reason] ?? "transparent" }} />
              <span>{reasonLabel(a.reason)}</span>
              <span className="player-dot" style={{ background: p.color }} /> {p.name}
              <span className="mono">
                +{a.points} ({a.move.from} → {a.move.to})
              </span>
            </li>
          );
        })}
        {final.awards.length === 0 && <li className="muted">{t("end.none")}</li>}
      </ul>
      {shown >= final.awards.length && (
        <>
          <ol className="ranking">
            {ranking.map((p: PlayerState) => (
              <li key={p.id} className={final.winners.includes(p.id) ? "winner" : ""}>
                <span className="player-dot" style={{ background: p.color }} /> {p.name} <span className="mono">{t("end.field", { n: p.position })}</span>
              </li>
            ))}
          </ol>
          {props.online ? (
            <div className="row gap center">
              {props.online.isHost ? (
                <button className="btn primary big" onClick={props.online.onToLobby}>
                  {t("online.rematch")}
                </button>
              ) : (
                <p className="waiting">{t("online.waitHostRematch")}</p>
              )}
              <button className="btn big" onClick={props.online.onLeave}>
                {t("online.leave")}
              </button>
            </div>
          ) : (
            <div className="row gap center">
              <button className="btn primary big" onClick={props.onNewGame}>
                {t("end.new")}
              </button>
              <button className="btn big" onClick={props.onMenu}>
                {t("end.menu")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
