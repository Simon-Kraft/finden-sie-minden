# Finden Sie Minden? – Regeln, Annahmen und offene Punkte

Dieses Dokument beschreibt die Regeln, wie sie die Engine (`src/engine/`) umsetzt.
Kennzeichnung:

- **[Original]** – Regel aus der Vorlage (Spielmechanik des Brettspiels, in eigenen Worten).
- **[Annahme]** – nicht öffentlich dokumentiert oder unklar; als Konfiguration umgesetzt, Standardwert genannt.
- **[Eigene Regel]** – Erweiterung, die das Original nicht kennt (z. B. Solo-Modi).
- **[Abweichung]** – bewusst anders als in der Projektbeschreibung, mit Begründung.

Alle Konfigurationsdateien liegen in `src/config/`.

---

## 1. Spielidee [Original]

Gesucht wird ein Ort, ein Naturraum, ein Gewässer oder eine Sehenswürdigkeit auf einer Karte ohne
Ortsnamen: Deutschland (das Original) oder Europa [Eigene Erweiterung, siehe 2a]. Alle tippen gleichzeitig und geheim in bis zu vier Genauigkeitsstufen. Wer mehr
Stufen ansagt und alle richtig hat, kommt weiter. Ein einziger Fehler bringt gar nichts.

## 2. Raster (`src/config/grid.json`)

### Stufen [Original]

| Stufe | Inhalt | Pflicht? |
|---|---|---|
| 1 | Ost/West des 10. Längengrads (`meridian`, Standard 10°E) | ja |
| 2 | Zone: Nord ≥ 52°N (`latNorth`), Mitte 50–52°N, Süd < 50°N (`latSouth`) | nein |
| 3 | Planquadrat-Nummer innerhalb der Zone: Mitte 10, Nord/Süd je 15 | nein |
| 4 | Viertel des Planquadrats: A oben links, B oben rechts, C unten links, D unten rechts | nein |

Stufe n+1 darf nur gesetzt werden, wenn Stufe n gesetzt ist. Anzahl Steine = Anzahl Stufen = mögliche Felder.

### Grenzregel [Annahme, fest]

**Jede Grenze gehört zur nördlichen bzw. östlichen Seite.** Konkret:

- Genau 10°E ist **Ost**.
- Genau 52°N ist **Nord**, genau 50°N ist **Mitte**.
- Planquadrate sind halboffen: `lonMin ≤ lon < lonMax`, `latMin ≤ lat < latMax`. Ein Punkt auf einer
  Quadratgrenze gehört zum östlichen bzw. nördlichen Quadrat.
- Viertel: Ein Punkt auf der senkrechten Mittellinie gehört zu B/D, auf der waagrechten zu A/B, der
  Mittelpunkt zu B.
- Ein Punkt außerhalb aller Quadrate seiner Zone wird dem nächstgelegenen Quadrat auf derselben Seite
  zugeordnet (`clamped: true`). Das Qualitätsskript meldet solche Orte als Fehler.

Die Zuordnung `Koordinate → (Seite, Zone, Quadrat, Viertel)` ist die reine Funktion `locate()` in
`src/engine/grid.ts`. Die Lösung einer Karte wird **immer** daraus berechnet, nie von Hand gespeichert.

### Geometrie der Planquadrate [Offen → Annahme, konfigurierbar]

Die echte Lage und Größe der Quadrate ist nicht dokumentiert (im Original unterschiedlich groß).
Standard in `grid.json`:

- Jede Zone erstreckt sich von 5,8°E bis 15,1°E. Nord: 52,0–55,1°N (3 Reihen), Mitte: 50–52°N (2 Reihen),
  Süd: 47,2–50,0°N (3 Reihen).
- Spalten: 2 westlich und 3 östlich des 10. Längengrads (`columns.mode = "split-at-meridian"`).
  Ergebnis: 5 × 3 = 15 (Nord, Süd) bzw. 5 × 2 = 10 (Mitte) Quadrate. Seitenverhältnis in km zwischen
  etwa 1 : 1 und 1,5 : 1.
- Nummerierung zeilenweise von oben links: Nord N1–N15, Mitte M1–M10, Süd S1–S15.

**[Abweichung]** Die Projektbeschreibung nennt als Standard „gleich breite Spalten über die gesamte
Kartenausdehnung“. Dann würden Quadrate den 10. Längengrad schneiden, und Stufe 3 wäre keine
Verfeinerung von Stufe 1 mehr. Deshalb liegt standardmäßig eine Spaltengrenze genau auf dem Meridian.
Die strikt gleich breite Variante lässt sich einstellen:
`"columns": { "mode": "uniform", "count": 5 }`. Die Engine kommt mit Quadraten klar, die den Meridian
schneiden: Im Tipp-Dialog werden dann nur Quadrate und Viertel angeboten, die die gewählte Seite
berühren.

**Eigenes Raster vom Spielplan eintragen:** In `grid.json` unter `cells` Einträge
`{ "zone": "M", "number": 7, "lonMin": …, "lonMax": …, "latMin": …, "latMax": … }` angeben. Sobald es für
eine Zone mindestens einen Eintrag gibt, ersetzt die Liste den Generator für diese Zone komplett.
Kontrolle: Taste **G** im Spiel blendet das Raster-Overlay ein.

## 2a. Karte Europa [Eigene Erweiterung]

Vor dem Hauptmenü wählt man die Karte (Deutschland oder Europa, Pfeiltasten oder Maus); im Hauptmenü
lässt sie sich jederzeit wechseln. Regeln, Regelsätze, Varianten, Leiste und Modi sind auf beiden
Karten identisch. Pro Karte getrennt gespeichert werden das laufende Spiel, die Solo-Bestenliste, die
Tagesauswahl und ein eigenes Raster aus dem Raster-Editor.

Raster `src/config/grid-europe.json`, gleicher Aufbau wie in Deutschland (15/10/15 Planquadrate,
je Zone 2 Spalten westlich und 3 östlich des Meridians):

| | Deutschland | Europa |
|---|---|---|
| Meridian (Stufe 1) | 10°E | 10°E |
| Zonen (Stufe 2) | Nord ≥ 52°N, Mitte 50–52°N, Süd < 50°N | Nord ≥ 55°N, Mitte 46–55°N, Süd < 46°N |
| Rasterfläche | 5,8–15,1°E / 47,2–55,1°N | 11°W–40°E / 34,5–71,5°N |
| Planquadrat (ca.) | 2,1° bzw. 1,7° × 1° | 10,5° bzw. 10° × 3,8–5,5° |

Damit liegen Lissabon und Dublin im Westen, Moskau und Kiew im Osten, Skandinavien, Schottland und das
Baltikum im Norden, Mittel- und Osteuropa in der Mitte, Iberien, Italien, Balkan und Griechenland im
Süden. Island, die Kanaren und der Kaukasus liegen außerhalb des Rasters und kommen nicht vor.
Die Projektion ist wie in Deutschland abstandstreu-zylindrisch (Breitenkreise und Meridiane gerade,
Planquadrate rechteckig), mit Bezugsbreite 53°N statt 51°N.

Online legt der Host die Karte in der Lobby fest (Standard: die Karte, die er beim Erstellen gewählt
hatte). Räume aus älteren Server-Ständen gelten als Deutschland.

## 3. Spielablauf

Zustandsautomat der Engine:
`setup → (deal) → choose → trade → tip → [challenge] → score → deal … | finalScoring → end`.

### Zugreihenfolge „von hinten nach vorne“ [Original]

Die Figur mit der niedrigsten Position zuerst. **Gleichstand** [Original]: Wer in der
Startreihenfolge weiter hinten steht, ist zuerst dran. Startreihenfolge: Index 0 = vorne, z. B. der
älteste Spieler. Durch das Überspringen besetzter Felder gibt es Gleichstände praktisch nur am Start
(oder in Varianten ohne Überspringen).

### 3.1 Auslegen [Original]

Pro Spieler wird eine Karte vom verdeckten Stapel aufgedeckt. Sichtbar sind nur Name und Hinweis.

### 3.2 Wählen [Original]

Von hinten nach vorne wählt jeder eine Karte. Der Führende bekommt die letzte Karte automatisch.

### 3.3 Tauschen [Original]

Von hinten nach vorne darf jeder einen Tausch einsetzen: die gewählte Karte auf den Ablagestapel legen
und die oberste Karte vom Stapel nehmen. Klassik: 1 Tausch-Chip, Neuauflage: 2 Tauschkärtchen pro
Spieler (`rulesets.json → tradesPerPlayer`). Pro Runde tauscht jeder höchstens einmal.
Spieler ohne Tauschmöglichkeit werden übersprungen.

### 3.4 Tippen [Original]

Gleichzeitig und geheim. In der Hot-Seat-Version tippt jeder hinter einem Sichtschutz-Bildschirm
nacheinander. Erst die Auswertung zeigt die Tipps.

### 3.5 Auswerten [Original]

Reihenfolge von hinten nach vorne (Positionen zu Beginn der Auswertung). Pro Spieler:

1. Der Ort wird gezeigt, jede Stufe wird als richtig/falsch markiert.
2. **Alle Steine richtig** → die Figur rückt **1 Feld pro Stein** vor. Von gegnerischen Figuren besetzte
   Felder werden übersprungen und zählen nicht mit (`track.json → skipOccupied`).
3. **Mindestens ein Stein falsch** → die Figur bleibt stehen.
4. **Karte behalten**, wenn alle Steine richtig sind **und** mindestens `keepMinStones` Steine gesetzt
   wurden. Sonst kommt die Karte auf den Ablagestapel.

**Mehrere Lösungen** [Original]: Eine Karte kann mehrere Referenzpunkte haben (grenznahe Orte, große
Gebiete). Ein Tipp ist richtig, wenn **alle** seine Stufen zu **einer** Lösung passen. Stufen
verschiedener Lösungen werden nicht kombiniert. Die Zone wird unabhängig von der Seite geprüft. Das
Quadrat ist nur richtig, wenn auch die Zone stimmt (Nummern gelten pro Zone), das Viertel nur, wenn
das Quadrat stimmt.

**Position eines Ortes** [Original]: der überwiegende Teil des Stadtkerns, bei großen Gebieten ein
festgelegter Referenzpunkt (in `places.json` mit `note`).

### 3.6 Spielende [Original]

Betritt eine Figur die Endzone (`endZoneStart`), wird die laufende Runde komplett ausgewertet. Danach
folgt die Schlusswertung. Gewonnen hat, wer danach am weitesten vorne steht. Bei Gleichstand gibt es
mehrere Sieger.

## 4. Regelsätze (`src/config/rulesets.json`)

| | `classic-2007` (Standard) | `edition-2018` |
|---|---|---|
| Spieler | 2–5 | 2–6 |
| Farben | Gelb Städte, Orange Orte, Grün Naturräume (+ Gewässer), Blau Profi (optional) | Gelb Großstädte, Rot Städte, Blau Gewässer/Naturräume, Lila Sehenswürdigkeiten (optional) |
| Tauschen | 1 Chip | 2 Kärtchen |
| Behalten ab | Gelb 4, Orange 3, Grün 2, Blau 3 | Gelb 4, Rot 3, Blau 2, Lila 2 |
| Schlusswertung | je Farbe: Mehrheit +5 Felder, Gleichstand +2 für jeden Beteiligten | je Farbe: 1. Platz 3, 2. Platz 2; mehrere Erste je 2 (kein Zweiter); alleiniger Erster + mehrere Zweite: je 1; dazu 3 je komplettem Set |

Kategorie → Farbe: `city_large` → Gelb; `place` → Orange/Rot; `nature` und `water` → Grün/Blau;
`sight_expert` → Blau (Profi) / Lila. Die optionale Farbe ist nur mit dem Schalter **Profikarten** aktiv.

### Schlusswertung im Detail

- Die Farben werden in der Reihenfolge der Konfiguration gewertet (Klassik: Gelb, Orange, Grün, Blau).
  Innerhalb einer Farbe zieht der hinterste Begünstigte zuerst [Original].
- Wer 0 Karten einer Farbe hat, bekommt dafür nichts. Hat niemand die Farbe, entfällt die Wertung.
- **[Annahme]** Auch in der Schlusswertung werden besetzte Felder übersprungen.
- **[Annahme]** Neuauflage: Punkte = Felder auf derselben Leiste. Sets bestehen aus allen aktiven Farben
  (ohne Lila: Gelb+Rot+Blau, mit Lila: alle vier). Die Sets werden nach den Farben gewertet.

## 5. Varianten (Schalter, aus der Klassik-Auflage)

In beiden Regelsätzen wählbar, standardmäßig aus.

- **Mehrfach-Tausch** (`multiTrade`): Wer keinen Tausch mehr hat, darf trotzdem tauschen. Dafür gibt er
  für diese Runde einen Tippstein ab (höchstens 3 Steine).
- **Anzweifeln** (`challenge`): Jeder hat einen Zweifel-Chip (`game.json → challengeChipsPerPlayer`).
  - **[Annahme] Zeitpunkt:** Nachdem alle getippt haben, werden alle Tipps aufgedeckt, aber noch keine
    Lösungen. Dann darf jeder mit Chip (von hinten nach vorne) einen Gegner anzweifeln oder passen.
  - **[Annahme]** Jeder Tipp kann nur von einem Spieler angezweifelt werden.
  - Tipp falsch → Anzweifler rückt 1 Feld vor (mit Überspringen) und bekommt den Chip zurück.
    Tipp richtig → der Angezweifelte behält den Chip (er kann also mehrere haben).
  - Spielende: Jeder übrige Chip ist 1 Feld wert, vor der Farbwertung.
  - Nicht im Solo-Modus.
- **Profikarten** (`expertCards`): nimmt die Kategorie `sight_expert` als zusätzliche Farbe in den Stapel.

## 6. Leiste und Stapel (`track.json`, `game.json`) [Annahme]

| Punkt | Standard | Konfig |
|---|---|---|
| Länge der Leiste | 40 Felder | `track.json → default.length` (TODO: vom Spielplan) |
| Endzone | ab Feld 34 | `endZoneStart` (TODO) |
| Startfelder | Felder 1…N, der Vorderste (Index 0, z. B. Älteste) auf N. Je weniger Spieler, desto weiter hinten startet die Spitze | `startPositions` |
| Über Feld 40 hinaus | Positionen zählen weiter, es gibt kein hartes Ende | – |
| Stapelgröße | Hälfte des Katalogs, mindestens 60 Karten (bzw. der ganze Katalog, falls kleiner); der Rest bleibt als Reserve in der Schachtel | `game.json → deck` |
| Stapel leer | Ablagestapel mischen; ist der auch leer, wird die Reserve gemischt | `deck.onEmpty` |
| Keine Karten mehr für eine volle Runde | Spiel geht direkt in die Schlusswertung | – |

Pro Regelsatz können Werte in `track.json → overrides` überschrieben werden.

## 7. Solo-Modi [Eigene Regel]

### Marathon

- Ein Spieler, gleiche Regeln wie im Mehrspielerspiel, ohne Gegner (also kein Überspringen und kein
  Anzweifeln). Start auf Feld 1, Tausch-Chips wie im Regelsatz, Mehrfach-Tausch möglich.
- Ziel: die Endzone in möglichst **wenigen Runden** erreichen.
- Danach **Kartenpunkte**: jede behaltene Karte zählt so viele Punkte wie ihre Mindest-Steinzahl
  (Klassik: Gelb 4, Orange 3, Grün 2, Blau 3). Das belohnt riskante 4-Stein-Tipps.
- Rangfolge der Bestwerte: weniger Runden, bei Gleichstand mehr Kartenpunkte.
- Abbruch nach `game.json → solo.maxRounds` (60) Runden, gewertet als „Endzone nicht erreicht“.
- Bestwerte und laufendes Spiel werden lokal gespeichert (localStorage).

### Tagesauswahl

- Fünf Orte pro Kalendertag (`solo.dailyCount`), ausgewählt per Zufall mit dem Datum als Seed. Am selben
  Tag bekommen also alle dieselben Orte.
- Pro Ort ein Tipp mit 1–4 Steinen. Richtig → so viele Punkte wie Steine, falsch → 0. Maximal 20 Punkte.
- Das Ergebnis lässt sich als Text mit Emoji-Raster kopieren (🟩 richtig, 🟥/🟨 falsch, ⬜ nicht gesetzt).

## 7a. Online-Mehrspieler [Eigene Regel]

- **Offen tippen** (Standard, Lobby-Option): Getippt wird nacheinander, in derselben Reihenfolge wie
  beim Wählen (von hinten nach vorne). Alle sehen die abgegebenen Tipps sofort auf der Karte und die
  Steine des gerade Tippenden live (gestrichelt). Gegenüber dem Original hat, wer später tippt, mehr
  Informationen fürs Anzweifeln; das ist so gewollt.
- Ohne „Offen tippen“: Alle tippen gleichzeitig auf ihrem eigenen Gerät (kein Sichtschutz nötig). Die
  Tipps der anderen sind bis zur Auswertung unsichtbar; man sieht nur, *wer* schon getippt hat.
- Wählen, Tauschen und Anzweifeln: nur der Spieler, der laut Regel dran ist.
- Auflösen, nächste Runde, Schlusswertung: darf jeder auslösen (doppelte Klicks werden verworfen).
- Der Host (Ersteller des Raums) legt Karte, Regelsatz, Varianten und Startreihenfolge fest und startet.
- Details und Hosting: `docs/ONLINE.md`.

## 8. Bedienung

- Taste **G**: Raster-Debug-Overlay (alle Linien, Zonen, Nummern, Viertel).
- **Maus/Touch:** Ein Klick auf die Karte oder auf eine Option setzt sofort den nächsten Stein (die
  Hervorhebung beim Überfahren zeigt vorher, wohin). **Backspace** oder „Letzten Stein zurück“ macht
  einen Fehlklick rückgängig.
- **Pfeiltasten** verschieben die Auswahl der aktuellen Stufe. **Enter/Leertaste** setzt den nächsten
  Stein, **Backspace** nimmt den letzten Stein zurück.
- **[Abweichung]** Die Projektbeschreibung belegt die Pfeiltasten doppelt (Auswahl verschieben und Karte
  verschieben). Deshalb: Pfeiltasten = Auswahl, **Shift + Pfeiltasten** = Karte verschieben,
  **+/−** = Zoom, Mausrad/Pinch/Ziehen ebenfalls.

## 9. Offene Punkte (TODO)

- Echte Raster-Geometrie vom Spielplan abmessen (`grid.json → cells`).
- Länge der Leiste, Endzone und Startfelder vom Spielplan übernehmen.
- Ob die Neuauflage beim Vorrücken ebenfalls Felder überspringt (aktuell: ja).
- Zeitpunkt des Anzweifelns im Original prüfen.
