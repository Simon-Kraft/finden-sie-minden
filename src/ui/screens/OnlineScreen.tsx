import { useEffect, useMemo, useState } from "react";
import type { Action, RulesetId } from "../../engine";
import { buildGrid, createEngine } from "../../engine";
import { makeContext, REGION_IDS, regionOf, regions, rulesets, type RegionId } from "../../config";
import { PLAYER_COLORS } from "../../config/colors";
import type { Theme } from "../../themes";
import type { OnlineApi } from "../../online/useOnline";
import { MAX_NAME_LENGTH, ROOM_CODE_LENGTH, type LobbyInfo, type RoomSettings } from "../../online/protocol";
import { load, save } from "../storage";
import { useI18n, type TKey } from "../i18n";
import { GameScreen } from "./GameScreen";
import { RegionProvider } from "../region";

export interface OnlineHeaderInfo {
  region: RegionId;
  phase: string;
  round: number;
  progress: number;
  label: string;
}

interface Props {
  online: OnlineApi;
  /** map chosen in the app – a new room starts with it */
  region: RegionId;
  theme: Theme;
  debugGrid: boolean;
  showStates: boolean;
  /** room code from an invitation link (?room=CODE) */
  inviteCode: string | null;
  onMenu: () => void;
  onHeader: (info: OnlineHeaderInfo | null) => void;
}

export function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}?room=${code}`;
}

export function OnlineScreen(props: Props) {
  const { online } = props;
  const { t } = useI18n();
  const { session, lobby, game, status } = online;

  // rejoin a stored session automatically (reload, coming back from the menu)
  useEffect(() => {
    if (session && status === "idle" && (!props.inviteCode || props.inviteCode === session.code)) {
      online.connect({ t: "rejoin", code: session.code, token: session.token });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep the room code in the URL, so a reload rejoins
  useEffect(() => {
    if (session) history.replaceState(null, "", `?room=${session.code}`);
  }, [session]);

  const errorText = online.error ? errorMessage(t, online.error.code, online.error.message) : null;
  const banner =
    status === "reconnecting" ? <div className="msg warn global-inline">{t("online.reconnecting")}</div> : errorText ? <div className="msg global-inline" onClick={online.clearError}>{errorText}</div> : null;

  if (session && lobby && lobby.status === "playing" && game) {
    return (
      <>
        {banner}
        <OnlineGame {...props} lobby={lobby} />
      </>
    );
  }
  if (session && lobby) {
    return (
      <>
        {banner}
        <Lobby online={online} lobby={lobby} me={session.playerId} onMenu={props.onMenu} />
      </>
    );
  }
  if (session && (status === "connecting" || status === "reconnecting" || status === "open")) {
    return (
      <div className="screen">
        <div className="panel center-panel">
          {banner}
          <p>{t("online.connecting")}</p>
        </div>
      </div>
    );
  }
  return <Entry online={online} region={props.region} inviteCode={props.inviteCode} error={banner} />;
}

function errorMessage(t: ReturnType<typeof useI18n>["t"], code: string, message: string): string {
  const key = `online.err.${code}` as TKey;
  const translated = t(key);
  return translated === key ? t("online.err.generic", { msg: message }) : translated;
}

// ---------------- entry ----------------

function Entry({ online, region, inviteCode, error }: { online: OnlineApi; region: RegionId; inviteCode: string | null; error: React.ReactNode }) {
  const { t } = useI18n();
  const [name, setName] = useState(() => load<string>("online-name", ""));
  const [color, setColor] = useState(() => load<string>("online-color", PLAYER_COLORS[1]));
  const [code, setCode] = useState(inviteCode ?? "");
  const busy = online.status === "connecting";
  const validName = name.trim().length > 0;

  const remember = () => {
    save("online-name", name.trim());
    save("online-color", color);
  };
  const create = () => {
    remember();
    online.connect({ t: "create", name: name.trim(), color, region });
  };
  const join = () => {
    remember();
    online.connect({ t: "join", code: code.trim().toUpperCase(), name: name.trim(), color });
  };

  return (
    <div className="screen">
      <div className="panel setup-panel">
        <div className="label">{t("online.label")}</div>
        <h1>{t("online.title")}</h1>
        {inviteCode ? <p className="invite-note">{t("online.invited", { code: inviteCode })}</p> : <p className="muted">{t("online.text")}</p>}
        {error}

        <fieldset>
          <legend className="label">{t("online.yourName")}</legend>
          <input aria-label={t("online.yourName")} value={name} maxLength={MAX_NAME_LENGTH} onChange={(e) => setName(e.target.value)} autoFocus />
        </fieldset>
        <fieldset>
          <legend className="label">{t("online.yourColor")}</legend>
          <div className="swatches" role="radiogroup" aria-label={t("online.yourColor")}>
            {PLAYER_COLORS.map((c) => (
              <button key={c} className={`swatch ${color === c ? "active" : ""}`} style={{ background: c }} onClick={() => setColor(c)} role="radio" aria-checked={color === c} aria-label={c} />
            ))}
          </div>
        </fieldset>

        <div className="online-choice">
          <section className={`panel inset ${inviteCode ? "primary-choice" : ""}`}>
            <h2>{t("online.joinTitle")}</h2>
            <div className="row gap wrap">
              <input
                className="code-input"
                aria-label={t("online.code")}
                placeholder={t("online.code")}
                value={code}
                maxLength={ROOM_CODE_LENGTH + 2}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && validName && code.trim().length >= ROOM_CODE_LENGTH && join()}
              />
              <button className={`btn big ${inviteCode ? "primary" : ""}`} onClick={join} disabled={!validName || code.trim().length < ROOM_CODE_LENGTH || busy}>
                {t("online.join")}
              </button>
            </div>
          </section>
          {!inviteCode && (
            <section className="panel inset">
              <h2>{t("online.create")}</h2>
              <button className="btn primary big" onClick={create} disabled={!validName || busy}>
                {t("online.create")}
              </button>
            </section>
          )}
        </div>
        {busy && <p className="muted">{t("online.connecting")}</p>}
      </div>
    </div>
  );
}

// ---------------- lobby ----------------

function Lobby({ online, lobby, me, onMenu }: { online: OnlineApi; lobby: LobbyInfo; me: string; onMenu: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const isHost = lobby.hostId === me;
  const [copied, setCopied] = useState(false);
  const link = inviteLink(lobby.code);
  const s = lobby.settings;

  const setSettings = (patch: Partial<RoomSettings>) =>
    online.send({ t: "settings", settings: { ...s, region: regionOf(s.region), ...patch, options: { ...s.options, ...(patch.options ?? {}) } } });
  const move = (i: number, dir: -1 | 1) => {
    const ids = lobby.players.map((p) => p.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    online.send({ t: "order", playerIds: ids });
  };
  const shuffle = () => {
    const ids = lobby.players.map((p) => p.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    online.send({ t: "order", playerIds: ids });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };
  const share = () => navigator.share?.({ title: "Finden Sie Minden?", url: link }).catch(() => undefined);
  const optionalColor = rulesets[s.ruleset].colors.find((c) => c.optional);
  const roomRegion = regionOf(s.region);

  return (
    <div className="screen">
      <div className="panel setup-panel lobby">
        <div className="label">{t("online.label")}</div>
        <h1 className="room-code">{t("online.room", { code: lobby.code })}</h1>

        <fieldset>
          <legend className="label">{t("online.invite")}</legend>
          <p className="muted small">{t("online.inviteHint")}</p>
          <div className="row gap wrap">
            <input className="invite-link" readOnly value={link} onFocus={(e) => e.target.select()} aria-label={t("online.invite")} />
            <button className="btn primary" onClick={copy}>
              {copied ? t("online.copied") : t("online.copy")}
            </button>
            {typeof navigator.share === "function" && (
              <button className="btn" onClick={share}>
                {t("online.share")}
              </button>
            )}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">{t("online.players", { n: lobby.players.length, max: lobby.maxPlayers })}</legend>
          <ol className="player-setup">
            {lobby.players.map((p, i) => (
              <li key={p.id} className={p.connected ? "" : "offline"}>
                <span className="label">{i + 1}.</span>
                <span className="player-dot" style={{ background: p.color }} />
                <strong>{p.name}</strong>
                {p.id === me && <span className="muted">{t("online.you")}</span>}
                {p.id === lobby.hostId && <span className="label badge">{t("online.host")}</span>}
                {!p.connected && <span className="label offline-tag">{t("online.offline")}</span>}
                {isHost && (
                  <span className="row">
                    <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t("setup.up")}>
                      ↑
                    </button>
                    <button className="btn small" onClick={() => move(i, 1)} disabled={i === lobby.players.length - 1} aria-label={t("setup.down")}>
                      ↓
                    </button>
                    {p.id !== lobby.hostId && (
                      <button className="btn small" onClick={() => online.send({ t: "kick", playerId: p.id })}>
                        {t("online.kick")}
                      </button>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ol>
          <p className="muted small">{t("online.orderHint")}</p>
          {isHost && (
            <button className="btn" onClick={shuffle}>
              {t("setup.shuffle")}
            </button>
          )}
        </fieldset>

        <fieldset disabled={!isHost}>
          <legend className="label">{t("online.settings")}</legend>
          {!isHost && <p className="muted small">{t("online.onlyHost")}</p>}
          <div className="label">{t("online.map")}</div>
          <div className="row gap wrap">
            {REGION_IDS.map((r) => (
              <label key={r} className={`choice ${roomRegion === r ? "active" : ""}`}>
                <input type="radio" name="online-region" checked={roomRegion === r} onChange={() => setSettings({ region: r })} />
                <span>
                  <strong>{i18n.regionLabel(r)}</strong>
                  <br />
                  <span className="muted small">{t("region.places", { n: regions[r].places.length })}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="row gap wrap">
            {(Object.keys(rulesets) as RulesetId[]).map((id) => (
              <label key={id} className={`choice ${s.ruleset === id ? "active" : ""}`}>
                <input type="radio" name="online-ruleset" checked={s.ruleset === id} onChange={() => setSettings({ ruleset: id })} />
                <span>
                  <strong>{i18n.rulesetLabel(id)}</strong>
                  <br />
                  <span className="muted small">
                    {t("setup.playerRange", { max: rulesets[id].maxPlayers })} · {t("setup.trades", { n: rulesets[id].tradesPerPlayer })}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={!!s.options.openTips} onChange={(e) => setSettings({ options: { ...s.options, openTips: e.target.checked } })} />
            {t("online.openTips")}
          </label>
          <label className="check">
            <input type="checkbox" checked={s.options.multiTrade} onChange={(e) => setSettings({ options: { ...s.options, multiTrade: e.target.checked } })} />
            {t("setup.multiTrade")}
          </label>
          <label className="check">
            <input type="checkbox" checked={s.options.challenge} onChange={(e) => setSettings({ options: { ...s.options, challenge: e.target.checked } })} />
            {t("setup.challenge")}
          </label>
          {optionalColor && (
            <label className="check">
              <input type="checkbox" checked={s.options.expertCards} onChange={(e) => setSettings({ options: { ...s.options, expertCards: e.target.checked } })} />
              {t("setup.expert", { color: i18n.colorLabel(optionalColor.key), meaning: i18n.colorMeaning(s.ruleset, optionalColor.key) })}
            </label>
          )}
        </fieldset>

        <div className="row gap between">
          <button
            className="btn big"
            onClick={() => {
              online.leave();
              onMenu();
            }}
          >
            {t("online.leave")}
          </button>
          {isHost ? (
            <button className="btn primary big" onClick={() => online.send({ t: "start" })} disabled={lobby.players.length < 2}>
              {lobby.players.length < 2 ? t("online.needTwo") : t("online.start")}
            </button>
          ) : (
            <p className="waiting">{t("online.waitingFor", { name: lobby.players.find((p) => p.id === lobby.hostId)?.name ?? "Host" })}</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------- game ----------------

function OnlineGame(props: Props & { lobby: LobbyInfo }) {
  const { online, lobby } = props;
  const { t } = useI18n();
  const game = online.game!;
  const me = online.session!.playerId;
  const gridKey = JSON.stringify(game.grid);
  const engine = useMemo(() => createEngine(makeContext(game.region, { grid: buildGrid(game.grid) })), [game.region, gridKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const state = game.state;
  const track = engine.trackConfig(state);
  const leader = Math.max(...state.players.map((p) => p.position));
  const { onHeader } = props;
  useEffect(() => {
    onHeader({ region: game.region, phase: state.phase, round: state.round, progress: leader / track.endZoneStart, label: t("header.progress", { pos: leader, end: track.endZoneStart }) });
  }, [game.region, state.phase, state.round, leader, track.endZoneStart, onHeader, t]);
  useEffect(() => () => onHeader(null), [onHeader]);

  const dispatch = (action: Action) => online.send({ t: "action", seq: game.meta.seq, action });

  return (
    <RegionProvider value={game.region}>
    <GameScreen
      engine={engine}
      state={state}
      dispatch={dispatch}
      theme={props.theme}
      debugGrid={props.debugGrid}
      showStates={props.showStates}
      onMenu={props.onMenu}
      onNewGame={() => undefined}
      online={{
        me,
        tipped: game.meta.tipped,
        draft: online.draft && online.draft.seq === game.meta.seq ? { playerId: online.draft.playerId, tip: online.draft.tip } : null,
        onDraft: (tip) => online.send({ t: "draft", seq: game.meta.seq, tip }),
        offline: lobby.players.filter((p) => !p.connected).map((p) => p.id),
        isHost: lobby.hostId === me,
        onToLobby: () => online.send({ t: "toLobby" }),
        onLeave: () => {
          online.leave();
          props.onMenu();
        },
      }}
    />
    </RegionProvider>
  );
}
