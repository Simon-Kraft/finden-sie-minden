// Map view.
//
// Performance strategy (like web map libraries):
// - The static base map is rendered on a <canvas> that is larger than the visible area
//   (a margin on every side). The grid/selection overlay is a light SVG.
// - While the user zooms or pans, nothing is redrawn: the "stage" holding canvas and SVG
//   is only moved/scaled with a CSS transform, which the compositor/GPU does for free.
// - Once the gesture pauses (or the pre-rendered margin runs out) the transform is
//   "committed": the canvas is redrawn crisply for the new view and the CSS transform reset.
// - Degree labels live on their own small screen-space canvas and are redrawn per frame.

import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { select } from "d3-selection";
import "d3-transition";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import type { Grid, Quarter, Rect, Solution, Tip, ZoneId } from "../../engine";
import { cellsInZone, getCell, QUARTERS, quarterRect, squareOptions, quarterOptions } from "../../engine";
import type { MapStyle } from "../../themes";
import type { RegionId } from "../../config/regions";
import type { MapProjection } from "./projection";
import { regionMap, type RegionMap } from "./regionMaps";
import { loadMapLayers } from "./mapData";
import { useRegion } from "../region";
import { lastStageArea, stageAreas } from "./areas";
import { drawBaseMap, drawDegreeLabels, type ViewBox } from "./canvasMap";

export interface MapMarker {
  lat: number;
  lon: number;
  label?: string;
  kind?: "solution" | "debug" | "click";
}

/** another player's tip shown on the map (open tipping online) */
export interface OtherTip {
  id: string;
  name: string;
  color: string;
  tip: Partial<Tip>;
  /** still being placed (not confirmed yet) */
  live?: boolean;
}

export interface MapHandle {
  zoomBy(factor: number): void;
  panBy(dx: number, dy: number): void;
  reset(): void;
  focus(r: Rect): void;
}

export interface MapViewProps {
  /** which map (projection, extent, map data); default: the region of the current game */
  region?: RegionId;
  grid: Grid;
  style: MapStyle;
  /** "debug" = all grid lines, numbers and quarters */
  overlay: "none" | "game" | "debug";
  /** stones already placed */
  tip?: Partial<Tip>;
  /** next-stage candidate (tip incl. one extra stage) */
  candidate?: Partial<Tip> | null;
  /** hover preview (tip incl. one extra stage) */
  hover?: Partial<Tip> | null;
  /** evaluation display: per-stage correctness for `tip` */
  stageResults?: boolean[];
  solutions?: Solution[];
  markers?: MapMarker[];
  /** other players' tips (drawn below the own selection) */
  others?: OtherTip[];
  showStates?: boolean;
  zoneLabels?: Record<ZoneId, string>;
  onPointClick?: (lat: number, lon: number) => void;
  onPointHover?: (lat: number, lon: number) => void;
  onPointLeave?: () => void;
  ariaLabel?: string;
}

const DEFAULT_ZONE_LABELS: Record<ZoneId, string> = { N: "NORD", M: "MITTE", S: "SÜD" };
/** pre-rendered margin around the visible area, as a fraction of its size */
const MARGIN = 0.25;
/** commit (crisp redraw) this long after the last zoom/pan event */
const COMMIT_DELAY = 140;
/** never allocate more than this many device pixels for the base canvas */
const MAX_CANVAS_PIXELS = 16_000_000;

/** pannable area in projected units */
function panArea(rm: RegionMap) {
  const e = rm.panExtent;
  const [x0, y0] = rm.proj.project(e.lonMin, e.latMax);
  const [x1, y1] = rm.proj.project(e.lonMax, e.latMin);
  return { x0, y0, x1, y1 };
}

/** projection of the map being rendered (for the overlay helpers below) */
const ProjContext = createContext<MapProjection>(regionMap("germany").proj);

interface Layout {
  /** container size in CSS px */
  w: number;
  h: number;
  dpr: number;
  /** device pixel ratio actually used for the (large) base canvas */
  canvasDpr: number;
  /** pre-rendered margin in CSS px */
  mx: number;
  my: number;
  /** viewBox of the SVG overlay (projected units, container aspect ratio) */
  vb: ViewBox;
  /** CSS px per projected unit at zoom 1 */
  s: number;
}

function computeLayout(w: number, h: number, projection: MapProjection): Layout {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = projection.width;
  const H = projection.height;
  const size = w / h > W / H ? { w: (H * w) / h, h: H } : { w: W, h: (W * h) / w };
  const vb = { x: -(size.w - W) / 2, y: -(size.h - H) / 2, ...size };
  const mx = Math.round(w * MARGIN);
  const my = Math.round(h * MARGIN);
  const px = (w + 2 * mx) * (h + 2 * my);
  const canvasDpr = Math.min(dpr, Math.sqrt(MAX_CANVAS_PIXELS / px));
  return { w, h, dpr, canvasDpr, mx, my, vb, s: w / vb.w };
}

// ---------------- overlay helpers ----------------

function RectShape({ area, ...rest }: { area: Rect } & React.SVGProps<SVGRectElement>) {
  const b = useContext(ProjContext).rect(area);
  return <rect x={b.x} y={b.y} width={b.width} height={b.height} vectorEffect="non-scaling-stroke" {...rest} />;
}

function centerOf(projection: MapProjection, r: Rect): [number, number] {
  return projection.project((r.lonMin + r.lonMax) / 2, (r.latMin + r.latMax) / 2);
}

function Label({ r, text, k, size, color, font, weight }: { r: Rect; text: string; k: number; size: number; color: string; font: string; weight?: number }) {
  const [x, y] = centerOf(useContext(ProjContext), r);
  return (
    <text
      x={x}
      y={y}
      fontSize={size / k}
      fill={color}
      fontFamily={font}
      fontWeight={weight}
      textAnchor="middle"
      dominantBaseline="central"
      style={{ pointerEvents: "none" }}
      paintOrder="stroke"
      stroke="rgba(255,255,255,.6)"
      strokeWidth={2.5 / k}
    >
      {text}
    </text>
  );
}

function quarterLines(projection: MapProjection, c: Rect): string {
  const midLon = (c.lonMin + c.lonMax) / 2;
  const midLat = (c.latMin + c.latMax) / 2;
  const [x0, y0] = projection.project(c.lonMin, midLat);
  const [x1] = projection.project(c.lonMax, midLat);
  const [xm, ya] = projection.project(midLon, c.latMax);
  const [, yb] = projection.project(midLon, c.latMin);
  return `M${x0},${y0}H${x1}M${xm},${ya}V${yb}`;
}

function GridLines({ grid, style, debug }: { grid: Grid; style: MapStyle; debug: boolean }) {
  const projection = useContext(ProjContext);
  const b = grid.bounds;
  const [mx] = projection.project(grid.meridian, 0);
  const [, yTop] = projection.project(0, b.latMax);
  const [, yBot] = projection.project(0, b.latMin);
  const [xL] = projection.project(b.lonMin, 0);
  const [xR] = projection.project(b.lonMax, 0);
  const [, yN] = projection.project(0, grid.latNorth);
  const [, yS] = projection.project(0, grid.latSouth);
  const ns = { vectorEffect: "non-scaling-stroke" as const };
  return (
    <g fill="none" style={{ pointerEvents: "none" }}>
      <rect x={xL} y={yTop} width={xR - xL} height={yBot - yTop} stroke={style.gridMinor} strokeWidth={1} {...ns} />
      <path d={`M${mx},${yTop}V${yBot}`} stroke={style.gridMajor} strokeWidth={2.2} {...ns} />
      <path d={`M${xL},${yN}H${xR}M${xL},${yS}H${xR}`} stroke={style.gridMajor} strokeWidth={1.8} {...ns} />
      {debug &&
        grid.cells.map((c) => (
          <g key={c.label}>
            <RectShape area={c} fill="none" stroke={style.gridMinor} strokeWidth={1} />
            <path d={quarterLines(projection, c)} stroke={style.gridMinor} strokeWidth={0.7} strokeDasharray="2 3" {...ns} />
          </g>
        ))}
    </g>
  );
}

/** SVG <g> transform (projected units) for a zoom transform given in CSS px */
function gTransform(t: ZoomTransform, L: Layout): string {
  return `translate(${t.x / L.s + (1 - t.k) * L.vb.x},${t.y / L.s + (1 - t.k) * L.vb.y}) scale(${t.k})`;
}

// ---------------- main component ----------------

/** A different region is a different map: remount so projection, layout and zoom start fresh. */
export const MapView = forwardRef<MapHandle, MapViewProps>(function MapView(props, ref) {
  const contextRegion = useRegion();
  const region = props.region ?? contextRegion;
  return <RegionMapView key={region} {...props} region={region} ref={ref} />;
});

const RegionMapView = forwardRef<MapHandle, MapViewProps & { region: RegionId }>(function RegionMapView(props, ref) {
  const rm = regionMap(props.region);
  const projection = rm.proj;
  const { grid, style, overlay, tip = {}, candidate, hover, stageResults, solutions, markers, others, showStates = false } = props;
  const zoneLabels = props.zoneLabels ?? DEFAULT_ZONE_LABELS;
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);

  // live transform (CSS px) and the transform the canvas/SVG were last rendered for
  const tRef = useRef<ZoomTransform>(zoomIdentity);
  const tcRef = useRef<ZoomTransform>(zoomIdentity);
  const layoutRef = useRef<Layout | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [k, setK] = useState(1);
  const frame = useRef(0);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastCommit = useRef(0);

  // latest drawing inputs, read by callbacks
  const drawInputs = useRef({ style, showStates });
  drawInputs.current = { style, showStates };

  const drawLabels = useCallback(() => {
    const L = layoutRef.current;
    const ctx = labelsRef.current?.getContext("2d");
    if (!L || !ctx) return;
    const t = tRef.current;
    drawDegreeLabels({
      ctx,
      width: L.w,
      height: L.h,
      dpr: L.dpr,
      unit: t.k * L.s,
      toScreenX: (x) => t.k * L.s * (x - L.vb.x) + t.x,
      toScreenY: (y) => t.k * L.s * (y - L.vb.y) + t.y,
      style: drawInputs.current.style,
      region: rm.id,
    });
  }, [rm]);

  /** crisp redraw for the current transform; resets the CSS transform of the stage */
  const commit = useCallback(() => {
    clearTimeout(commitTimer.current);
    const L = layoutRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!L || !canvas || !ctx) return;
    const t = tRef.current;
    tcRef.current = t;
    lastCommit.current = performance.now();
    const d = L.canvasDpr;
    const t0 = performance.now();
    drawBaseMap({
      ctx,
      widthPx: canvas.width,
      heightPx: canvas.height,
      scale: d * t.k * L.s,
      offsetX: d * (t.x + L.mx - t.k * L.s * L.vb.x),
      offsetY: d * (t.y + L.my - t.k * L.s * L.vb.y),
      dpr: d,
      ...drawInputs.current,
      region: rm.id,
    });
    if (import.meta.env.DEV) recordPerf(performance.now() - t0);
    gRef.current?.setAttribute("transform", gTransform(t, L));
    if (stageRef.current) stageRef.current.style.transform = "";
    drawLabels();
    setK(t.k);
  }, [drawLabels, rm]);

  // map data is loaded per region on first use: draw as soon as it is there
  useEffect(() => {
    let alive = true;
    loadMapLayers(rm.id)
      .then(() => alive && commit())
      .catch((e) => console.error("Kartendaten konnten nicht geladen werden", e));
    return () => {
      alive = false;
    };
  }, [rm, commit]);

  /** is the visible area still inside the pre-rendered canvas (incl. margin)? */
  const covered = (t: ZoomTransform): boolean => {
    const L = layoutRef.current!;
    const tc = tcRef.current;
    const r = tc.k / t.k;
    const map = (sx: number, sy: number) => [r * (sx - t.x) + tc.x, r * (sy - t.y) + tc.y];
    const [ax, ay] = map(0, 0);
    const [bx, by] = map(L.w, L.h);
    return ax >= -L.mx && ay >= -L.my && bx <= L.w + L.mx && by <= L.h + L.my;
  };

  const onZoom = useCallback(
    (t: ZoomTransform) => {
      tRef.current = t;
      const tc = tcRef.current;
      const r = t.k / tc.k;
      if (stageRef.current) stageRef.current.style.transform = `translate(${t.x - r * tc.x}px,${t.y - r * tc.y}px) scale(${r})`;
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(drawLabels);
      clearTimeout(commitTimer.current);
      // the pre-rendered area runs out (far pan / zoom out / strong zoom in): redraw now, at most every 200 ms
      const blurry = r > 2.5;
      if ((!covered(t) || blurry) && performance.now() - lastCommit.current > 200) commit();
      else commitTimer.current = setTimeout(commit, COMMIT_DELAY);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commit, drawLabels],
  );

  // redraw when the look changes
  useEffect(() => {
    commit();
  }, [style, showStates, commit]);

  // redraw labels once the web font is available
  useEffect(() => {
    document.fonts?.ready.then(() => drawLabels());
  }, [drawLabels]);

  // container size -> layout, canvas sizes, zoom extents
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      if (w < 10 || h < 10) return;
      const L = computeLayout(w, h, projection);
      layoutRef.current = L;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = Math.round((w + 2 * L.mx) * L.canvasDpr);
        canvas.height = Math.round((h + 2 * L.my) * L.canvasDpr);
        canvas.style.left = `${-L.mx}px`;
        canvas.style.top = `${-L.my}px`;
        canvas.style.width = `${w + 2 * L.mx}px`;
        canvas.style.height = `${h + 2 * L.my}px`;
      }
      const labels = labelsRef.current;
      if (labels) {
        labels.width = Math.round(w * L.dpr);
        labels.height = Math.round(h * L.dpr);
      }
      const z = zoomRef.current;
      if (z) {
        const PAN = panArea(rm);
        z.translateExtent([
          [L.s * (PAN.x0 - L.vb.x), L.s * (PAN.y0 - L.vb.y)],
          [L.s * (PAN.x1 - L.vb.x), L.s * (PAN.y1 - L.vb.y)],
        ]);
        z.scaleExtent([minScale(L, rm), rm.maxZoom]);
        // keep the view inside the pannable area (e.g. a very wide window on the Europe map)
        const t = tRef.current;
        const fixed = fitTransform(z, L, rm, t);
        if (fixed.k !== t.k || fixed.x !== t.x || fixed.y !== t.y) select(el).call(z.transform, fixed);
      }
      setLayout(L);
      commit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [commit, projection, rm]);

  // zoom behaviour on the (never transformed) wrapper element
  useEffect(() => {
    const el = wrapRef.current!;
    const z = d3zoom<HTMLDivElement, unknown>()
      .scaleExtent([0.2, rm.maxZoom])
      .clickDistance(5)
      .on("zoom", (ev) => onZoom(ev.transform))
      .on("end", () => {
        clearTimeout(commitTimer.current);
        commitTimer.current = setTimeout(commit, 60);
      });
    zoomRef.current = z;
    const sel = select(el);
    sel.call(z).on("dblclick.zoom", null);
    return () => {
      sel.on(".zoom", null);
      cancelAnimationFrame(frame.current);
      clearTimeout(commitTimer.current);
    };
  }, [onZoom, commit, rm]);

  useImperativeHandle(
    ref,
    (): MapHandle => ({
      zoomBy(f) {
        const el = wrapRef.current;
        if (el && zoomRef.current) select(el).transition().duration(200).call(zoomRef.current.scaleBy, f);
      },
      panBy(dx, dy) {
        const el = wrapRef.current;
        if (el && zoomRef.current) select(el).transition().duration(150).call(zoomRef.current.translateBy, dx / tRef.current.k, dy / tRef.current.k);
      },
      reset() {
        const el = wrapRef.current;
        const L = layoutRef.current;
        if (el && zoomRef.current && L) select(el).transition().duration(300).call(zoomRef.current.transform, fitTransform(zoomRef.current, L, rm, zoomIdentity));
      },
      focus(r) {
        const el = wrapRef.current;
        const L = layoutRef.current;
        if (!el || !zoomRef.current || !L) return;
        const b = projection.rect(r);
        const kk = Math.min(rm.maxFocusZoom, Math.max(1, 0.85 * Math.min(L.vb.w / b.width, L.vb.h / b.height)));
        const cx = L.s * (b.x + b.width / 2 - L.vb.x);
        const cy = L.s * (b.y + b.height / 2 - L.vb.y);
        const tr = zoomIdentity.translate(L.w / 2, L.h / 2).scale(kk).translate(-cx, -cy);
        select(el).transition().duration(450).call(zoomRef.current.transform, fitTransform(zoomRef.current, L, rm, tr));
      },
    }),
    [projection, rm],
  );

  const toGeo = useCallback((clientX: number, clientY: number): [number, number] | null => {
    // use the live transform (not the SVG's, which may lag behind during a gesture)
    const el = wrapRef.current;
    const L = layoutRef.current;
    if (!el || !L) return null;
    const rect = el.getBoundingClientRect();
    const t = tRef.current;
    const x = (clientX - rect.left - t.x) / (t.k * L.s) + L.vb.x;
    const y = (clientY - rect.top - t.y) / (t.k * L.s) + L.vb.y;
    const [lon, lat] = projection.invert(x, y);
    return [lat, lon];
  }, [projection]);

  const placedAreas = useMemo(() => stageAreas(grid, tip), [grid, tip]);
  const candArea = useMemo(() => (candidate ? lastStageArea(grid, candidate) : null), [grid, candidate]);
  const hoverArea = useMemo(() => (hover ? lastStageArea(grid, hover) : null), [grid, hover]);
  const nStones = placedAreas.length;
  const evaluating = !!stageResults;

  // subdivision of the current area for the next stage
  const nextOptions = useMemo(() => {
    if (overlay !== "game" || evaluating || !tip.side) return null;
    if (!tip.zone) return { kind: "zones" as const };
    if (tip.square === undefined) return { kind: "squares" as const, cells: squareOptions(grid, tip.side, tip.zone) };
    if (!tip.quarter) {
      const cell = getCell(grid, tip.zone, tip.square)!;
      return { kind: "quarters" as const, cell, quarters: quarterOptions(grid, tip.side, cell) };
    }
    return null;
  }, [overlay, evaluating, grid, tip]);

  // overlay sizes (labels, markers) are given in map units / zoom; maps covering a larger area
  // have more units per pixel, so scale them to look the same as on the Germany map
  const ko = (k * regionMap("germany").proj.height) / projection.height;
  const labelFont = style.labelFont;
  const ink = style.gridMajor;
  const vb = layout?.vb ?? { x: 0, y: 0, w: projection.width, h: projection.height };

  return (
    <ProjContext.Provider value={projection}>
    <div
      className="mapview"
      ref={wrapRef}
      style={{ background: style.sea }}
      onClick={(e) => {
        const g = toGeo(e.clientX, e.clientY);
        if (g && props.onPointClick) props.onPointClick(g[0], g[1]);
      }}
      onMouseMove={(e) => {
        if (!props.onPointHover) return;
        const g = toGeo(e.clientX, e.clientY);
        if (g) props.onPointHover(g[0], g[1]);
      }}
      onMouseLeave={() => props.onPointLeave?.()}
    >
      <div className="map-stage" ref={stageRef}>
        <canvas ref={canvasRef} className="map-canvas" aria-hidden="true" />
        <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={props.ariaLabel ?? "Karte"}>
          <g ref={gRef} transform={layout ? gTransform(tcRef.current, layout) : undefined}>
            {overlay !== "none" && <GridLines grid={grid} style={style} debug={overlay === "debug"} />}

            {/* debug labels */}
            {overlay === "debug" && (
              <g>
                {grid.cells.map((c) => (
                  <g key={c.label}>
                    <Label r={c} text={c.label} k={ko} size={20} color={ink} font={labelFont} weight={700} />
                    {QUARTERS.map((q) => {
                      const qr = quarterRect(c, q);
                      const [x, y] = projection.project(qr.lonMin, qr.latMax);
                      return (
                        <text key={q} x={x + 4 / ko} y={y + 12 / ko} fontSize={11 / ko} fill={ink} fontFamily={labelFont} style={{ pointerEvents: "none" }}>
                          {q}
                        </text>
                      );
                    })}
                  </g>
                ))}
              </g>
            )}

            {/* other players' tips: their most precise area in their colour, name in the corner */}
            {(others ?? []).map((o, i) => {
              const area = lastStageArea(grid, o.tip);
              if (!area) return null;
              const [x, y] = projection.project(area.lonMin, area.latMax);
              // players with the same area: stack the names
              const stack = (others ?? []).slice(0, i).filter((p) => {
                const a = lastStageArea(grid, p.tip);
                return a && a.lonMin === area.lonMin && a.latMax === area.latMax;
              }).length;
              return (
                <g key={`o-${o.id}`} style={{ pointerEvents: "none" }}>
                  <RectShape
                    area={area}
                    fill={o.color}
                    fillOpacity={o.live ? 0.1 : 0.16}
                    stroke={o.color}
                    strokeWidth={o.live ? 2 : 2.5}
                    strokeDasharray={o.live ? "6 4" : undefined}
                  />
                  <text
                    x={x + 6 / ko}
                    y={y + (20 + stack * 20) / ko}
                    fontSize={19 / ko}
                    fill={o.color}
                    fontFamily={labelFont}
                    fontWeight={700}
                    paintOrder="stroke"
                    stroke="rgba(255,255,255,.75)"
                    strokeWidth={3 / ko}
                  >
                    {o.name.toUpperCase()}
                    {o.live ? " …" : ""}
                  </text>
                </g>
              );
            })}

            {/* selected stages */}
            {placedAreas.map((r, i) => {
              const last = i === placedAreas.length - 1;
              const res = stageResults?.[i];
              const stroke = res === undefined ? style.candidate : res ? style.correct : style.wrong;
              return (
                <RectShape
                  key={i}
                  area={r}
                  fill={last && !evaluating ? style.select : res === undefined ? "none" : res ? "rgba(61,107,42,.12)" : "rgba(156,42,28,.12)"}
                  stroke={stroke}
                  strokeWidth={evaluating ? 2 + (nStones - i) * 0.6 : last ? 2 : 1}
                  strokeDasharray={!evaluating && !last ? "4 3" : undefined}
                  style={{ pointerEvents: "none" }}
                />
              );
            })}

            {/* options for the next stage */}
            {nextOptions?.kind === "squares" &&
              nextOptions.cells.map((c) => (
                <g key={c.label} style={{ pointerEvents: "none" }}>
                  <RectShape area={c} fill="none" stroke={style.gridMinor} strokeWidth={1} />
                  <Label r={c} text={String(c.number)} k={ko} size={22} color={ink} font={labelFont} weight={700} />
                </g>
              ))}
            {nextOptions?.kind === "quarters" &&
              nextOptions.quarters.map((q: Quarter) => {
                const qr = quarterRect(nextOptions.cell, q);
                return (
                  <g key={q} style={{ pointerEvents: "none" }}>
                    <RectShape area={qr} fill="none" stroke={style.gridMinor} strokeWidth={1} />
                    <Label r={qr} text={q} k={ko} size={22} color={ink} font={labelFont} weight={700} />
                  </g>
                );
              })}
            {nextOptions?.kind === "zones" &&
              (["N", "M", "S"] as const).map((z) => {
                const cells = cellsInZone(grid, z);
                if (!cells.length) return null;
                const r: Rect = {
                  lonMin: Math.min(...cells.map((c) => c.lonMin)),
                  lonMax: Math.max(...cells.map((c) => c.lonMax)),
                  latMin: Math.min(...cells.map((c) => c.latMin)),
                  latMax: Math.max(...cells.map((c) => c.latMax)),
                };
                const sideR = placedAreas[0];
                const rr = { ...r, lonMin: Math.max(r.lonMin, sideR.lonMin), lonMax: Math.min(r.lonMax, sideR.lonMax) };
                return <Label key={z} r={rr} text={zoneLabels[z]} k={ko} size={20} color={ink} font={labelFont} weight={700} />;
              })}

            {/* hover + candidate (static styles – an animated element would force constant repaints) */}
            {hoverArea && !evaluating && (
              <RectShape area={hoverArea} fill={style.select} stroke={style.candidate} strokeWidth={1} strokeDasharray="2 3" style={{ pointerEvents: "none" }} opacity={0.6} />
            )}
            {candArea && !evaluating && <RectShape area={candArea} fill={style.select} stroke={style.candidate} strokeWidth={3} style={{ pointerEvents: "none" }} />}

            {/* markers */}
            {(solutions ?? []).map((s, i) => {
              const [x, y] = projection.project(s.lon, s.lat);
              return (
                <g key={`sol${i}`} style={{ pointerEvents: "none" }}>
                  <circle cx={x} cy={y} r={11 / ko} fill={style.markerHalo} opacity={0.85} />
                  <circle cx={x} cy={y} r={7 / ko} fill={style.marker} />
                  <circle cx={x} cy={y} r={2.5 / ko} fill={style.markerHalo} />
                  {solutions!.length > 1 && (
                    <text x={x + 12 / ko} y={y - 10 / ko} fontSize={16 / ko} fill={style.marker} fontFamily={labelFont} fontWeight={700}>
                      {i + 1}
                    </text>
                  )}
                </g>
              );
            })}
            {(markers ?? []).map((m, i) => {
              const [x, y] = projection.project(m.lon, m.lat);
              const r = m.kind === "click" ? 5 : 3;
              return (
                <g key={`m${i}`} style={{ pointerEvents: "none" }}>
                  <circle cx={x} cy={y} r={r / ko} fill={m.kind === "click" ? style.marker : style.candidate} stroke={style.markerHalo} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                  {m.label && (
                    <text x={x + 5 / ko} y={y - 4 / ko} fontSize={10 / ko} fill={style.graticuleLabel} fontFamily={labelFont}>
                      {m.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <canvas ref={labelsRef} className="map-labels" aria-hidden="true" />
    </div>
    </ProjContext.Provider>
  );
});

/** development only: last commit (full redraw) times in window.__mapPerf (for profiling) */
function recordPerf(ms: number) {
  const w = window as unknown as { __mapPerf?: number[] };
  (w.__mapPerf ??= []).push(ms);
  if (w.__mapPerf.length > 500) w.__mapPerf.shift();
}

/**
 * `t` clamped to the zoom limits and the pannable area. d3-zoom only does this for user
 * gestures, not for programmatic transforms (reset, fly to an area).
 */
function fitTransform(z: ZoomBehavior<HTMLDivElement, unknown>, L: Layout, rm: RegionMap, t: ZoomTransform): ZoomTransform {
  const k = Math.min(rm.maxZoom, Math.max(minScale(L, rm), t.k));
  const scaled = k === t.k ? t : zoomIdentity.translate(L.w / 2, L.h / 2).scale(k).translate((t.x - L.w / 2) / t.k, (t.y - L.h / 2) / t.k);
  return z.constrain()(scaled, [[0, 0], [L.w, L.h]], z.translateExtent());
}

/** smallest zoom at which the viewport still fits inside the pannable area */
function minScale(L: Layout, rm: RegionMap): number {
  const PAN = panArea(rm);
  return Math.max(L.vb.w / (PAN.x1 - PAN.x0), L.vb.h / (PAN.y1 - PAN.y0)) * 1.001;
}
