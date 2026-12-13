import { useState } from "react";
import type { GameOptions, GameSetup, PlayerSetup, RulesetId } from "../../engine";
import { rulesets } from "../../config";
import { PLAYER_COLORS } from "../../config/colors";
import { load, save } from "../storage";
import { useI18n, type I18n } from "../i18n";


interface Draft {
  ruleset: RulesetId;
  players: PlayerSetup[];
  options: GameOptions;
}

const defaultDraft = (solo: boolean, i18n: I18n): Draft => ({
  ruleset: "classic-2007",
  players: solo
    ? [{ id: "p1", name: i18n.t("setup.me"), color: PLAYER_COLORS[0] }]
    : [
        { id: "p1", name: "Anna", color: PLAYER_COLORS[0] },
        { id: "p2", name: "Ben", color: PLAYER_COLORS[1] },
        { id: "p3", name: "Clara", color: PLAYER_COLORS[2] },
      ],
  options: { multiTrade: false, challenge: false, expertCards: false },
});

export function SetupScreen({ solo, onStart, onBack }: { solo: boolean; onStart: (s: GameSetup) => void; onBack: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const key = solo ? "setup-solo" : "setup-multi";
  const [d, setD] = useState<Draft>(() => load<Draft | null>(key, null) ?? defaultDraft(solo, i18n));
  const rs = rulesets[d.ruleset];
  const max = solo ? 1 : rs.maxPlayers;
  const players = d.players.slice(0, max);
  const optionalColor = rs.colors.find((c) => c.optional);

  const update = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setPlayer = (i: number, patch: Partial<PlayerSetup>) => update({ players: players.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= players.length) return;
    const next = players.slice();
    [next[i], next[j]] = [next[j], next[i]];
    update({ players: next });
  };
  const shuffleOrder = () => {
    const next = players.slice();
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    update({ players: next });
  };
  const add = () => {
    const used = new Set(players.map((p) => p.color));
    const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
    const id = `p${Date.now().toString(36)}`;
    update({ players: [...players, { id, name: t("setup.playerN", { n: players.length + 1 }), color }] });
  };

  const names = players.map((p) => p.name.trim());
  const valid = names.every((n) => n.length > 0) && new Set(names).size === names.length && players.length >= (solo ? 1 : 2);

  const start = () => {
    save(key, { ...d, players });
    onStart({
      ruleset: d.ruleset,
      mode: solo ? "solo" : "multi",
      players: players.map((p) => ({ ...p, name: p.name.trim() })),
      seed: (Math.random() * 2 ** 32) >>> 0,
      options: solo ? { ...d.options, challenge: false } : d.options,
    });
  };

  return (
    <div className="screen setup">
      <div className="panel setup-panel">
        <div className="label">{solo ? t("setup.soloLabel") : t("setup.multiLabel")}</div>
        <h1>{solo ? t("setup.soloTitle") : t("setup.multiTitle")}</h1>
        {solo && <p className="muted">{t("setup.soloText")}</p>}

        <fieldset>
          <legend className="label">{t("setup.ruleset")}</legend>
          <div className="row gap wrap">
            {(Object.keys(rulesets) as RulesetId[]).map((id) => (
              <label key={id} className={`choice ${d.ruleset === id ? "active" : ""}`}>
                <input type="radio" name="ruleset" checked={d.ruleset === id} onChange={() => update({ ruleset: id })} />
                <span>
                  <strong>{i18n.rulesetLabel(id)}</strong>
                  <br />
                  <span className="muted small">
                    {solo ? "" : `${t("setup.playerRange", { max: rulesets[id].maxPlayers })} · `}
                    {t("setup.trades", { n: rulesets[id].tradesPerPlayer })} ·{" "}
                    {rulesets[id].colors
                      .filter((c) => !c.optional)
                      .map((c) => i18n.colorLabel(c.key))
                      .join("/")}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">{solo ? t("setup.name") : t("setup.playersLegend")}</legend>
          <ol className="player-setup">
            {players.map((p, i) => (
              <li key={p.id}>
                {!solo && <span className="label">{i + 1}.</span>}
                <input aria-label={t("setup.nameAria", { n: i + 1 })} value={p.name} maxLength={16} onChange={(e) => setPlayer(i, { name: e.target.value })} />
                <div className="swatches" role="radiogroup" aria-label={t("setup.colorAria", { name: p.name })}>
                  {PLAYER_COLORS.map((c) => (
                    <button
                      key={c}
                      className={`swatch ${p.color === c ? "active" : ""}`}
                      style={{ background: c }}
                      onClick={() => setPlayer(i, { color: c })}
                      role="radio"
                      aria-checked={p.color === c}
                      aria-label={c}
                      disabled={players.some((q, j) => j !== i && q.color === c)}
                    />
                  ))}
                </div>
                {!solo && (
                  <span className="row">
                    <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t("setup.up")}>
                      ↑
                    </button>
                    <button className="btn small" onClick={() => move(i, 1)} disabled={i === players.length - 1} aria-label={t("setup.down")}>
                      ↓
                    </button>
                    <button className="btn small" onClick={() => update({ players: players.filter((_, j) => j !== i) })} disabled={players.length <= 2} aria-label={t("setup.remove")}>
                      ✕
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ol>
          {!solo && (
            <div className="row gap">
              <button className="btn" onClick={add} disabled={players.length >= max}>
                {t("setup.add")}
              </button>
              <button className="btn" onClick={shuffleOrder}>
                {t("setup.shuffle")}
              </button>
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend className="label">{t("setup.variants")}</legend>
          <label className="check">
            <input type="checkbox" checked={d.options.multiTrade} onChange={(e) => update({ options: { ...d.options, multiTrade: e.target.checked } })} />
            {t("setup.multiTrade")}
          </label>
          {!solo && (
            <label className="check">
              <input type="checkbox" checked={d.options.challenge} onChange={(e) => update({ options: { ...d.options, challenge: e.target.checked } })} />
              {t("setup.challenge")}
            </label>
          )}
          {optionalColor && (
            <label className="check">
              <input type="checkbox" checked={d.options.expertCards} onChange={(e) => update({ options: { ...d.options, expertCards: e.target.checked } })} />
              {t("setup.expert", { color: i18n.colorLabel(optionalColor.key), meaning: i18n.colorMeaning(d.ruleset, optionalColor.key) })}
            </label>
          )}
        </fieldset>

        {!valid && <div className="msg">{t("setup.invalid")}</div>}
        <div className="row gap between">
          <button className="btn big" onClick={onBack}>
            {t("setup.back")}
          </button>
          <button className="btn primary big" onClick={start} disabled={!valid}>
            {t("setup.start")}
          </button>
        </div>
      </div>
    </div>
  );
}
