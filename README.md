# Finden Sie Minden?

A browser-based geography guessing game. Each round you get a place – a city, a lake, a mountain
range – and a map without any names on it. You bet where it lies with up to four stones, each one more
precise than the last. Get every stone right and you move ahead on the track; get one wrong and the
whole tip is lost.

The game is played on a map of Germany or of Europe, either on one shared device, solo, or online with
friends. The interface is available in German and English.

![Placing a tip on the Germany map](docs/screenshots/tip-germany.jpg)

## How a tip works

| Stone | Level | Example |
|---|---|---|
| 1 | East or west of the 10th meridian (required) | East |
| 2 | Zone: north, middle or south | North |
| 3 | Grid square within the zone | N8 |
| 4 | Quarter of the square | B |

More stones mean more fields forward, but a single wrong stone scores nothing. The first player to
reach the end zone triggers the final scoring. Optional variants add extra trades,
challenges against an opponent's tip and expert cards. The full rules, including every assumption the engine makes, are in
[docs/RULES.md](docs/RULES.md).

## Modes

- **Hot-seat:** 2–6 players (depending on the ruleset) on one device, with a privacy screen before each tip.
- **Online:** create a room, share the link, everybody plays on their own device.
- **Solo marathon:** reach the end zone in as few rounds as possible; local best list.
- **Daily challenge:** five fixed places per day, with a shareable emoji result.
- **Grid editor:** inspect the grid, read coordinates by clicking, test a custom `grid.json`.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/maps.jpg" alt="Map selection"></td>
    <td width="50%"><img src="docs/screenshots/tip-europe.jpg" alt="Tipping on the Europe map"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/reveal.jpg" alt="Reveal with right and wrong stones"></td>
    <td width="50%" valign="top">
      <sub>Top left: choosing the map. Top right: a tip on the Europe map, two stones placed.
      Bottom left: the reveal, with correct stones in green and wrong ones in red.</sub>
    </td>
  </tr>
</table>

## Getting started

Requires Node.js 20 or newer.

```bash
git clone https://github.com/Simon-Kraft/finden-sie-minden.git
cd finden-sie-minden
npm install
npm run dev
```

Then open http://localhost:5173.

Controls: click the map or an option to place a stone. With the keyboard, use the arrow keys to
select, Enter to place, Backspace to undo, Shift+Enter to confirm, +/− to zoom, Shift+arrows to pan
and G to toggle the grid overlay.

## Playing online

Online play needs the bundled Node server, which serves the game and handles rooms over a WebSocket.
The quickest way to play with friends is to run it locally and expose it with a
[Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
(no account needed):

```bash
npm run build:all && npm start                    # http://localhost:8787
cloudflared tunnel --url http://localhost:8787    # prints a public https address
```

Open the printed address, choose *Play online*, create a room and send the invite link.

By default players tip one after another and can see each other's stones live, which makes
challenging more interesting; the host can switch to simultaneous secret tips in the lobby. Players
who lose their connection rejoin automatically, and rooms survive a server restart. Docker, Render
and other hosting options are described in [docs/ONLINE.md](docs/ONLINE.md).

## Project structure

```
src/engine/   game engine without DOM dependencies: grid, tips, track, state machine,
              final scoring, seeded randomness, serialisable actions
src/config/   grids, regions, rulesets, track
src/data/     places (Germany and Europe) and map data (Natural Earth, TopoJSON)
src/ui/       React interface: canvas base map (d3-geo) with SVG overlays, d3-zoom
src/online/   protocol, room management, per-player state filtering, browser hook
server/       Node server: static files and the /ws WebSocket
scripts/      map data build, Wikidata sync, data checks
```

All game modes run through the same engine. Online, the server applies every action authoritatively
and sends each player a filtered view of the state, so secret tips never leave the server before the
reveal.

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | client dev server |
| `npm run dev:server` | game server for development (port 8787), used together with `npm run dev` |
| `npm test` | unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build:all` / `npm start` | production build and server |
| `npm run check:data [-- europe]` | quality report for the place data |
| `npm run build:map [-- europe]` | rebuild the map data from Natural Earth |
| `node scripts/wikidata-sync.mjs [--region europe] [--write]` | compare coordinates with Wikidata |

## Data

Map data comes from [Natural Earth](https://www.naturalearthdata.com/) (public domain) and place
coordinates from [Wikidata](https://www.wikidata.org/) (CC0). The selection of places, the hints and
the grid were put together for this project. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for
details and licences.

## Disclaimer

This is an unofficial fan project that recreates the mechanics of a geography board game. It is not
affiliated with the publisher or authors of the original, and contains none of its cards, texts,
solutions, artwork or logos. All names and trademarks belong to their respective owners.
