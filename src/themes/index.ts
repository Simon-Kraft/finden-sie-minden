import { retro } from "./retro";

export type { Theme, MapStyle } from "./types";

/** the app has a single look; it is still passed around as data (map style, card colours) */
export const THEME = retro;

export function applyTheme(theme = THEME) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  root.dataset.theme = theme.id;
}
