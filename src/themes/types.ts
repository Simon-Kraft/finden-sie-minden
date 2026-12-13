// Theme contract. A theme provides CSS custom properties for the UI and style tokens for the map.

export interface MapStyle {
  sea: string;
  /** land of Germany */
  land: string;
  /** land of neighbouring countries */
  landOther: string;
  coast: string;
  coastWidth: number;
  /** light halo in front of the coast; null = none */
  coastGlow: string | null;
  coastGlowWidth: number;
  border: string;
  borderWidth: number;
  /** German state borders (optional layer) */
  stateBorder: string;
  river: string;
  riverWidth: number;
  lake: string;
  graticule: string;
  graticuleDash: string;
  graticuleLabel: string;
  /** grid lines (meridian, zone parallels) shown during the game */
  gridMajor: string;
  gridMinor: string;
  /** fill for selected areas */
  select: string;
  /** outline of the current candidate area */
  candidate: string;
  correct: string;
  wrong: string;
  marker: string;
  markerHalo: string;
  /** optional SVG filter id for a paper look of the land ("paper" | null) */
  landTexture: "paper" | null;
  labelFont: string;
}

export interface Theme {
  id: string;
  label: string;
  /** CSS custom properties set on <html> */
  vars: Record<string, string>;
  map: MapStyle;
  /** card colours by colour key of the rulesets */
  cardColors: Record<string, string>;
}
