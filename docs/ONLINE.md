# Online-Mehrspieler: einrichten und hosten

## So funktioniert es

```
Browser (du) ─┐                     ┌─ liefert das Spiel aus (dist/)
Browser (A)  ─┼── WebSocket /ws ──▶ │  Node-Server (server/index.ts)
Browser (B)  ─┘                     └─ Räume + Spielstand + Regeln (Engine)
```

- **Ein Prozess, ein Port:** Der Server liefert die Webseite aus und nimmt unter `/ws` die
  WebSocket-Verbindungen an. Hosten heißt also: einen Node-Prozess irgendwo laufen lassen, der von
  deinen Freunden per HTTPS erreichbar ist.
- **Der Server ist der Schiedsrichter.** Er hält den Spielstand und prüft jede Aktion mit derselben
  Engine wie im lokalen Spiel: Ist der Spieler dran? Ist die Aktion erlaubt? Jeder Browser bekommt
  nur, was er sehen darf. Fremde Tipps bleiben bis zur Auswertung geheim, die Reihenfolge des
  Stapels nie sichtbar.
- **Raum = 5-stelliger Code**, z. B. `K7QX2`. Einladungslink: `https://<deine-adresse>/?room=K7QX2`.
- **Wiederverbinden:** Jeder Browser merkt sich seinen Platz (Token im localStorage). Nach Neuladen,
  WLAN-Wechsel oder kurzem Abbruch geht es automatisch an derselben Stelle weiter.
- **Gleichzeitige Klicks:** Jede Aktion trägt eine laufende Nummer. Drücken zwei Leute gleichzeitig
  „Auflösen“, wird nur ein Klick angewendet.

### Spielregeln online (Abweichungen vom Hot-Seat)

- **Offen tippen** (Standard): Getippt wird **nacheinander** (von hinten nach vorne). Alle sehen die
  abgegebenen Tipps sofort auf der Karte, die Steine des gerade Tippenden sogar live. So kann man
  besser anzweifeln. Der Host kann das in der Lobby abschalten; dann tippen alle **gleichzeitig** und
  geheim bis zur Auswertung. Es gibt in keinem Fall einen Sichtschutz-Bildschirm.
- Wählen, Tauschen und Anzweifeln macht nur der Spieler, der gerade dran ist. Alle anderen sehen
  „Warte auf …“.
- „Auflösen“, „Nächste Runde“ und „Schlusswertung“ darf jeder drücken.
- Der **Host** (wer den Raum erstellt hat) stellt Karte (Deutschland oder Europa), Regelsatz, Varianten und Startreihenfolge ein,
  kann Spieler aus der Lobby entfernen und startet das Spiel. Nach Spielende holt er alle für eine
  Revanche zurück in die Lobby. Verlässt der Host die Lobby, wird der nächste Spieler Host.
- Beitreten geht nur in der Lobby. Wer während des Spiels die Verbindung verliert, behält seinen
  Platz, und das Spiel wartet auf ihn. Spieler mitten im Spiel zu ersetzen geht noch nicht.

## Lokal ausprobieren

Zwei Terminals:

```bash
npm run dev:server   # Spielserver auf http://localhost:8787 (WebSocket /ws)
npm run dev          # Vite auf http://localhost:5173, leitet /ws an den Spielserver weiter
```

Dann http://localhost:5173 öffnen und **ONLINE SPIELEN** wählen. Zum Testen mit dir selbst: einen
zweiten Browser oder ein privates Fenster öffnen und den Einladungslink dort einfügen.

So wie auf einem Server (Produktions-Build):

```bash
npm run build:all    # baut den Client (dist/) und den Server (dist-server/)
npm start            # http://localhost:8787 – Spiel + WebSocket auf einem Port
```

Umgebungsvariablen des Servers:

| Variable | Standard | Bedeutung |
|---|---|---|
| `PORT` | `8787` | Port |
| `HOST` | `0.0.0.0` | Netzwerk-Interface |
| `DIST_DIR` | `./dist` | gebauter Client |
| `DATA_FILE` | `./.data/rooms.json` | Räume werden hier gespeichert und überstehen einen Neustart (`""` = aus) |
| `ROOM_TTL_H` | `24` | Räume ohne verbundene Spieler werden nach so vielen Stunden gelöscht |

Gesundheitscheck für Hoster: `GET /healthz` → `ok <Anzahl> rooms`.

## Hosting-Möglichkeiten

Für einen Spieleabend reicht Option 1 oder 2. Wer einen dauerhaften Link möchte, nimmt 3, 4 oder 5.

### 1. Eigener Rechner + Cloudflare Tunnel (kostenlos, ohne Konto, 5 Minuten)

Dein Rechner ist der Server; ein Tunnel macht ihn per HTTPS aus dem Internet erreichbar. Du musst
nichts am Router freigeben.

```bash
brew install cloudflared            # einmalig (macOS)
npm run build:all && npm start      # Terminal 1
cloudflared tunnel --url http://localhost:8787   # Terminal 2
```

`cloudflared` zeigt eine Adresse wie `https://irgendwas-zufaellig.trycloudflare.com`. Öffne sie,
erstelle einen Raum und schick den Einladungslink an deine Freunde.

- Vorteile: sofort startklar, kostenlos, HTTPS und WebSockets funktionieren direkt.
- Nachteile: läuft nur, solange dein Rechner an ist; die Adresse ändert sich bei jedem Start.
  Einen festen Namen bekommst du mit einem kostenlosen Cloudflare-Konto und eigener Domain
  („named tunnel“).
- Alternativen nach demselben Prinzip: **ngrok** (`ngrok http 8787`, kostenloses Konto nötig) oder
  **Tailscale Funnel** (`tailscale funnel 8787`).

### 2. Alle im selben WLAN (z. B. Spieleabend zu Hause)

```bash
npm run build:all && npm start
ipconfig getifaddr en0              # macOS: zeigt deine lokale IP, z. B. 192.168.178.23
```

Die anderen öffnen `http://192.168.178.23:8787`. Eventuell fragt die macOS-Firewall einmal, ob Node
Verbindungen annehmen darf: erlauben.

### 3. Render.com (kostenloser Plan, dauerhafte Adresse)

1. Das Projekt in ein (gern privates) GitHub-Repository pushen.
2. Auf render.com: **New → Blueprint** und das Repository auswählen. Die Datei `render.yaml` im
   Projekt richtet alles ein (Build `npm run build:all`, Start `npm start`, Health-Check `/healthz`).
3. Nach dem Build bekommst du eine Adresse wie `https://finden-sie-minden.onrender.com`.

- Der kostenlose Plan schläft nach etwa 15 Minuten ohne Besucher ein. Der erste Aufruf danach dauert
  rund eine Minute.
- Ohne bezahlte Festplatte gehen Räume bei einem Neustart verloren. Für einen Abend ist das egal.
- Ähnlich einfach: **Railway**, **Koyeb** oder **Northflank**. Sie erkennen das `Dockerfile` bzw. die
  npm-Skripte automatisch.

### 4. Fly.io (Docker, mit dauerhaftem Speicher)

```bash
brew install flyctl && fly auth signup
fly launch --no-deploy              # erkennt das Dockerfile; internen Port 8787 bestätigen
fly volumes create data --size 1
# in fly.toml ergänzen:
#   [mounts]
#     source = "data"
#     destination = "/data"
fly deploy
```

Fly verlangt eine hinterlegte Kreditkarte. Kleine Maschinen kosten nur wenige Euro im Monat oder
liegen im Freikontingent.

### 5. Eigener kleiner Server (VPS, z. B. Hetzner ab ca. 4 €/Monat)

```bash
# auf dem Server (Docker installiert):
docker build -t finden-sie-minden .
docker run -d --restart unless-stopped -p 127.0.0.1:8787:8787 -v minden-data:/data --name minden finden-sie-minden
```

Für HTTPS davor **Caddy** setzen. Caddy holt das Zertifikat automatisch und reicht auch WebSockets
weiter. Die Datei `/etc/caddy/Caddyfile`:

```
minden.deine-domain.de {
    reverse_proxy localhost:8787
}
```

### Was nicht funktioniert

Reine Static-Hoster wie **GitHub Pages, Netlify oder Vercel** können keinen dauerhaft laufenden
WebSocket-Server betreiben. Man kann dort höchstens den Client hosten und den Server woanders
betreiben. Dann beim Client-Build die Server-Adresse mitgeben:
`VITE_WS_URL=wss://dein-server.example/ws npm run build`.

## Datenschutz und Sicherheit

- Es gibt keine Konten. Der Server speichert nur Spielernamen, Farben und den Spielstand, im
  Speicher und optional in `DATA_FILE`. Nichts wird an Dritte gesendet.
- Wer den Link mit Raumcode kennt, kann der Lobby beitreten. Die Codes sind zufällig: 5 Zeichen aus
  32 ergeben rund 33 Millionen Möglichkeiten. Schick den Link also nur an die, die mitspielen sollen.
  Der Host kann Fremde aus der Lobby entfernen.
- Der Server prüft alle Eingaben und lässt pro Spieler nur dessen eigene Züge zu. Nachrichten sind
  größenbegrenzt, Dauerfeuer wird gedrosselt, und Pfade außerhalb von `dist/` werden nicht
  ausgeliefert.
