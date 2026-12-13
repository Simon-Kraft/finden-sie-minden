import { describe, expect, it } from "vitest";
import { regions } from "../config";
import { ALL_KEYS, HINTS_EN, makeI18n, translate } from "./i18n";

describe("i18n", () => {
  it("every UI text exists in German and English", () => {
    const mayBeEmpty = new Set(["privacy.after"]); // "Pass the device to X" needs no suffix in English
    for (const key of ALL_KEYS) {
      expect(translate("de", key).length, key).toBeGreaterThan(0);
      if (!mayBeEmpty.has(key)) expect(translate("en", key).length, key).toBeGreaterThan(0);
    }
  });

  const allPlaces = [...regions.germany.places, ...regions.europe.places];
  const places = regions.germany.places;

  it("every hint (Germany and Europe) has an English translation", () => {
    for (const p of allPlaces) if (p.hint) expect(HINTS_EN[p.hint] ?? p.hint_en, `${p.id}: ${p.hint}`).toBeTruthy();
  });

  it("every curated solution note has an English version", () => {
    for (const p of allPlaces) for (const s of p.solutions) if (s.note) expect(s.note_en, p.id).toBeTruthy();
  });

  it("every region has a name in both languages", () => {
    for (const lang of ["de", "en"] as const) {
      expect(makeI18n(lang).regionLabel("germany")).not.toBe("region.germany");
      expect(makeI18n(lang).regionLabel("europe")).not.toBe("region.europe");
    }
  });

  it("place names stay German; only descriptive names get an English version", () => {
    const en = makeI18n("en");
    const muenchen = places.find((p) => p.id === "muenchen")!;
    expect(en.placeName(muenchen)).toBe("München");
    const vw = places.find((p) => p.id === "konzernzentrale-von-volkswagen")!;
    expect(en.placeName(vw)).toBe("Volkswagen headquarters");
    expect(makeI18n("de").placeName(vw)).toBe("Konzernzentrale von Volkswagen");
  });

  it("formats coordinates and locations per language", () => {
    const loc = { side: "W", zone: "N", square: 12, squareLabel: "N12", quarter: "C", clamped: false } as const;
    expect(makeI18n("de").coord(52.2895, 8.9145)).toBe("52,29°N, 8,91°E");
    expect(makeI18n("en").coord(52.2895, 8.9145)).toBe("52.29°N, 8.91°E");
    expect(makeI18n("de").location(loc)).toBe("West · Nord · Planquadrat N12 · Viertel C");
    expect(makeI18n("en").location(loc)).toBe("West · North · square N12 · quarter C");
  });
});
