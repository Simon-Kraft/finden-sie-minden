# Rules, assumptions and open points

This document describes the rules as implemented by the engine (`src/engine/`). Labels:

- **[Board game]** – rule of the board game this project is modelled on, described in our own words.
- **[Assumption]** – not publicly documented or unclear; implemented as configuration, default given.
- **[Extension]** – not part of the board game (e.g. the Europe map, solo modes, online play).
- **[Deviation]** – intentionally different from an obvious design, with the reason.

All configuration files live in `src/config/`.

---

## 1. Idea [Board game]

Players are looking for a town, a landscape, a body of water or a landmark on a map without place
names: Germany, or Europe [Extension, see 2a]. Everybody tips secretly at the same time, in up to four
levels of precision. Whoever calls more levels and gets all of them right moves further. A single
wrong stone scores nothing.

## 2. Grid (`src/config/grid.json`)

### Levels [Board game]

| Level | Content | Required |
|---|---|---|
| 1 | East or west of the 10th meridian (`meridian`, default 10°E) | yes |
| 2 | Zone: north ≥ 52°N (`latNorth`), middle 50–52°N, south < 50°N (`latSouth`) | no |
| 3 | Grid square within the zone: 10 in the middle zone, 15 each in north and south | no |
| 4 | Quarter of the square: A top left, B top right, C bottom left, D bottom right | no |

Level n+1 can only be set if level n is set. Number of stones = number of levels = possible fields.

### Boundary rule [Assumption, fixed]

**Every boundary belongs to the northern or eastern side.** In detail:

- Exactly 10°E is **east**.
- Exactly 52°N is **north**, exactly 50°N is **middle**.
- Squares are half-open: `lonMin ≤ lon < lonMax`, `latMin ≤ lat < latMax`. A point on a square
  boundary belongs to the eastern or northern square.
- Quarters: a point on the vertical centre line belongs to B/D, on the horizontal one to A/B, the
  centre itself to B.
- A point outside all squares of its zone is assigned to the nearest square on the same side
  (`clamped: true`). The data check reports such places as errors.

The mapping `coordinate → (side, zone, square, quarter)` is the pure function `locate()` in
`src/engine/grid.ts`. A card's solution is **always** computed from it, never stored by hand.

### Square geometry [Assumption, configurable]

The exact position and size of the board game's squares is not documented (they differ in size).
Default in `grid.json`:

- Every zone spans 5.8°E to 15.1°E. North: 52.0–55.1°N (3 rows), middle: 50–52°N (2 rows),
  south: 47.2–50.0°N (3 rows).
- Columns: 2 west and 3 east of the 10th meridian (`columns.mode = "split-at-meridian"`).
  Result: 5 × 3 = 15 squares (north, south) or 5 × 2 = 10 (middle), with an aspect ratio between
  roughly 1 : 1 and 1.5 : 1 in kilometres.
- Numbering row by row from the top left: north N1–N15, middle M1–M10, south S1–S15.

**[Deviation]** Equally wide columns across the whole map would make squares cross the 10th meridian,
so level 3 would no longer refine level 1. By default a column boundary therefore lies exactly on the
meridian. The strictly uniform variant can be configured with
`"columns": { "mode": "uniform", "count": 5 }`. The engine handles squares that cross the meridian:
the tip dialog then only offers squares and quarters that touch the chosen side.

**Custom grid:** add entries
`{ "zone": "M", "number": 7, "lonMin": …, "lonMax": …, "latMin": …, "latMax": … }` under `cells` in
`grid.json`. As soon as a zone has at least one entry, the list replaces the generator for that zone.
Press **G** in the game to show the grid overlay.

## 2a. Europe map [Extension]

Before the main menu you pick the map (Germany or Europe, arrow keys or mouse); it can be changed in
the main menu at any time. Rules, rulesets, variants, track and modes are identical on both maps. The
running game, the solo best list, the daily challenge and a custom grid from the grid editor are
stored per map.

Grid `src/config/grid-europe.json`, same structure as Germany (15/10/15 squares, 2 columns west and 3
east of the meridian per zone):

| | Germany | Europe |
|---|---|---|
| Meridian (level 1) | 10°E | 10°E |
| Zones (level 2) | north ≥ 52°N, middle 50–52°N, south < 50°N | north ≥ 55°N, middle 46–55°N, south < 46°N |
| Grid area | 5.8–15.1°E / 47.2–55.1°N | 11°W–40°E / 34.5–71.5°N |
| Square (approx.) | 2.1° or 1.7° × 1° | 10.5° or 10° × 3.8–5.5° |

This puts Lisbon and Dublin in the west, Moscow and Kyiv in the east, Scandinavia, Scotland and the
Baltics in the north, Central and Eastern Europe in the middle, and Iberia, Italy, the Balkans and
Greece in the south. Iceland, the Canary Islands and the Caucasus lie outside the grid and are not
used. As for Germany, the projection is equirectangular (straight parallels and meridians,
rectangular squares), with a standard parallel of 53°N instead of 51°N.

Online, the host picks the map in the lobby (default: the map chosen when creating the room). Rooms
from older server versions count as Germany.

## 3. Course of play

Engine state machine:
`setup → (deal) → choose → trade → tip → [challenge] → score → deal … | finalScoring → end`.

### Turn order "from back to front" [Board game]

The pawn with the lowest position goes first. **Ties** [Board game]: whoever is further back in the
starting order goes first. Starting order: index 0 = front, e.g. the oldest player. Because occupied
fields are skipped, ties practically only happen at the start (or in variants without skipping).

### 3.1 Deal [Board game]

One card per player is revealed from the face-down deck. Only the name and hint are visible.

### 3.2 Choose [Board game]

From back to front, everybody picks a card. The leader automatically gets the last one.

### 3.3 Trade [Board game]

From back to front, everybody may use a trade: put the chosen card on the discard pile and take the
top card of the deck. Classic: 1 trade chip; new edition: 2 trade tokens per player
(`rulesets.json → tradesPerPlayer`). Each player trades at most once per round. Players without a
trade left are skipped.

### 3.4 Tip [Board game]

Simultaneous and secret. In hot-seat play everybody tips in turn behind a privacy screen. Tips are
only shown at the reveal.

### 3.5 Reveal [Board game]

From back to front (positions at the start of the reveal). For each player:

1. The place is shown and every level is marked right or wrong.
2. **All stones right** → the pawn moves **1 field per stone**. Fields occupied by other pawns are
   skipped and do not count (`track.json → skipOccupied`).
3. **At least one stone wrong** → the pawn stays.
4. **Keep the card** if all stones are right **and** at least `keepMinStones` stones were placed.
   Otherwise the card goes to the discard pile.

**Multiple solutions** [Board game]: a card can have several reference points (places near a grid
line, large areas). A tip is right if **all** its levels match **one** solution. Levels from different
solutions are not combined. The zone is checked independently of the side; the square is only right
if the zone is right too (numbers are per zone), the quarter only if the square is right.

**Position of a place** [Board game]: the larger part of the town centre; for large areas a defined
reference point (marked with `note` in `places.json`).

### 3.6 End of the game [Board game]

When a pawn enters the end zone (`endZoneStart`), the current round is finished. Final scoring
follows. Whoever is furthest ahead afterwards wins; ties produce several winners.

## 4. Rulesets (`src/config/rulesets.json`)

| | `classic-2007` (default) | `edition-2018` |
|---|---|---|
| Players | 2–5 | 2–6 |
| Colours | yellow cities, orange towns, green nature (incl. water), blue expert (optional) | yellow large cities, red towns, blue water/nature, purple landmarks (optional) |
| Trades | 1 chip | 2 tokens |
| Keep from | yellow 4, orange 3, green 2, blue 3 | yellow 4, red 3, blue 2, purple 2 |
| Final scoring | per colour: majority +5 fields, tie +2 for everyone involved | per colour: 1st place 3, 2nd place 2; several firsts 2 each (no second); sole first and several seconds 1 each; plus 3 per complete set |

Category → colour: `city_large` → yellow; `place` → orange/red; `nature` and `water` → green/blue;
`sight_expert` → blue (expert) / purple. The optional colour is only active with **expert cards**.

### Final scoring in detail

- Colours are scored in configuration order (classic: yellow, orange, green, blue). Within a colour,
  the rearmost beneficiary moves first [Board game].
- A player with 0 cards of a colour gets nothing for it. If nobody has the colour, it is skipped.
- **[Assumption]** Occupied fields are skipped in final scoring too.
- **[Assumption]** New edition: points = fields on the same track. Sets consist of all active colours
  (without purple: yellow + red + blue, with purple: all four). Sets are scored after the colours.

## 5. Variants (toggles, from the classic edition)

Available in both rulesets, off by default.

- **Multi-trade** (`multiTrade`): a player without trades left may still trade by giving up one stone
  for this round (at most 3 stones).
- **Challenge** (`challenge`): everybody has one challenge chip (`game.json → challengeChipsPerPlayer`).
  - **[Assumption] Timing:** after everybody has tipped, all tips are revealed but no solutions yet.
    Then everybody with a chip (from back to front) may challenge an opponent or pass.
  - **[Assumption]** Each tip can be challenged by only one player.
  - Tip wrong → the challenger moves 1 field (with skipping) and gets the chip back. Tip right → the
    challenged player keeps the chip (and can therefore hold several).
  - End of game: every remaining chip is worth 1 field, before the colour scoring.
  - Not available in solo play.
- **Expert cards** (`expertCards`): adds the `sight_expert` category as an extra colour to the deck.

## 6. Track and deck (`track.json`, `game.json`) [Assumption]

| Item | Default | Config |
|---|---|---|
| Track length | 40 fields | `track.json → default.length` |
| End zone | from field 34 | `endZoneStart` |
| Start fields | fields 1…N, the front player (index 0) on N; the fewer players, the further back the leader starts | `startPositions` |
| Beyond field 40 | positions keep counting, there is no hard end | – |
| Deck size | half the catalogue, at least 60 cards (or the whole catalogue if smaller); the rest stays in reserve | `game.json → deck` |
| Deck empty | shuffle the discard pile; if that is empty too, shuffle the reserve | `deck.onEmpty` |
| Not enough cards for a full round | the game goes straight to final scoring | – |

Values can be overridden per ruleset in `track.json → overrides`.

## 7. Solo modes [Extension]

### Marathon

- One player, same rules as the multiplayer game without opponents (so no skipping and no
  challenges). Start on field 1, trade chips as in the ruleset, multi-trade available.
- Goal: reach the end zone in as **few rounds** as possible.
- Then **card points**: every kept card is worth its minimum stone count (classic: yellow 4,
  orange 3, green 2, blue 3). This rewards risky four-stone tips.
- Best list ranking: fewer rounds first, ties broken by more card points.
- Aborted after `game.json → solo.maxRounds` (60) rounds, counted as "end zone not reached".
- Best list and running game are stored locally (localStorage).

### Daily challenge

- Five places per calendar day (`solo.dailyCount`), picked at random with the date as seed, so
  everybody gets the same places on the same day.
- One tip with 1–4 stones per place. Right → as many points as stones, wrong → 0. Maximum 20 points.
- The result can be copied as text with an emoji grid (🟩 right, 🟥/🟨 wrong, ⬜ not placed).

## 7a. Online multiplayer [Extension]

- **Open tipping** (default, lobby option): players tip one after another, in the same order as when
  choosing (back to front). Everybody sees submitted tips on the map immediately and the current
  player's stones live (dashed). Compared with the board game, later players have more information
  for challenges; this is intended.
- Without open tipping: everybody tips at the same time on their own device (no privacy screen
  needed). Other players' tips stay hidden until the reveal; you only see *who* has tipped.
- Choose, trade and challenge: only the player whose turn it is.
- Reveal, next round, final scoring: anybody can trigger them (duplicate clicks are discarded).
- The host (who created the room) sets map, ruleset, variants and starting order, and starts the game.
- Details and hosting: [ONLINE.md](ONLINE.md).

## 8. Controls

- **G**: grid overlay (all lines, zones, numbers, quarters).
- **Mouse/touch:** one click on the map or on an option places the next stone immediately (the hover
  highlight shows where). **Backspace** or "Take back last stone" undoes a misclick.
- **Arrow keys** move the selection of the current level. **Enter/Space** places the next stone,
  **Backspace** takes back the last one.
- **[Deviation]** Arrow keys would otherwise be needed both for the selection and for panning, so:
  arrow keys = selection, **Shift + arrow keys** = pan the map, **+/−** = zoom; mouse wheel, pinch and
  drag work as well.

## 9. Open points

- Measure the real grid geometry of the board (`grid.json → cells`).
- Take track length, end zone and start fields from the board.
- Whether the new edition also skips occupied fields when moving (currently: yes).
- Check when challenges happen in the board game.
