import { classic } from "./classic";
import { farflung } from "./farflung";
import type { Theme } from "./types";

export type { Theme, MapStyle } from "./types";

export const THEMES: Record<string, Theme> = { classic, farflung };
export const DEFAULT_THEME = "farflung";

export function getTheme(id: string | undefined): Theme {
  return THEMES[id ?? ""] ?? THEMES[DEFAULT_THEME];
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(k, v);
  root.dataset.theme = theme.id;
}
