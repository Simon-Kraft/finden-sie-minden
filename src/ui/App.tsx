import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Action, GameSetup, GameState, GridConfig } from "../engine";
import { buildGrid, createEngine, EngineError, todayString } from "../engine";
import { makeContext, regionOf, regions, type RegionId } from "../config";
import { applyTheme, getTheme, THEMES } from "../themes";
import { Header, useKeys } from "./components";
import { I18nProvider, TITLE, translate } from "./i18n";
import { addSoloRecord, loadGame, loadGridOverride, loadSettings, saveGame, saveSettings, type SavedGame, type Settings } from "./storage";
import { setSoundEnabled } from "./sound";
import { MenuScreen, type MenuTarget } from "./screens/MenuScreen";
import { SetupScreen } from "./screens/SetupScreen";
import { GameScreen } from "./screens/GameScreen";
import { DailyScreen } from "./screens/DailyScreen";
import { GridEditorScreen } from "./screens/GridEditorScreen";
import { RulesScreen } from "./screens/RulesScreen";
import { OnlineScreen, type OnlineHeaderInfo } from "./screens/OnlineScreen";
import { RegionScreen } from "./screens/RegionScreen";
import { useOnline } from "../online/useOnline";
import { RegionProvider } from "./region";
import { regionMap } from "./map/regionMaps";
import { loadMapLayers } from "./map/mapData";

type Screen = "region" | "menu" | "setup-multi" | "setup-solo" | "game" | "daily" | "grid" | "rules" | "online";

/** room code from an invitation link (?room=CODE) */
function inviteCodeFromUrl(): string | null {
  const code = new URLSearchParams(location.search).get("room");
  return code ? code.toUpperCase().replace(/[^A-Z0-9]/g, "") || null : null;
}

function engineFor(region: RegionId, grid: GridConfig) {
  return createEngine(makeContext(region, { grid: buildGrid(grid) }));
}

/** stored values that no longer build (old / broken data) are ignored */
function validGrid(g: GridConfig | null): GridConfig | null {
  try {
    if (g) buildGrid(g);
    return g;
  } catch {
    return null;
  }
}
function validGame(g: SavedGame | null): SavedGame | null {
  return g && validGrid(g.grid) ? g : null;
}

type PerRegion<T> = Record<RegionId, T>;
const perRegion = <T,>(f: (r: RegionId) => T): PerRegion<T> => ({ germany: f("germany"), europe: f("europe") });

export function App() {
  const [settings, setSettings] = useState<Settings>(() => {
    const s = loadSettings();
    return { ...s, region: regionOf(s.region) };
  });
  const region = settings.region;
  const [inviteCode] = useState(inviteCodeFromUrl);
  // the map choice comes first (before the main menu); invitation links go straight to the room
  const [screen, setScreen] = useState<Screen>(inviteCode ? "online" : "region");
  const online = useOnline();
  const [onlineHeader, setOnlineHeader] = useState<OnlineHeaderInfo | null>(null);
  const [gridOverrides, setGridOverrides] = useState<PerRegion<GridConfig | null>>(() => perRegion((r) => validGrid(loadGridOverride(r))));
  const [games, setGames] = useState<PerRegion<SavedGame | null>>(() => perRegion((r) => validGame(loadGame(r))));
  const game = games[region];
  const gridOverride = gridOverrides[region];
  const setGame = useCallback((r: RegionId, g: SavedGame | null) => setGames((gs) => ({ ...gs, [r]: g })), []);
  const [debugGrid, setDebugGrid] = useState(false);
  const soloRecorded = useRef(new Map<string, NonNullable<SavedGame["soloRecord"]>>());
  const [error, setError] = useState<string | null>(null);

  const theme = getTheme(settings.theme);
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.title = TITLE;
  }, [settings.lang]);

  // load the map data of the chosen region in the background, so the map is ready when needed
  useEffect(() => {
    loadMapLayers(region).catch(() => undefined);
  }, [region]);

  const activeGrid = gridOverride ?? regions[region].grid;
  const gameEngine = useMemo(() => engineFor(region, game?.grid ?? activeGrid), [region, game?.grid, activeGrid]);
  const freshEngine = useMemo(() => engineFor(region, activeGrid), [region, activeGrid]);

  // grid / state toggles only make sense where a map is visible
  const phase = game?.state.phase;
  const onlinePhase = screen === "online" ? onlineHeader?.phase : undefined;
  const hasMap =
    screen === "grid" ||
    screen === "daily" ||
    (screen === "game" && (phase === "tip" || phase === "score")) ||
    onlinePhase === "tip" ||
    onlinePhase === "score";

  useKeys(
    (e) => {
      if (hasMap && (e.key === "g" || e.key === "G")) setDebugGrid((d) => !d);
    },
    [hasMap],
  );

  const persist = useCallback(
    (g: SavedGame | null) => {
      setGame(region, g);
      saveGame(region, g);
    },
    [region, setGame],
  );

  const dispatch = useCallback(
    (a: Action) => {
      setGames((gs) => {
        const g = gs[region];
        if (!g) return gs;
        try {
          const state = gameEngine.apply(g.state, a);
          const next: SavedGame = { ...g, state, savedAt: new Date().toISOString() };
          saveGame(region, next);
          setError(null);
          return { ...gs, [region]: next };
        } catch (e) {
          if (e instanceof EngineError) {
            setError(translate(settings.lang, "error.prefix") + e.message);
            return gs;
          }
          throw e;
        }
      });
    },
    [gameEngine, region, settings.lang],
  );

  const startGame = (setup: GameSetup) => {
    const engine = freshEngine;
    let state: GameState = engine.newGame(setup);
    state = engine.apply(state, { type: "START" });
    persist({ state, grid: activeGrid, region, savedAt: new Date().toISOString() });
    setScreen("game");
  };

  const pickRegion = (r: RegionId) => {
    setSettings((s) => ({ ...s, region: r }));
    setScreen("menu");
  };

  const onMenu = (t: MenuTarget) => {
    if (t === "region") setScreen("region");
    else if (t === "resume") setScreen("game");
    else if (t === "online") setScreen("online");
    else if (t === "multi") setScreen("setup-multi");
    else if (t === "solo") setScreen("setup-solo");
    else setScreen(t);
  };

  const toggleTheme = () => {
    const ids = Object.keys(THEMES);
    const next = ids[(ids.indexOf(theme.id) + 1) % ids.length];
    setSettings((s) => ({ ...s, theme: next }));
  };

  // the optional state-border layer only exists on the Germany map
  const mapHasStates = regionMap(screen === "online" ? onlineHeader?.region ?? region : region).hasStates;

  const state = game?.state;
  const inGame = screen === "game" && state;
  const track = inGame ? gameEngine.trackConfig(state) : null;
  const leader = inGame ? Math.max(...state.players.map((p) => p.position)) : 0;

  return (
    <I18nProvider lang={settings.lang}>
    <div className="app">
      <Header
        theme={theme}
        sound={settings.sound}
        lang={settings.lang}
        round={inGame ? state.round : screen === "online" ? onlineHeader?.round : undefined}
        progress={inGame && track ? leader / track.endZoneStart : screen === "online" ? onlineHeader?.progress : undefined}
        progressLabel={
          inGame && track ? translate(settings.lang, "header.progress", { pos: leader, end: track.endZoneStart }) : screen === "online" ? onlineHeader?.label : undefined
        }
        onMenu={screen !== "menu" && screen !== "region" ? () => setScreen("menu") : undefined}
        onToggleSound={() => setSettings((s) => ({ ...s, sound: !s.sound }))}
        onToggleTheme={toggleTheme}
        onToggleLang={() => setSettings((s) => ({ ...s, lang: s.lang === "de" ? "en" : "de" }))}
        onToggleGrid={hasMap ? () => setDebugGrid((d) => !d) : undefined}
        gridOn={debugGrid}
        statesOn={settings.showStates}
        onToggleStates={hasMap && mapHasStates ? () => setSettings((s) => ({ ...s, showStates: !s.showStates })) : undefined}
      />
      {error && (
        <div className="msg global" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}
      <main className="app-main">
        <RegionProvider value={region}>
        {screen === "region" && <RegionScreen current={region} style={theme.map} onPick={pickRegion} />}
        {screen === "menu" && <MenuScreen region={region} saved={game} onlineCode={online.session?.code ?? null} onSelect={onMenu} />}
        {screen === "online" && (
          <OnlineScreen
            online={online}
            region={region}
            theme={theme}
            debugGrid={debugGrid}
            showStates={settings.showStates}
            inviteCode={inviteCode}
            onHeader={setOnlineHeader}
            onMenu={() => {
              if (!online.session) history.replaceState(null, "", location.pathname);
              setScreen("menu");
            }}
          />
        )}
        {screen === "setup-multi" && <SetupScreen solo={false} onStart={startGame} onBack={() => setScreen("menu")} />}
        {screen === "setup-solo" && <SetupScreen solo onStart={startGame} onBack={() => setScreen("menu")} />}
        {screen === "game" && game && (
          <GameScreen
            engine={gameEngine}
            state={game.state}
            dispatch={dispatch}
            theme={theme}
            debugGrid={debugGrid}
            showStates={settings.showStates}
            onMenu={() => setScreen("menu")}
            onNewGame={() => setScreen(game.state.setup.mode === "solo" ? "setup-solo" : "setup-multi")}
            onSoloFinished={(s) => {
              const r = s.final?.solo;
              if (!r) return null;
              if (game.soloRecord) return game.soloRecord;
              const key = `${region}:${s.setup.seed}:${s.history.length}`;
              const done = soloRecorded.current.get(key);
              if (done) return done;
              const res = addSoloRecord(region, {
                date: todayString(),
                ruleset: s.setup.ruleset,
                rounds: r.rounds,
                reachedEnd: r.reachedEnd,
                cardPoints: r.cardPoints,
                name: s.players[0].name,
              });
              const soloRecord = { rank: res.rank, best: res.records };
              soloRecorded.current.set(key, soloRecord);
              persist({ ...game, soloRecord });
              return soloRecord;
            }}
          />
        )}
        {screen === "game" && !game && <MenuScreen region={region} saved={null} onlineCode={online.session?.code ?? null} onSelect={onMenu} />}
        {screen === "daily" && <DailyScreen engine={freshEngine} theme={theme} debugGrid={debugGrid} showStates={settings.showStates} onMenu={() => setScreen("menu")} />}
        {screen === "grid" && (
          <GridEditorScreen
            key={region}
            region={region}
            theme={theme}
            current={activeGrid}
            onChange={(g) => setGridOverrides((o) => ({ ...o, [region]: g }))}
            onMenu={() => setScreen("menu")}
            showStates={settings.showStates}
          />
        )}
        {screen === "rules" && <RulesScreen onBack={() => setScreen("menu")} />}
        </RegionProvider>
      </main>
    </div>
    </I18nProvider>
  );
}
