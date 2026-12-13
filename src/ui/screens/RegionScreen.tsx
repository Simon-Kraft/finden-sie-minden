// Start screen: choose the map (Germany or Europe) before the main menu.

import { useEffect, useRef, useState } from "react";
import { buildGrid } from "../../engine";
import { REGION_IDS, regions, type RegionId } from "../../config";
import type { MapStyle } from "../../themes";
import { drawBaseMap } from "../map/canvasMap";
import { loadMapLayers } from "../map/mapData";
import { regionMap } from "../map/regionMaps";
import { TITLE, useI18n } from "../i18n";

export function RegionScreen({ current, style, onPick }: { current: RegionId; style: MapStyle; onPick: (r: RegionId) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  // selection: arrow keys or mouse move it, Enter / Space / click picks
  const [sel, setSel] = useState(() => Math.max(0, REGION_IDS.indexOf(current)));
  const selRef = useRef(sel);
  selRef.current = sel;
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (dir) {
        e.preventDefault();
        const next = (selRef.current + dir + REGION_IDS.length) % REGION_IDS.length;
        setSel(next);
        cards.current[next]?.focus();
      } else if ((e.key === "Enter" || e.key === " ") && !(document.activeElement instanceof HTMLButtonElement)) {
        // focus is elsewhere (e.g. after a mouse hover): pick the highlighted map
        e.preventDefault();
        onPick(REGION_IDS[selRef.current]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPick]);

  return (
    <div className="screen menu">
      <div className="menu-card panel region-panel">
        <div className="label">{t("region.kicker")}</div>
        <h1 className="title">{TITLE}</h1>
        <p className="tagline">{t("region.title")}</p>
        <div className="region-choice" role="radiogroup" aria-label={t("region.title")}>
          {REGION_IDS.map((r, i) => {
            const g = regions[r].grid;
            return (
              <button
                key={r}
                ref={(el) => {
                  cards.current[i] = el;
                }}
                className={`region-card ${i === sel ? "selected" : ""}`}
                role="radio"
                aria-checked={i === sel}
                tabIndex={i === sel ? 0 : -1}
                onClick={() => onPick(r)}
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                autoFocus={i === sel}
              >
                <RegionThumb region={r} style={style} />
                <span className="region-name">
                  <Flag region={r} />
                  {i18n.regionLabel(r).toUpperCase()}
                </span>
                <span className="region-sub">{t(r === "germany" ? "region.germanySub" : "region.europeSub")}</span>
                <span className="muted small">
                  {t("region.places", { n: regions[r].places.length })} · {t("region.gridInfo", { m: g.meridian, n: g.latNorth, s: g.latSouth })}
                </span>
                {r === current && <span className="label badge region-last">{t("region.last")}</span>}
              </button>
            );
          })}
        </div>
        <p className="muted small">{t("region.hint")}</p>
        <p className="muted small region-keys">
          <span className="key">←</span> <span className="key">→</span> {t("region.keys")} · <span className="key">↵</span> {t("region.enter")}
        </p>
      </div>
    </div>
  );
}

/**
 * Small hand-drawn flag on a pole (own drawing, muted "old map" colours, ink outline):
 * Germany black-red-gold, Europe twelve gold stars on blue.
 */
export function Flag({ region }: { region: RegionId }) {
  // waving cloth: top and bottom edges are the same gentle curve, shifted down
  const wave = (y: number) => `M6,${y} C12,${y - 2.2} 18,${y + 2.2} 24,${y} S34,${y - 2.2} 36,${y}`;
  const stripe = (y0: number, y1: number) => `${wave(y0)} L36,${y1} C34,${y1 - 2.2} 30,${y1 - 2.2} 24,${y1} S12,${y1 - 2.2} 6,${y1} Z`;
  const ink = "var(--ink)";
  return (
    <svg className="flag" viewBox="0 0 40 30" width="40" height="30" aria-hidden="true">
      {/* pole with a knob */}
      <line x1="5" y1="2.5" x2="5" y2="29" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="5" cy="2.2" r="1.5" fill="#c9a25a" stroke={ink} strokeWidth="0.8" />
      {region === "germany" ? (
        <g stroke="none">
          <path d={stripe(4, 10)} fill="#2e231a" />
          <path d={stripe(10, 16)} fill="#a8402f" />
          <path d={stripe(16, 22)} fill="#d9a62e" />
        </g>
      ) : (
        <g>
          <path d={stripe(4, 22)} fill="#3f6a8a" stroke="none" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * 2 * Math.PI;
            const x = 21 + 5.6 * Math.sin(a);
            const y = 13 - 5.6 * Math.cos(a) + 0.9 * Math.sin((x - 6) / 4.8);
            return <circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r="0.95" fill="#e3b448" />;
          })}
        </g>
      )}
      {/* ink outline of the cloth */}
      <path d={stripe(4, 22)} fill="none" stroke={ink} strokeWidth="1.1" strokeLinejoin="round" />
    </svg>
  );
}

/** small preview: the region's base map with its grid (drawn once the map data is loaded) */
function RegionThumb({ region, style }: { region: RegionId; style: MapStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    const draw = () => {
      const canvas = ref.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx || !alive) return;
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (cw < 10 || ch < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);

      const grid = buildGrid(regions[region].grid);
      const proj = regionMap(region).proj;
      const b = grid.bounds;
      const m = 0.06 * (b.latMax - b.latMin);
      const [x0, y0] = proj.project(b.lonMin - m, b.latMax + m);
      const [x1, y1] = proj.project(b.lonMax + m, b.latMin - m);
      const scale = Math.min(cw / (x1 - x0), ch / (y1 - y0)) * dpr;
      const offsetX = (dpr * cw) / 2 - (scale * (x0 + x1)) / 2;
      const offsetY = (dpr * ch) / 2 - (scale * (y0 + y1)) / 2;
      drawBaseMap({ ctx, widthPx: canvas.width, heightPx: canvas.height, scale, offsetX, offsetY, dpr, style, showStates: false, region });

      // grid: squares thin, meridian and zone borders bold
      const px = dpr / scale;
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      ctx.setLineDash([]);
      ctx.strokeStyle = style.gridMinor;
      ctx.lineWidth = 0.8 * px;
      for (const c of grid.cells) {
        const r = proj.rect(c);
        ctx.strokeRect(r.x, r.y, r.width, r.height);
      }
      ctx.strokeStyle = style.gridMajor;
      ctx.lineWidth = 1.8 * px;
      const [mx, top] = proj.project(grid.meridian, b.latMax);
      const [, bottom] = proj.project(grid.meridian, b.latMin);
      const [left] = proj.project(b.lonMin, 0);
      const [right] = proj.project(b.lonMax, 0);
      ctx.beginPath();
      ctx.moveTo(mx, top);
      ctx.lineTo(mx, bottom);
      for (const lat of [grid.latNorth, grid.latSouth]) {
        const [, y] = proj.project(0, lat);
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
      }
      ctx.stroke();
    };
    draw();
    loadMapLayers(region)
      .then(draw)
      .catch(() => undefined);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(draw) : null;
    if (ref.current) ro?.observe(ref.current);
    return () => {
      alive = false;
      ro?.disconnect();
    };
  }, [region, style]);

  return <canvas ref={ref} className="region-thumb" aria-hidden="true" />;
}
