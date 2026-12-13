# Data sources and licences

All content is either created for this project or freely licensed. **No** texts, solution lists,
board scans, artwork or logos of the board game are used. The visual style is inspired by
farflung.game but implemented from scratch, without their code, assets, names or logos.

## Map: Natural Earth (public domain)

- Source: <https://www.naturalearthdata.com/>, files from
  <https://github.com/nvkelso/natural-earth-vector> (GeoJSON, scale 1:10m)
- Licence: **public domain** ("Natural Earth is in the public domain"). Attribution is not required
  but gladly given: *Made with Natural Earth.*
- Layers used:
  - `ne_10m_admin_0_countries` → countries (`countries`) and their outline (`land`, dissolved with mapshaper)
  - `ne_10m_admin_1_states_provinces` → German states (`states`, optional layer)
  - `ne_10m_rivers_lake_centerlines` + `ne_10m_rivers_europe` → rivers (`rivers`)
  - `ne_10m_lakes` + `ne_10m_lakes_europe` → lakes (`lakes`)
- Processing: `npm run build:map` (`scripts/build-map.mjs`; all maps, or one with
  `npm run build:map -- europe`) downloads to `.cache/` (not in the repository), clips, simplifies with
  [mapshaper](https://github.com/mbloch/mapshaper) (MPL-2.0, build tool only) and writes TopoJSON. The
  clip area is always clearly larger than the pannable area so no cut edge is ever visible:
  - **Germany** `src/data/map/germany.topo.json` (about 330 KB): 14°W–36°E / 34–67°N, pannable
    12°W–34°E / 36–65°N, 8 % weighted simplification, including German states.
  - **Europe** `src/data/map/europe.topo.json` (about 830 KB): 50°W–80°E / 22–80°N, pannable
    46°W–76°E / 25–78.5°N, fixed tolerance simplification (900 m); islands under 8 km² and lakes under
    40 km² are dropped, only larger rivers are kept. Countries with `CONTINENT = Europe` and Cyprus are
    highlighted (colour "land").
  - Both files are only loaded when the map is needed (separate chunks).
  Place names in the attributes are discarded and never displayed.

## Places: own selection, coordinates from Wikidata (CC0)

- `src/data/places.json` (Germany, 330 entries) and `src/data/places-europe.json` (Europe, 340
  entries) contain an **own** selection of cities, towns, landscapes, bodies of water and landmarks.
  Names and hints are common geographic facts or our own wording.
- Coordinates: **Wikidata**, property P625 (coordinate location), licence **CC0 1.0**. Every entry
  matched against Wikidata stores the item ID in `wikidata` (e.g. `Q3846` for Minden), so its origin
  can be traced.
- Sync: `node scripts/wikidata-sync.mjs` (report only) or `--write` (apply coordinates), with
  `--region europe` for Europe. The script queries the public SPARQL endpoint (query.wikidata.org) in a
  few batched requests with a generic user agent and caches responses in `.cache/wikidata/`.
  Matching: among items with a matching German label, the closest one within 30 km wins; an exact
  label beats an alias (otherwise railway stations would win).
- **Maintained by hand** are entries with several solutions (`solutions` with more than one point,
  each with a `note`): towns near a grid line (e.g. Hamburg on the 10th meridian, Mainz on 50°N) and
  large or elongated areas (Lüneburg Heath, Teutoburg Forest, Schlei). Their reference points are our
  own choice. The sync script leaves entries with a `note` untouched.
- Entered by hand because Wikidata had no match: Aalen, Deutsches Eck.
- **Europe:** every entry has a Wikidata ID. Maintained by hand (two solutions with `note`) are towns
  crossing a grid line (Hamburg 10°E, Kraków 20°E, Vienna 48.25°N, Helsinki 25°E, Gothenburg 57.75°N,
  Kyiv 50.5°N), Mount Etna (summit just west of 15°E), large islands crossing a line (Sicily, Sardinia,
  Corsica, Crete), and Lake Como and Lake Maggiore (both on the 46°N zone boundary). The IDs of
  Sardinia, Corsica, Crete, Cyprus, Mount Olympus, Santiago de Compostela, Lake Trasimeno, Sognefjord,
  Atomium, Melk Abbey, Hanover, Karlovy Vary and Müritz were assigned by hand. For the Atomium and the
  Sognefjord (a point in the inner fjord rather than at the mouth) the coordinates are our own choice.
- English names (`name_en`) exist in Europe for every place with a common English name
  (e.g. München → Munich), in Germany only for descriptive map names.
- For towns Wikidata usually gives a point in the centre, for lakes and islands a central point, for
  mountains the summit. This matches the rule "larger part of the town centre or a defined reference
  point".

## Fonts (SIL Open Font License 1.1)

- **VT323** by Peter Hull: pixel monospace for labels, numbers and buttons
- **Newsreader** by Production Type: serif for card texts
- Bundled locally via the npm packages `@fontsource/vt323` and `@fontsource/newsreader`, so there is
  no network access at runtime.

## Software

React (MIT), d3-geo / d3-zoom / d3-selection / d3-transition (ISC), topojson-client (ISC), ws (MIT),
Vite (MIT), Vitest (MIT), TypeScript (Apache-2.0).

## Data check

`npm run check:data` (Germany) or `npm run check:data -- europe` checks the place database:

- at least 120 entries, unique IDs and names, a minimum number per category
- every coordinate lies inside the grid (no `clamped` assignment)
- polygon test "inside Germany" or, for Europe, "on land", using the Natural Earth data (warning
  only, because reference points may lie in lakes, bays or straits, and coastal towns can end up just
  offshore due to the simplified coastline)
- category → card colour is unique in every ruleset
- hints for places near a boundary (< 1.5 km from the meridian or a zone boundary) without a second
  solution
- hints for nearly identical coordinates of different cards

The error checks also run as a test (`src/data/places.test.ts`).
