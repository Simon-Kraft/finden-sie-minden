# Datenquellen und Lizenzen

Alle Inhalte sind selbst erstellt oder frei lizenziert. Es werden **keine** Texte, Lösungslisten,
Spielplan-Scans, Grafiken oder Logos des Original-Brettspiels verwendet. Der Look des Themes `farflung`
ist vom Stil von farflung.game inspiriert, aber ohne deren Code, Assets, Namen oder Logos umgesetzt.

## Karte: Natural Earth (gemeinfrei)

- Quelle: <https://www.naturalearthdata.com/>, Dateien aus dem Repository
  <https://github.com/nvkelso/natural-earth-vector> (GeoJSON, Maßstab 1:10 Mio.)
- Lizenz: **Public Domain** („Natural Earth is in the public domain“). Eine Namensnennung ist nicht
  vorgeschrieben, wird hier aber gerne gegeben: *Made with Natural Earth.*
- Verwendete Ebenen:
  - `ne_10m_admin_0_countries` → Staaten (`countries`) und deren Umriss (`land`, mit mapshaper aufgelöst)
  - `ne_10m_admin_1_states_provinces` → deutsche Bundesländer (`states`, optional einblendbar)
  - `ne_10m_rivers_lake_centerlines` + `ne_10m_rivers_europe` → Flüsse (`rivers`)
  - `ne_10m_lakes` + `ne_10m_lakes_europe` → Seen (`lakes`)
- Verarbeitung: `npm run build:map` (Skript `scripts/build-map.mjs`, alle Karten oder einzeln mit
  `npm run build:map -- europe`): Download nach `.cache/` (nicht im Repo), Zuschnitt, Vereinfachung mit
  [mapshaper](https://github.com/mbloch/mapshaper) (MPL-2.0, nur als Build-Werkzeug), Ausgabe als
  TopoJSON. Der Zuschnitt ist jeweils deutlich größer als der verschiebbare Bereich, damit nie eine
  Schnittkante sichtbar ist:
  - **Deutschland** `src/data/map/germany.topo.json` (ca. 330 KB): 14°W–36°E / 34–67°N,
    verschiebbar 12°W–34°E / 36–65°N, Vereinfachung 8 % (gewichtet), mit Bundesländern.
  - **Europa** `src/data/map/europe.topo.json` (ca. 830 KB): 50°W–80°E / 22–80°N, verschiebbar
    46°W–76°E / 25–78,5°N, Vereinfachung mit fester Toleranz (900 m), Inseln unter 8 km² und Seen
    unter 40 km² entfallen, nur größere Flüsse. Hervorgehoben (Farbe „Land“) werden die Staaten mit
    `CONTINENT = Europe` sowie Zypern.
  - Beide Dateien werden erst geladen, wenn die jeweilige Karte gebraucht wird (eigene Chunks).
  Ortsnamen aus den Attributen werden verworfen und nie dargestellt.

## Orte: eigene Auswahl, Koordinaten von Wikidata (CC0)

- `src/data/places.json` (Deutschland, 330 Einträge) und `src/data/places-europe.json` (Europa,
  340 Einträge) enthalten eine **eigene** Auswahl von Städten, Orten, Naturräumen, Gewässern
  und Sehenswürdigkeiten. Namen und Hinweise sind allgemein bekannte geografische Fakten oder eigene
  Formulierungen.
- Koordinaten: **Wikidata**, Eigenschaft P625 (Koordinaten), Lizenz **CC0 1.0** (gemeinfrei).
  Jeder Eintrag mit Wikidata-Abgleich trägt die Objekt-ID im Feld `wikidata` (z. B. `Q3846` für
  Minden), damit die Herkunft nachvollziehbar ist.
- Abgleich: `node scripts/wikidata-sync.mjs` (nur Bericht) bzw. `--write` (Koordinaten übernehmen),
  für Europa mit `--region europe`.
  Das Skript fragt den öffentlichen SPARQL-Endpunkt (query.wikidata.org) in wenigen gebündelten
  Abfragen mit einem generischen User-Agent ab. Antworten werden in `.cache/wikidata/` zwischengespeichert.
  Zuordnung: Unter den Objekten mit passendem deutschem Namen gewinnt das nächstgelegene im Umkreis
  von 30 km. Ein exakter Name hat dabei Vorrang vor einem Alias, sonst würden z. B. Bahnhöfe gewinnen.
- **Von Hand gepflegt** werden Einträge mit mehreren Lösungen (`solutions` mit mehr als einem Punkt,
  jeweils mit `note`): grenznahe Städte (z. B. Hamburg am 10. Längengrad, Mainz am 50. Breitengrad)
  und große bzw. langgestreckte Gebiete (Lüneburger Heide, Teutoburger Wald, Schlei). Die
  Referenzpunkte dort sind eigene Festlegungen. Das Sync-Skript lässt Einträge mit `note` unverändert.
- Ohne Wikidata-Treffer und daher von Hand eingetragen: Aalen, Deutsches Eck.
- **Europa:** Alle Einträge tragen eine Wikidata-ID. Von Hand gepflegt (zwei Lösungen mit `note`) sind
  Städte, die eine Rasterlinie schneiden (Hamburg 10°E, Krakau 20°E, Wien 48,25°N, Helsinki 25°E,
  Göteborg 57,75°N, Kiew 50,5°N), der Ätna (Gipfel knapp westlich 15°E) und große Inseln, die eine
  Linie schneiden (Sizilien, Sardinien, Korsika, Kreta), außerdem Comer See und Lago Maggiore (beide
  auf der Zonengrenze 46°N). Die IDs von Sardinien, Korsika, Kreta, Zypern,
  Olymp, Santiago de Compostela, Trasimenischer See, Sognefjord, Atomium, Stift Melk, Hannover,
  Karlsbad und Müritz wurden von Hand zugeordnet. Für das Atomium und den Sognefjord (Punkt im inneren Fjord statt an der Mündung) sind
  die Koordinaten eigene Festlegungen.
- Englische Namen (`name_en`) gibt es in Europa für alle Orte mit gebräuchlichem englischem Namen
  (z. B. München → Munich), in Deutschland nur für beschreibende Kartennamen.
- Wikidata liefert für Städte in der Regel einen Punkt im Zentrum, für Seen und Inseln einen Punkt in
  der Mitte, für Berge den Gipfel. Das passt zur Regel „überwiegender Teil des Stadtkerns bzw.
  definierter Referenzpunkt“.

## Schriften (SIL Open Font License 1.1)

- **VT323** von Peter Hull: Pixel-Monospace für Labels, Zahlen und Buttons
- **Newsreader** von Production Type: Serifenschrift für Aufgabentexte
- Lokal eingebunden über die npm-Pakete `@fontsource/vt323` und `@fontsource/newsreader`, also kein
  Netzwerkzugriff zur Laufzeit.

## Software

- React (MIT), d3-geo / d3-zoom / d3-selection / d3-transition (ISC), topojson-client (ISC),
  Vite (MIT), Vitest (MIT), TypeScript (Apache-2.0)

## Qualitätscheck

`npm run check:data` (Deutschland) bzw. `npm run check:data -- europe` prüft die Ortsdatenbank:

- mindestens 120 Einträge, eindeutige IDs und Namen, Mindestanzahl je Kategorie
- jede Koordinate liegt im Raster (keine `clamped`-Zuordnung)
- Polygon-Test „innerhalb der deutschen Landesfläche“ bzw. (Europa) „auf Land“ mit den
  Natural-Earth-Daten (nur Warnung, weil Referenzpunkte in Seen, Buchten oder Meerengen liegen dürfen
  und Küstenorte durch die vereinfachte Küstenlinie knapp im Meer landen können)
- Kategorie → Kartenfarbe ist in jedem Regelsatz eindeutig
- Hinweise auf grenznahe Orte (< 1,5 km vom Meridian oder einer Zonengrenze) ohne zweite Lösung
- Hinweise auf fast identische Koordinaten verschiedener Karten

Die Fehler-Prüfungen laufen zusätzlich als Test (`src/data/places.test.ts`).
