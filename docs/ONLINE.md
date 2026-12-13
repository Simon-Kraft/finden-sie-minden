# Online multiplayer: setup and hosting

## How it works

```
Browser (you) ─┐                     ┌─ serves the game (dist/)
Browser (A)   ─┼── WebSocket /ws ──▶ │  Node server (server/index.ts)
Browser (B)   ─┘                     └─ rooms + game state + rules (engine)
```

- **One process, one port.** The server serves the web page and accepts WebSocket connections on
  `/ws`. Hosting means running one Node process that your friends can reach over HTTPS.
- **The server is the referee.** It holds the game state and validates every action with the same
  engine as local play: is it this player's turn, is the action allowed? Each browser only receives
  what it may see. Secret tips stay hidden until the reveal; the deck order is never sent.
- **Room = 5-character code**, e.g. `K7QX2`. Invite link: `https://<your-address>/?room=K7QX2`.
- **Reconnecting:** each browser remembers its seat (token in localStorage). After a reload, a network
  change or a short drop-out, play continues where it left off.
- **Simultaneous clicks:** every action carries a sequence number. If two people press "Reveal" at the
  same time, only one click is applied.

### Online rules (differences from hot-seat)

- **Open tipping** (default): players tip **one after another** (back to front). Everybody sees
  submitted tips on the map immediately, and the current player's stones live. This makes challenges
  more interesting. The host can turn it off in the lobby; then everybody tips **at the same time** and
  tips stay secret until the reveal. There is no privacy screen in either case.
- Choosing, trading and challenging is done only by the player whose turn it is. Everybody else sees
  "Waiting for …". A chime plays when it is your turn.
- Anybody can press "Reveal", "Next round" and "Final scoring".
- The **host** (who created the room) sets the map (Germany or Europe), ruleset, variants and starting
  order, can remove players from the lobby and starts the game. After the game, the host can bring
  everybody back to the lobby for a rematch. If the host leaves the lobby, the next player becomes host.
- Joining is only possible in the lobby. A player who loses the connection during the game keeps their
  seat, and the game waits for them. Replacing players mid-game is not supported.

## Trying it locally

Two terminals:

```bash
npm run dev:server   # game server on http://localhost:8787 (WebSocket /ws)
npm run dev          # Vite on http://localhost:5173, proxies /ws to the game server
```

Open http://localhost:5173 and choose **Play online**. To test on your own, open a second browser or a
private window and paste the invite link there.

Production build, as on a server:

```bash
npm run build:all    # builds the client (dist/) and the server (dist-server/)
npm start            # http://localhost:8787 – game and WebSocket on one port
```

Server environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8787` | port |
| `HOST` | `0.0.0.0` | network interface |
| `DIST_DIR` | `./dist` | built client |
| `DATA_FILE` | `./.data/rooms.json` | rooms are saved here and survive a restart (`""` = off) |
| `ROOM_TTL_H` | `24` | rooms without connected players are deleted after this many hours |

Health check: `GET /healthz` → `ok <count> rooms`.

## Hosting options

For a game night, option 1 or 2 is enough. For a permanent link, use 3, 4 or 5.

### 1. Your own computer + Cloudflare Tunnel (free, no account)

Your computer is the server; a tunnel makes it reachable over HTTPS. No router configuration needed.

```bash
brew install cloudflared                          # once (macOS)
npm run build:all && npm start                    # terminal 1
cloudflared tunnel --url http://localhost:8787    # terminal 2
```

`cloudflared` prints an address like `https://some-random-words.trycloudflare.com`. Open it, create a
room and send the invite link to your friends.

- Pros: ready immediately, free, HTTPS and WebSockets work out of the box.
- Cons: only runs while your computer is on, and the address changes on every start. A fixed name
  needs a (free) Cloudflare account and your own domain ("named tunnel").
- Alternatives that work the same way: **ngrok** (`ngrok http 8787`, free account required) or
  **Tailscale Funnel** (`tailscale funnel 8787`).

### 2. Everybody on the same network

```bash
npm run build:all && npm start
ipconfig getifaddr en0              # macOS: prints your local IP, e.g. 192.168.178.23
```

The others open `http://192.168.178.23:8787`. The macOS firewall may ask once whether Node may accept
connections: allow it.

### 3. Render.com (free plan, permanent address)

1. Fork or push this repository to your GitHub account.
2. On render.com choose **New → Blueprint** and select the repository. `render.yaml` sets everything
   up (build `npm run build:all`, start `npm start`, health check `/healthz`).
3. After the build you get an address like `https://finden-sie-minden.onrender.com`.

- The free plan sleeps after about 15 minutes without visitors; the first request afterwards takes
  around a minute.
- Without a paid disk, rooms are lost on restart. For one evening that does not matter.
- Similarly simple: **Railway**, **Koyeb** or **Northflank**, which detect the `Dockerfile` or the npm
  scripts automatically.

### 4. Fly.io (Docker, persistent storage)

```bash
brew install flyctl && fly auth signup
fly launch --no-deploy              # detects the Dockerfile; confirm internal port 8787
fly volumes create data --size 1
# add to fly.toml:
#   [mounts]
#     source = "data"
#     destination = "/data"
fly deploy
```

Fly requires a credit card on file. Small machines cost a few euros per month or fall within the free
allowance.

### 5. Your own small server (VPS)

```bash
# on the server (Docker installed):
docker build -t finden-sie-minden .
docker run -d --restart unless-stopped -p 127.0.0.1:8787:8787 -v minden-data:/data --name minden finden-sie-minden
```

Put **Caddy** in front for HTTPS. It obtains the certificate automatically and passes WebSockets
through. `/etc/caddy/Caddyfile`:

```
minden.example.com {
    reverse_proxy localhost:8787
}
```

### What does not work

Static hosts such as **GitHub Pages, Netlify or Vercel** cannot run a long-lived WebSocket server. You
can host only the client there and run the server elsewhere; pass the server address when building
the client: `VITE_WS_URL=wss://your-server.example/ws npm run build`.

## Privacy and security

- There are no accounts. The server only stores player names, colours and the game state, in memory
  and optionally in `DATA_FILE`. Nothing is sent to third parties.
- Anybody who knows a room link can join its lobby. Codes are random: 5 characters out of 32 give
  about 33 million possibilities. Only share the link with the people who should play; the host can
  remove strangers from the lobby.
- The server validates all input and only accepts each player's own moves. Messages are size-limited,
  floods are throttled, and paths outside `dist/` are never served.
