import { useEffect, useState, type ReactNode } from "react";
import type { ColorConfig, PlayerState, Tip, TrackConfig } from "../engine";
import { backToFront } from "../engine";
import type { Theme } from "../themes";
import { TITLE, useI18n, type Lang, type TKey } from "./i18n";

// ---------------- keyboard ----------------

export function useKeys(handler: (e: KeyboardEvent) => void, deps: unknown[]) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      // a focused button handles Enter/Space natively (click) – don't trigger a second action
      if (t && t.tagName === "BUTTON" && !e.shiftKey && (e.key === "Enter" || e.key === " ")) return;
      handler(e);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function Key({ children }: { children: ReactNode }) {
  return <kbd className="key">{children}</kbd>;
}

export function KeyHints({ items }: { items: [string, string][] }) {
  return (
    <div className="keyhints" aria-hidden="true">
      {items.map(([k, label]) => (
        <span key={k + label}>
          <Key>{k}</Key> {label}
        </span>
      ))}
    </div>
  );
}

// ---------------- header ----------------

export function Header(props: {
  round?: number;
  progress?: number; // 0..1
  progressLabel?: string;
  theme: Theme;
  sound: boolean;
  lang: Lang;
  onMenu?: () => void;
  onToggleSound: () => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  /** map-only toggles: only passed on screens that show a map */
  onToggleGrid?: () => void;
  gridOn?: boolean;
  onToggleStates?: () => void;
  statesOn?: boolean;
}) {
  const { t } = useI18n();
  return (
    <header className="topbar">
      {props.onMenu ? (
        <button className="btn ghost" onClick={props.onMenu} aria-label={t("header.menu")}>
          ☰<span className="btn-text"> {t("header.menu")}</span>
        </button>
      ) : (
        <span />
      )}
      <div className="topbar-mid">
        <span className="brand">{TITLE.toUpperCase()}</span>
        {props.round !== undefined && <span className="label nowrap">{t("header.round", { n: props.round })}</span>}
        {props.progress !== undefined && (
          <span className="progress" title={props.progressLabel} aria-label={props.progressLabel}>
            <span style={{ width: `${Math.min(100, Math.max(0, props.progress * 100))}%` }} />
          </span>
        )}
      </div>
      <div className="topbar-right">
        {props.onToggleGrid && (
          <button className={`btn ghost ${props.gridOn ? "on" : ""}`} onClick={props.onToggleGrid} title={t("header.gridTitle")} aria-pressed={props.gridOn}>
            ▦<span className="btn-text"> {t("header.grid")}</span> <Key>G</Key>
          </button>
        )}
        {props.onToggleStates && (
          <button className={`btn ghost ${props.statesOn ? "on" : ""}`} onClick={props.onToggleStates} title={t("header.statesTitle")} aria-pressed={props.statesOn}>
            ⌗<span className="btn-text"> {t("header.states")}</span>
          </button>
        )}
        <button className="btn ghost" onClick={props.onToggleLang} title={t("header.langTitle")} aria-label={t("header.langTitle")}>
          {props.lang === "de" ? "DE" : "EN"}
        </button>
        <button className="btn ghost" onClick={props.onToggleTheme} title={t("header.themeTitle")}>
          ◐<span className="btn-text"> {props.theme.id === "farflung" ? "RETRO" : "ATLAS"}</span>
        </button>
        <button className="btn ghost" onClick={props.onToggleSound} aria-pressed={props.sound} title={t("header.soundTitle")}>
          ♪<span className="btn-text"> {props.sound ? t("header.soundOn") : t("header.soundOff")}</span>
          {!props.sound && <span className="only-mobile">×</span>}
        </button>
      </div>
    </header>
  );
}

// ---------------- task card ----------------

export function TaskCard(props: {
  round?: number;
  ruleset: string;
  color: ColorConfig;
  colorHex: string;
  name: string;
  hint?: string;
  owner?: string;
  onClick?: () => void;
  selected?: boolean;
  compact?: boolean;
  extra?: ReactNode;
}) {
  const { t, colorLabel, colorMeaning } = useI18n();
  const content = (
    <>
      <div className="taskcard-strip" style={{ background: props.colorHex }} />
      <div className="taskcard-body">
        <div className="label taskcard-meta">
          {props.round !== undefined && <>{t("card.round", { n: props.round })} · </>}
          {t("card.card")} · {colorLabel(props.color.key).toUpperCase()}
          <span className="taskcard-kind"> · {colorMeaning(props.ruleset, props.color.key)}</span>
          {props.owner && <span className="taskcard-owner"> · {props.owner}</span>}
        </div>
        <div className="taskcard-name">{props.name}</div>
        {props.hint && <div className="taskcard-hint">{props.hint}</div>}
        {props.extra}
      </div>
    </>
  );
  const cls = `taskcard ${props.compact ? "compact" : ""} ${props.selected ? "selected" : ""}`;
  return props.onClick ? (
    <button className={cls} onClick={props.onClick}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

// ---------------- stones ----------------

export const stageKey = (i: number) => `stage.${i}` as TKey;

export function Stones(props: {
  tip: Partial<Tip>;
  limit?: number;
  candidate?: Partial<Tip> | null;
  /** evaluation: how many stones are revealed so far, and their correctness */
  results?: boolean[];
  revealed?: number;
  small?: boolean;
  playerColor?: string;
}) {
  const { t, stageValue } = useI18n();
  const limit = props.limit ?? 4;
  return (
    <ol className={`stones ${props.small ? "small" : ""}`}>
      {[0, 1, 2, 3].map((i) => {
        const v = stageValue(props.tip, i);
        const cand = !v && props.candidate ? stageValue(props.candidate, i) : null;
        const locked = i >= limit;
        const shown = props.results && props.revealed !== undefined && i < props.revealed;
        const res = shown ? props.results![i] : undefined;
        const stage = t(stageKey(i));
        const aria =
          t("stone.aria", { n: i + 1, stage, value: v ?? (locked ? t("stone.locked") : t("stone.empty")) }) +
          (res === undefined ? "" : res ? t("stone.correct") : t("stone.wrong"));
        return (
          <li
            key={i}
            className={`stone ${v ? "set" : ""} ${cand ? "cand" : ""} ${locked ? "locked" : ""} ${res === true ? "ok" : ""} ${res === false ? "bad" : ""}`}
            style={v && props.playerColor ? ({ "--stone": props.playerColor } as React.CSSProperties) : undefined}
            aria-label={aria}
          >
            <span className="stone-n">{i + 1}</span>
            <span className="stone-v">{v ?? cand ?? (locked ? "✕" : "·")}</span>
            {!props.small && <span className="stone-l">{stage}</span>}
            {res !== undefined && <span className="stone-r">{res ? "✓" : "✗"}</span>}
          </li>
        );
      })}
    </ol>
  );
}

// ---------------- track ----------------

export function TrackBar({ players, track, endLabel, animate = true }: { players: PlayerState[]; track: TrackConfig; endLabel?: string; animate?: boolean }) {
  const { t } = useI18n();
  const maxPos = Math.max(track.length, ...players.map((p) => p.position));
  const fields = Array.from({ length: maxPos + 1 }, (_, i) => i);
  const byField = new Map<number, PlayerState[]>();
  for (const p of players) byField.set(p.position, [...(byField.get(p.position) ?? []), p]);
  return (
    <div className="track" role="list" aria-label={t("track.aria")}>
      {fields.map((f) => {
        const here = byField.get(f) ?? [];
        const end = f >= track.endZoneStart;
        return (
          <div key={f} role="listitem" className={`field ${end ? "end" : ""} ${f > track.length ? "over" : ""}`} title={end ? endLabel : undefined}>
            <span className="field-n">{f}</span>
            <span className="field-tokens">
              {here.map((p) => {
                const label = t("track.token", { name: p.name, n: p.position });
                return <span key={p.id} className={`token ${animate ? "pop" : ""}`} style={{ background: p.color }} title={label} aria-label={label} />;
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- players ----------------

export function PlayerPanel(props: {
  players: PlayerState[];
  colors: ColorConfig[];
  colorOf: (cardId: string) => string;
  cardHex: (key: string) => string;
  current?: string | null;
  multipleTrades: boolean;
  showChips: boolean;
  /** online: players without a connection */
  offline?: string[];
  /** online, tip phase: players who still have to tip */
  pending?: string[];
}) {
  const { t, colorLabel } = useI18n();
  const order = backToFront(props.players).reverse();
  return (
    <ul className="players" aria-label={t("players.aria")}>
      {order.map((p) => {
        const counts = Object.fromEntries(props.colors.map((c) => [c.key, 0]));
        for (const id of p.kept) counts[props.colorOf(id)] = (counts[props.colorOf(id)] ?? 0) + 1;
        return (
          <li key={p.id} className={`player ${props.current === p.id || props.pending?.includes(p.id) ? "current" : ""} ${props.offline?.includes(p.id) ? "offline" : ""}`}>
            <span className="player-dot" style={{ background: p.color }} />
            <span className="player-name">{p.name}</span>
            {props.offline?.includes(p.id) && <span className="label offline-tag">{t("online.offline")}</span>}
            <span className="label player-pos" title={t("players.field")}>
              F{p.position}
            </span>
            <span className="player-meta label">
              {props.multipleTrades ? t("players.trades") : t("players.chip")} {p.tradesLeft}
              {props.showChips && (
                <>
                  {" · "}
                  {t("players.doubt")} {p.challengeChips}
                </>
              )}
            </span>
            <span className="player-cards">
              {props.colors.map((c) => (
                <span key={c.key} className="cardcount" style={{ background: props.cardHex(c.key) }} title={`${colorLabel(c.key)}: ${counts[c.key]}`}>
                  {counts[c.key]}
                </span>
              ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------- privacy screen ----------------

export function PrivacyScreen({ name, color, message, onReady }: { name: string; color: string; message?: string; onReady: () => void }) {
  const { t } = useI18n();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const tm = setTimeout(() => setArmed(true), 400);
    return () => clearTimeout(tm);
  }, []);
  useKeys(
    (e) => {
      if (armed && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        onReady();
      }
    },
    [armed, onReady],
  );
  return (
    <div className="privacy" role="dialog" aria-modal="true" aria-label={t("privacy.before") + name + t("privacy.after")}>
      <div className="privacy-card">
        <div className="label">{t("privacy.label")}</div>
        <h2>
          {t("privacy.before")}
          <span style={{ color }}>{name}</span>
          {t("privacy.after")}
        </h2>
        <p>{message ?? t("privacy.default")}</p>
        <button className="btn primary big" onClick={onReady} disabled={!armed} autoFocus>
          {t("privacy.go", { name: name.toUpperCase() })}
        </button>
      </div>
    </div>
  );
}
