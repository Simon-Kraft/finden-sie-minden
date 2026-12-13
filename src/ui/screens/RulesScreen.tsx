import { regions, rulesets } from "../../config";
import { useI18n } from "../i18n";
import { useRegion } from "../region";

export function RulesScreen({ onBack }: { onBack: () => void }) {
  const i18n = useI18n();
  const keep = (id: "classic-2007" | "edition-2018") =>
    rulesets[id].colors.map((x) => `${i18n.colorLabel(x.key)} ${x.keepMinStones}`).join(", ");
  const c = i18n.rulesetLabel("classic-2007");
  const e = i18n.rulesetLabel("edition-2018");
  const region = useRegion();
  const { meridian: m, latNorth: n, latSouth: so } = regions[region].grid;
  const fmt = (v: number) => (i18n.lang === "de" ? String(v).replace(".", ",") : String(v));

  if (i18n.lang === "en") {
    return (
      <div className="screen">
        <article className="panel rules">
          <div className="label">SHORT RULES</div>
          <h1>How to play</h1>
          <p className="muted small">Map: {i18n.regionLabel(region)}</p>
          <p>
            You are looking for a place on a map without names. Everyone tips secretly with <strong>1 to 4 stones</strong>, one stage per stone:
          </p>
          <ol>
            <li>
              <strong>East or west</strong> of {m}°E (required)
            </li>
            <li>
              <strong>Zone</strong>: north (from {n}°N), middle ({so}–{n}°N), south (below {so}°N)
            </li>
            <li>
              <strong>Square</strong>: number within the zone
            </li>
            <li>
              <strong>Quarter</strong> A–D (top left, top right, bottom left, bottom right)
            </li>
          </ol>
          <p>
            If <strong>all</strong> stones are correct, your figure moves one field per stone. Fields occupied by opponents are skipped. A single wrong stone scores nothing. Borders always belong to the northern or eastern side.
          </p>
          <p>The player furthest back chooses a card first and may trade first. With enough correct stones you keep the card for the final scoring.</p>
          <h2>Rulesets</h2>
          <ul>
            <li>
              <strong>{c}</strong>: keep with {keep("classic-2007")} stones. Final scoring: majority per colour +5 fields, tie +2.
            </li>
            <li>
              <strong>{e}</strong>: keep with {keep("edition-2018")} stones. Final scoring: 3/2 points per colour (ties 2 and 1) and 3 points per complete colour set.
            </li>
          </ul>
          <p className="muted small">All rules, assumptions and open points (in German): docs/RULES.md in the project.</p>
          <button className="btn big" onClick={onBack}>
            ← BACK
          </button>
        </article>
      </div>
    );
  }

  return (
    <div className="screen">
      <article className="panel rules">
        <div className="label">KURZREGELN</div>
        <h1>So wird gespielt</h1>
        <p className="muted small">Karte: {i18n.regionLabel(region)}</p>
        <p>
          Gesucht ist ein Ort auf einer Karte ohne Namen. Jeder tippt geheim mit <strong>1 bis 4 Steinen</strong>, eine Stufe pro Stein:
        </p>
        <ol>
          <li>
            <strong>Ost oder West</strong> des {fmt(m)}. Längengrads (Pflicht)
          </li>
          <li>
            <strong>Zone</strong>: Nord (ab {fmt(n)}°N), Mitte ({fmt(so)}–{fmt(n)}°N), Süd (unter {fmt(so)}°N)
          </li>
          <li>
            <strong>Planquadrat</strong>: Nummer innerhalb der Zone
          </li>
          <li>
            <strong>Viertel</strong> A–D (oben links, oben rechts, unten links, unten rechts)
          </li>
        </ol>
        <p>
          Sind <strong>alle</strong> Steine richtig, rückt die Figur ein Feld pro Stein vor. Felder mit gegnerischen Figuren werden übersprungen. Ein falscher Stein bringt gar nichts. Grenzen gehören immer zur nördlichen bzw. östlichen Seite.
        </p>
        <p>Wer hinten liegt, wählt zuerst eine Karte und darf zuerst tauschen. Mit genug richtigen Steinen behält man die Karte für die Schlusswertung.</p>
        <h2>Regelsätze</h2>
        <ul>
          <li>
            <strong>{c}</strong>: behalten ab {keep("classic-2007")} Steinen. Schlusswertung: Mehrheit je Farbe +5 Felder, bei Gleichstand +2.
          </li>
          <li>
            <strong>{e}</strong>: behalten ab {keep("edition-2018")} Steinen. Schlusswertung: 3/2 Punkte je Farbe (bei Gleichstand 2 bzw. 1) und 3 Punkte je komplettem Farbset.
          </li>
        </ul>
        <p className="muted small">Alle Regeln, Annahmen und offenen Punkte: docs/RULES.md im Projekt.</p>
        <button className="btn big" onClick={onBack}>
          ← ZURÜCK
        </button>
      </article>
    </div>
  );
}
