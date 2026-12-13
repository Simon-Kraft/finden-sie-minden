<p align="center">
  <img src="docs/screenshots/banner.svg" alt="Finden Sie Minden? – ein Geografie-Tippspiel" width="100%">
</p>

<p align="center">
  <b>Wo liegt’s?</b> Auf einer Karte ohne Ortsnamen tippen alle, wo ein Ort liegt –<br>
  Ost oder West, Nord, Mitte oder Süd, Planquadrat, Viertel. <i>Jeder Stein ist eine Wette.</i>
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3b2a1a?style=flat-square&logo=typescript&logoColor=efe4c8">
  <img alt="React 18" src="https://img.shields.io/badge/React_18-3b2a1a?style=flat-square&logo=react&logoColor=efe4c8">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-3b2a1a?style=flat-square&logo=vite&logoColor=efe4c8">
  <img alt="d3-geo" src="https://img.shields.io/badge/d3--geo-3b2a1a?style=flat-square&logo=d3dotjs&logoColor=efe4c8">
  <img alt="WebSocket Multiplayer" src="https://img.shields.io/badge/Online-WebSocket-7a3b1c?style=flat-square">
  <img alt="Orte" src="https://img.shields.io/badge/Orte-330_DE_·_340_EU-7a3b1c?style=flat-square">
  <img alt="Sprachen" src="https://img.shields.io/badge/Sprachen-DE_·_EN-7a3b1c?style=flat-square">
</p>

<p align="center">
  <a href="#-schnellstart">Schnellstart</a> ·
  <a href="#-spielmodi">Spielmodi</a> ·
  <a href="#-so-wird-getippt">So wird getippt</a> ·
  <a href="#-online-mit-freunden">Online spielen</a> ·
  <a href="#-unter-der-haube">Technik</a> ·
  <a href="#-english">English</a>
</p>

---

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/karten.jpg" alt="Kartenauswahl: Deutschland oder Europa"></td>
    <td width="50%"><img src="docs/screenshots/tippen.jpg" alt="Tippen: Ost, Nord, Planquadrat N8"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Zwei Karten</b> – Deutschland oder ganz Europa</sub></td>
    <td align="center"><sub><b>Tippen</b> – Stein für Stein immer genauer</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/aufloesen.jpg" alt="Auflösung mit richtigen und falschen Steinen"></td>
    <td width="50%"><img src="docs/screenshots/menue.jpg" alt="Hauptmenü"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Auflösen</b> – grün liegt richtig, rot daneben</sub></td>
    <td align="center"><sub><b>Hauptmenü</b> – Hot-Seat, Online, Solo, Tagesauswahl</sub></td>
  </tr>
</table>

## 🚀 Schnellstart

Voraussetzung: **Node.js ≥ 20**.

```bash
git clone https://github.com/Simon-Kraft/finden-sie-minden.git
cd finden-sie-minden
npm install
npm run dev          # → http://localhost:5173
```

## 🎲 Spielmodi

Zuerst wählt man die **Karte**: 🇩🇪 Deutschland (330 Orte) oder 🇪🇺 Europa (340 Orte). Alle Modi gibt
es auf beiden Karten, gewechselt wird jederzeit im Hauptmenü.

| Modus | |
|---|---|
| 👥 **Mehrspieler (Hot-Seat)** | 2–6 Spieler an einem Gerät, mit Sichtschutz-Bildschirm vor jedem Tipp |
| 🌐 **Online** | Raum erstellen, Link verschicken, jeder spielt auf seinem eigenen Gerät |
| 🏃 **Solo: Marathon** | die Endzone in möglichst wenigen Runden erreichen – mit lokaler Bestenliste |
| 📅 **Tagesauswahl** | fünf feste Orte pro Tag, Ergebnis als Emoji-Raster zum Teilen |
| 🧭 **Raster-Editor** | das Raster prüfen, Koordinaten per Klick ablesen, eigenes `grid.json` testen |

Dazu: zwei Looks (**Retro-Expedition** und **Atlas**), Deutsch/Englisch, Soundeffekte und volle
Tastatursteuerung.

## 📍 So wird getippt

Jede Runde gibt es eine Karte mit einem Ort – eine Stadt, ein See, ein Gebirge, eine Insel.
Getippt wird mit **1 bis 4 Steinen**, jeder Stein eine Stufe genauer:

```
 1  OST / WEST       ──►  links oder rechts vom 10. Längengrad
 2  ZONE             ──►  Nord · Mitte · Süd
 3  PLANQUADRAT      ──►  z. B. N8
 4  VIERTEL          ──►  A · B · C · D
```

Wer mehr Steine riskiert, kann weiter vorrücken – aber ein falscher Stein kostet. Wer zuerst die
Endzone erreicht, gewinnt. Varianten: **Mehrfach-Tausch**, **Anzweifeln** (Chip auf einen
gegnerischen Tipp) und **Expertenkarten**. Alle Regeln, Annahmen und offenen Punkte stehen in
[docs/RULES.md](docs/RULES.md), im Spiel unter *Regeln*.

<details>
<summary><b>⌨️ Tastatur</b></summary>

| Taste | Aktion |
|---|---|
| ← → ↑ ↓ | Auswahl |
| Enter / Leertaste | Stein setzen |
| Backspace | letzten Stein zurück |
| Shift + Enter | Tipp bestätigen |
| + / − | Zoom |
| Shift + Pfeile | Karte schieben |
| G | Raster einblenden |

Mit der Maus reicht **ein Klick** auf die Karte oder eine Option.
</details>

## 🌐 Online mit Freunden

Der Node-Server liefert das Spiel aus und betreibt den WebSocket für die Räume. Am einfachsten
geht’s mit einem kostenlosen [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) – ohne Konto:

```bash
npm run build:all && npm start                      # Terminal 1 → http://localhost:8787
cloudflared tunnel --url http://localhost:8787      # Terminal 2 → https://….trycloudflare.com
```

Die angezeigte Adresse öffnen, **Online spielen** → Raum erstellen → Einladungslink verschicken.

- **Offen tippen** (Standard): Alle tippen nacheinander von hinten nach vorne, und jeder sieht die
  Steine der anderen live auf der Karte. Das macht das Anzweifeln spannend. Abschalten lässt es sich
  in der Lobby, dann tippen alle gleichzeitig und geheim.
- Ein Gong meldet, wenn du dran bist.
- Wer die Verbindung verliert oder neu lädt, kommt automatisch auf seinen Platz zurück. Räume
  überstehen auch einen Server-Neustart.
- Alternativ: **Docker** (`Dockerfile`) oder **Render.com** (`render.yaml`). Details in
  [docs/ONLINE.md](docs/ONLINE.md).

## 🛠 Unter der Haube

```
src/engine/   reine Spiel-Engine ohne DOM: Raster, Tipps, Leiste, Zustandsautomat,
              Schlusswertung, seedbarer Zufall, serialisierbare Aktionen
src/config/   Raster, Regionen, Regelsätze, Leiste
src/data/     Orte (Deutschland & Europa) und Kartendaten (Natural Earth, TopoJSON)
src/ui/       React-Oberfläche: Canvas-Grundkarte (d3-geo) + SVG-Overlays, d3-zoom
src/online/   Protokoll, Raumverwaltung, Sichtfilter pro Spieler, Browser-Hook
server/       Node-Server: statische Dateien + WebSocket /ws
scripts/      Kartendaten-Build, Wikidata-Abgleich, Datencheck
```

- **Eine Engine für alles:** Hot-Seat, Solo und Online laufen über dieselbe `apply`-Funktion. Online
  führt sie der Server autoritativ aus, Clients schicken nur Aktionen und bekommen einen gefilterten
  Stand. Geheime Tipps verlassen den Server erst bei der Auflösung.
- **Schnelle Karte:** Die Grundkarte wird einmal auf ein Canvas gezeichnet. Auswahl, Raster und
  Marker liegen als SVG darüber.
- **Geprüfte Daten:** Alle Ortskoordinaten sind mit Wikidata abgeglichen (`npm run check:data`).

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver (Client) |
| `npm run dev:server` | Online-Server für die Entwicklung (Port 8787) |
| `npm test` | Unit-Tests (Engine, Raster, Daten, Online-Räume, UI) |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm run build:all` + `npm start` | Produktions-Build und Start auf einem Port |
| `npm run check:data [-- europe]` | Qualitätsbericht für die Orte |
| `npm run build:map [-- europe]` | Kartendaten aus Natural Earth neu erzeugen |
| `node scripts/wikidata-sync.mjs [--region europe] [--write]` | Koordinaten mit Wikidata abgleichen |

## 🗺 Daten & Quellen

- **Karten:** [Natural Earth](https://www.naturalearthdata.com/) (gemeinfrei)
- **Ortskoordinaten:** [Wikidata](https://www.wikidata.org/) (CC0)
- Ortsliste, Hinweise und Raster sind selbst zusammengestellt. Details: [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)

## 🇬🇧 English

*Finden Sie Minden?* (“Can you find Minden?”) is a geography guessing game for the browser. You see
a map without place names and bet where a place lies, using up to four stones that get more and
more precise: east/west → zone → grid square → quarter. Play on a map of **Germany** or **Europe**,
hot-seat on one device, solo, as a daily challenge, or **online** with friends via a self-hosted
WebSocket server. The UI is available in German and English. Run `npm install && npm run dev` to try it.

## ⚖️ Hinweis

Inoffizielles Fanprojekt, das die Spielmechanik eines Geografie-Brettspiels nachbaut. Es steht in
keiner Verbindung zum Verlag oder zu den Autoren des Originals. Es enthält keine Karten, Texte,
Lösungen, Grafiken oder Logos des Originals. Alle Namen und Marken gehören ihren jeweiligen Inhabern.
