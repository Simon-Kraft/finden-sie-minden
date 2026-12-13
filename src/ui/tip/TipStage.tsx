import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Grid, Tip } from "../../engine";
import type { Theme } from "../../themes";
import { KeyHints, Stones, useKeys, stageKey } from "../components";
import { MapView, type MapHandle, type OtherTip } from "../map/MapView";
import { useTipBuilder } from "./useTipBuilder";
import { sfx } from "../sound";
import { useI18n } from "../i18n";

export interface TipStageProps {
  grid: Grid;
  theme: Theme;
  limit: number;
  card: ReactNode;
  debugGrid: boolean;
  showStates: boolean;
  playerColor?: string;
  onConfirm: (tip: Tip) => void;
  footer?: ReactNode;
  /** other players' tips to show on the map (open tipping online) */
  others?: OtherTip[];
  /** called whenever the placed stones change (open tipping: shown live to the others) */
  onDraft?: (tip: Partial<Tip>) => void;
}

export function TipStage(props: TipStageProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const b = useTipBuilder(props.grid, props.limit);
  const mapRef = useRef<MapHandle>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // report placed stones once per change (the callback itself may change on every render)
  const placedKey = JSON.stringify(b.placed);
  const onDraft = useRef(props.onDraft);
  onDraft.current = props.onDraft;
  useEffect(() => {
    onDraft.current?.(JSON.parse(placedKey) as Partial<Tip>);
  }, [placedKey]);

  const confirm = () => {
    const tip = b.tip();
    if (!tip) return;
    sfx.confirm();
    props.onConfirm(tip);
  };

  useKeys(
    (e) => {
      const arrows: Record<string, "left" | "right" | "up" | "down"> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
      if (arrows[e.key]) {
        e.preventDefault();
        if (e.shiftKey) {
          const d = 60;
          const [dx, dy] = { left: [d, 0], right: [-d, 0], up: [0, d], down: [0, -d] }[arrows[e.key]];
          mapRef.current?.panBy(dx, dy);
        } else {
          b.moveCandidate(arrows[e.key]);
        }
      } else if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        confirm();
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (b.candidate) b.place();
        else if (b.nextStage) b.moveCandidate("right");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        b.removeLast();
      } else if (e.key === "+" || e.key === "=") {
        mapRef.current?.zoomBy(1.5);
      } else if (e.key === "-" || e.key === "_") {
        mapRef.current?.zoomBy(1 / 1.5);
      } else if (e.key === "0") {
        mapRef.current?.reset();
      }
    },
    [b, props.onConfirm],
  );

  const stageName = b.nextStage ? t(stageKey(b.nextStage - 1)) : null;
  const optionLabel = (o: { tip: Partial<Tip> }) => i18n.stageValue(o.tip, (b.nextStage ?? 1) - 1) ?? "";

  return (
    <div className="play">
      <div className="play-map">
        <MapView
          ref={mapRef}
          grid={props.grid}
          style={props.theme.map}
          overlay={props.debugGrid ? "debug" : "game"}
          tip={b.placed}
          others={props.others}
          candidate={b.candidate}
          hover={b.hover}
          showStates={props.showStates}
          zoneLabels={i18n.zoneLabels}
          ariaLabel={t("map.aria")}
          onPointClick={(lat, lon) => {
            const r = b.clickPoint(lat, lon);
            if (r === "invalid") setMsg(t("tip.outside"));
            else if (r === "full") setMsg(t("tip.full", { n: b.limit }));
            else setMsg(null);
          }}
          onPointHover={b.setHoverPoint}
          onPointLeave={b.clearHover}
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
        {props.card}

        <section className="panel">
          <div className="label panel-title">{t("tip.stones", { n: b.count, max: b.limit })}</div>
          <Stones tip={b.placed} candidate={b.candidate} limit={b.limit} playerColor={props.playerColor} />

          {stageName ? (
            <div className="options" role="group" aria-label={t("tip.groupAria", { n: b.nextStage!, stage: stageName })}>
              <div className="label">
                {t("tip.stage", { n: b.nextStage!, stage: stageName.toUpperCase() })} {b.nextStage === 1 ? t("tip.required") : t("tip.optional")}
              </div>
              <div className={`option-grid stage${b.nextStage}`}>
                {b.options.map((o) => {
                  const active =
                    b.candidate &&
                    (b.nextStage === 1
                      ? b.candidate.side === o.value
                      : b.nextStage === 2
                        ? b.candidate.zone === o.value
                        : b.nextStage === 3
                          ? String(b.candidate.square) === o.value
                          : b.candidate.quarter === o.value);
                  return (
                    <button
                      key={o.value}
                      className={`btn option ${active ? "active" : ""}`}
                      onClick={() => b.place(o.tip)}
                      aria-pressed={!!active}
                    >
                      {optionLabel(o)}
                    </button>
                  );
                })}
              </div>
              <div className="hint-text">{b.candidate ? t("tip.placeHint") : t("tip.chooseHint")}</div>
            </div>
          ) : (
            <div className="hint-text">{t("tip.allSet")}</div>
          )}

          {msg && (
            <div className="msg" role="status">
              {msg}
            </div>
          )}

          <div className="row gap">
            <button className="btn" onClick={b.removeLast} disabled={b.count === 0}>
              {t("tip.undo")}
            </button>
          </div>
        </section>

        <KeyHints
          items={[
            ["←→↑↓", t("keys.select")],
            ["Enter", t("keys.place")],
            ["⌫", t("keys.undo")],
            ["⇧+Enter", t("keys.confirm")],
            ["+/−", t("keys.zoom")],
            ["⇧+←→↑↓", t("keys.pan")],
          ]}
        />

        {props.footer}

        <button className="btn primary big confirm" onClick={confirm} disabled={b.count === 0}>
          {t("tip.confirm")} {b.count > 0 ? `· ${b.count} ${b.count === 1 ? t("tip.stone") : t("tip.stonesWord")}` : ""}
        </button>
      </aside>
    </div>
  );
}
