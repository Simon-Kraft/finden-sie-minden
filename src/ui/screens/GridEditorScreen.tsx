import { useMemo, useRef, useState } from "react";
import type { Grid, GridConfig, GridLocation } from "../../engine";
import { buildGrid, locate } from "../../engine";
import { regions, rulesets, type RegionId } from "../../config";
import { checkPlaces } from "../../data/checkPlaces";
import type { Theme } from "../../themes";
import { MapView, type MapHandle, type MapMarker } from "../map/MapView";
import { saveGridOverride } from "../storage";
import { useKeys } from "../components";
import { useI18n } from "../i18n";

export function GridEditorScreen({
  region,
  theme,
  current,
  onChange,
  onMenu,
  showStates,
}: {
  region: RegionId;
  theme: Theme;
  current: GridConfig;
  onChange: (g: GridConfig | null) => void;
  onMenu: () => void;
  showStates: boolean;
}) {
  const { places, grid: defaultGridConfig } = regions[region];
  const i18n = useI18n();
  const { t } = i18n;
  const [text, setText] = useState(() => JSON.stringify(current, null, 2));
  const [preview, setPreview] = useState<Grid>(() => buildGrid(current));
  const [error, setError] = useState<string | null>(null);
  const [click, setClick] = useState<{ lat: number; lon: number; loc: GridLocation } | null>(null);
  const [showPlaces, setShowPlaces] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const mapRef = useRef<MapHandle>(null);

  const parse = (): GridConfig | null => {
    try {
      const cfg = JSON.parse(text) as GridConfig;
      setPreview(buildGrid(cfg));
      setError(null);
      return cfg;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  };

  const report = useMemo(() => checkPlaces(places, preview, Object.values(rulesets)), [places, preview]);
  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = [];
    if (showPlaces) for (const p of places) for (const s of p.solutions) m.push({ lat: s.lat, lon: s.lon, kind: "debug" });
    if (click) m.push({ lat: click.lat, lon: click.lon, kind: "click" });
    return m;
  }, [places, showPlaces, click]);

  useKeys(
    (e) => {
      if (e.key === "+" || e.key === "=") mapRef.current?.zoomBy(1.5);
      if (e.key === "-") mapRef.current?.zoomBy(1 / 1.5);
      if (e.key === "0") mapRef.current?.reset();
    },
    [],
  );

  const download = () => {
    const blob = new Blob([text], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = region === "germany" ? "grid.json" : `grid-${region}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="play editor">
      <div className="play-map">
        <MapView
          region={region}
          ref={mapRef}
          grid={preview}
          style={theme.map}
          overlay="debug"
          markers={markers}
          showStates={showStates}
          zoneLabels={i18n.zoneLabels}
          ariaLabel={t("map.aria")}
          onPointClick={(lat, lon) => setClick({ lat, lon, loc: locate(preview, lat, lon) })}
        />
      </div>
      <aside className="play-side">
        <section className="panel">
          <div className="label panel-title">{t("grid.title")}</div>
          <p className="muted small">{t("grid.help")}</p>
          {click && (
            <div className="mono clickinfo">
              {i18n.coord(click.lat, click.lon, 4)}
              <br />
              {i18n.location(click.loc)}
              {click.loc.clamped && t("grid.outside")}
              <br />
              <button className="btn small" onClick={() => navigator.clipboard?.writeText(`${click.lat.toFixed(4)}, ${click.lon.toFixed(4)}`)}>
                {t("grid.copy")}
              </button>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={showPlaces} onChange={(e) => setShowPlaces(e.target.checked)} /> {t("grid.showPlaces", { n: places.length })}
          </label>
          <div className={`msg ${report.errors.length ? "" : "ok"}`}>
            {t("grid.check", { e: report.errors.length, b: report.info.filter((x) => x.includes("grenznah")).length })}
            {report.errors.slice(0, 5).map((e) => (
              <div key={e} className="small">
                {e}
              </div>
            ))}
          </div>
        </section>
        <section className="panel grow">
          <div className="label panel-title">{region === "germany" ? "grid.json" : `grid-${region}.json`}</div>
          <textarea className="json" value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} aria-label={t("grid.jsonAria")} />
          {error && <div className="msg">{error}</div>}
          {notice && <div className="msg ok">{notice}</div>}
          <div className="row gap wrap">
            <button className="btn" onClick={parse}>
              {t("grid.preview")}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                const cfg = parse();
                if (!cfg) return;
                saveGridOverride(region, cfg);
                onChange(cfg);
                setNotice(t("grid.saved"));
              }}
            >
              {t("grid.apply")}
            </button>
            <button
              className="btn"
              onClick={() => {
                saveGridOverride(region, null);
                onChange(null);
                setText(JSON.stringify(defaultGridConfig, null, 2));
                setPreview(buildGrid(defaultGridConfig));
                setNotice(t("grid.resetDone"));
              }}
            >
              {t("grid.reset")}
            </button>
            <button className="btn" onClick={download}>
              {t("grid.download")}
            </button>
          </div>
        </section>
        <button className="btn big" onClick={onMenu}>
          {t("grid.menu")}
        </button>
      </aside>
    </div>
  );
}
