import { useMemo, useState } from "react";
import type { Engine, Tip, TipEvaluation } from "../../engine";
import { colorOfPlace, dailyPlaces, dailyShareText, evaluateTip, todayString } from "../../engine";
import type { Theme } from "../../themes";
import { Stones, TaskCard, useKeys } from "../components";
import { MapView } from "../map/MapView";
import { TipStage } from "../tip/TipStage";
import { loadDaily, saveDaily } from "../storage";
import { sfx } from "../sound";
import { useI18n, type I18n } from "../i18n";
import { useRegion } from "../region";
import type { RegionId } from "../../config/regions";

const RULESET = "classic-2007";

function shareText(i18n: I18n, region: RegionId, date: string, results: TipEvaluation[], total: number) {
  return dailyShareText(date, results, total, {
    title: region === "germany" ? i18n.t("daily.shareTitle", { date }) : i18n.t("daily.shareTitleRegion", { date, region: i18n.regionLabel(region) }),
    points: i18n.t("daily.sharePoints", { a: total, b: results.length * 4 }),
  });
}

export function DailyScreen({ engine, theme, debugGrid, showStates, onMenu }: { engine: Engine; theme: Theme; debugGrid: boolean; showStates: boolean; onMenu: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const region = useRegion();
  const date = todayString();
  const rs = engine.ctx.rulesets[RULESET];
  const pool = useMemo(() => engine.ctx.places.filter((p) => p.category !== "sight_expert"), [engine]);
  const items = useMemo(() => dailyPlaces(pool, date, engine.ctx.rules.solo.dailyCount), [pool, date, engine]);
  const existing = loadDaily(region, date);
  const [replay, setReplay] = useState(false);
  const [index, setIndex] = useState(0);
  const [tips, setTips] = useState<Tip[]>([]);
  const [results, setResults] = useState<TipEvaluation[]>([]);
  const [showing, setShowing] = useState(false);
  const [copied, setCopied] = useState(false);

  const total = results.reduce((s, r) => s + (r.correct ? r.stones : 0), 0);
  const finished = results.length === items.length && !showing;

  const onConfirm = (tip: Tip) => {
    const ev = evaluateTip(engine.ctx.grid, tip, items[index].solutions);
    (ev.correct ? sfx.correct : sfx.wrong)();
    setTips([...tips, tip]);
    const next = [...results, ev];
    setResults(next);
    setShowing(true);
    if (next.length === items.length && !replay && !existing) {
      const tot = next.reduce((s, r) => s + (r.correct ? r.stones : 0), 0);
      saveDaily(region, { date, total: tot, share: shareText(i18n, region, date, next, tot) });
    }
  };
  const advance = () => {
    setShowing(false);
    setIndex((i) => i + 1);
  };
  useKeys(
    (e) => {
      if (showing && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        advance();
      }
    },
    [showing],
  );

  if (existing && !replay) {
    return (
      <Summary title={t("daily.title", { date })} total={existing.total} share={existing.share} onMenu={onMenu} copied={copied} setCopied={setCopied}>
        <p className="muted">{t("daily.played")}</p>
        <button className="btn" onClick={() => setReplay(true)}>
          {t("daily.practice")}
        </button>
      </Summary>
    );
  }

  if (finished) {
    return <Summary title={t("daily.title", { date })} total={total} share={shareText(i18n, region, date, results, total)} onMenu={onMenu} copied={copied} setCopied={setCopied} />;
  }

  const place = items[index];
  const color = colorOfPlace(rs, place);
  const card = (
    <TaskCard
      ruleset={RULESET}
      color={color}
      colorHex={theme.cardColors[color.key]}
      name={i18n.placeName(place)}
      hint={i18n.placeHint(place)}
      extra={<div className="label keep-note">{t("daily.place", { i: index + 1, n: items.length, pts: total })}</div>}
    />
  );

  if (showing) {
    const ev = results[index];
    const tip = tips[index];
    const sol = place.solutions[ev.solutionIndex];
    return (
      <div className="play">
        <div className="play-map">
          <MapView
            grid={engine.ctx.grid}
            style={theme.map}
            overlay={debugGrid ? "debug" : "game"}
            tip={tip}
            stageResults={ev.stages}
            solutions={place.solutions}
            showStates={showStates}
            zoneLabels={i18n.zoneLabels}
            ariaLabel={t("map.aria")}
          />
        </div>
        <aside className="play-side">
          {card}
          <section className="panel">
            <Stones tip={tip} results={ev.stages} revealed={4} />
            <div className={`verdict ${ev.correct ? "good" : "bad"}`}>{ev.correct ? t("daily.right", { n: ev.stones }) : t("daily.wrong")}</div>
            <p className="mono">
              {i18n.coord(sol.lat, sol.lon)}
              <br />
              {i18n.location(ev.location)}
            </p>
          </section>
          <button className="btn primary big confirm" onClick={advance} autoFocus>
            {index + 1 < items.length ? t("daily.next") : t("daily.result")} <span className="key">Enter</span>
          </button>
        </aside>
      </div>
    );
  }

  return <TipStage key={index} grid={engine.ctx.grid} theme={theme} limit={4} card={card} debugGrid={debugGrid} showStates={showStates} onConfirm={onConfirm} />;
}

function Summary(props: { title: string; total: number; share: string; onMenu: () => void; copied: boolean; setCopied: (b: boolean) => void; children?: React.ReactNode }) {
  const { t } = useI18n();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.share);
      props.setCopied(true);
    } catch {
      props.setCopied(false);
    }
  };
  return (
    <div className="screen">
      <div className="panel center-panel">
        <div className="label">{t("daily.label")}</div>
        <h2>{props.title}</h2>
        <div className="bigscore">{props.total} / 20</div>
        <pre className="share">{props.share}</pre>
        <div className="row gap center">
          <button className="btn primary" onClick={copy}>
            {props.copied ? t("daily.copied") : t("daily.copy")}
          </button>
          <button className="btn" onClick={props.onMenu}>
            {t("end.menu")}
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
