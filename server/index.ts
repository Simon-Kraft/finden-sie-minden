// Game server for online multiplayer: serves the built client (dist/) and a WebSocket
// endpoint at /ws on the same port. All game logic lives in RoomManager + the engine.
//
//   npm run build && npm run build:server && npm start      (production)
//   npm run dev:server                                     (development, with `npm run dev`)
//
// Environment:
//   PORT        port to listen on (default 8787)
//   HOST        interface (default 0.0.0.0)
//   DIST_DIR    folder with the built client (default ./dist)
//   DATA_FILE   JSON file to persist rooms across restarts (default ./.data/rooms.json, "" = off)
//   ROOM_TTL_H  remove rooms idle for this many hours with nobody connected (default 24)

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { createEngine } from "../src/engine/game";
import { makeContext, regions } from "../src/config";
import { RoomManager, type RoomsSnapshot } from "../src/online/rooms";
import { parseClientMsg, type ServerMsg } from "../src/online/protocol";

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "0.0.0.0";
const DIST_DIR = path.resolve(process.env.DIST_DIR ?? "dist");
const DATA_FILE = process.env.DATA_FILE ?? path.resolve(".data/rooms.json");
const ROOM_TTL_MS = Number(process.env.ROOM_TTL_H ?? 24) * 3600_000;

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

// ---------------- rooms ----------------

const manager = new RoomManager({
  regions: {
    germany: { engine: createEngine(makeContext("germany")), grid: regions.germany.grid },
    europe: { engine: createEngine(makeContext("europe")), grid: regions.europe.grid },
  },
});

if (DATA_FILE && fs.existsSync(DATA_FILE)) {
  try {
    manager.restore(JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as RoomsSnapshot);
    log(`restored ${manager.roomCount()} room(s) from ${DATA_FILE}`);
  } catch (e) {
    log("could not restore rooms:", (e as Error).message);
  }
}

function persist() {
  if (!DATA_FILE || !manager.dirty) return;
  manager.dirty = false;
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(manager.snapshot()));
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) {
    log("could not save rooms:", (e as Error).message);
  }
}
setInterval(persist, 2000).unref();
setInterval(() => {
  const n = manager.sweep(ROOM_TTL_MS);
  if (n) log(`removed ${n} idle room(s)`);
}, 10 * 60_000).unref();

// ---------------- static files ----------------

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function serveStatic(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" }).end(`ok ${manager.roomCount()} rooms`);
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405).end();
    return;
  }
  // resolve inside DIST_DIR only (no path traversal; note that "dist-server" also starts with "dist")
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = path.join(DIST_DIR, decoded);
  const rel = path.relative(DIST_DIR, file);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST_DIR, "index.html");
  if (!fs.existsSync(file)) {
    res.writeHead(500, { "content-type": "text/plain" }).end("Client not built. Run `npm run build` first.");
    return;
  }
  const ext = path.extname(file);
  const immutable = file.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(200, {
    "content-type": MIME[ext] ?? "application/octet-stream",
    "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
    "x-content-type-options": "nosniff",
  });
  if (req.method === "HEAD") res.end();
  else fs.createReadStream(file).pipe(res);
}

const server = http.createServer(serveStatic);

// ---------------- websockets ----------------

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });
const sockets = new Map<string, WebSocket>();
let nextId = 1;

function send(conn: string, msg: ServerMsg) {
  const ws = sockets.get(conn);
  if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

wss.on("connection", (ws) => {
  const conn = `c${nextId++}`;
  sockets.set(conn, ws);
  let alive = true;
  ws.on("pong", () => (alive = true));
  const heartbeat = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 30_000);

  // simple flood protection: max 40 messages per 5 seconds
  let budget = 40;
  const refill = setInterval(() => (budget = 40), 5000);

  ws.on("message", (data) => {
    if (--budget < 0) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(data));
    } catch {
      return send(conn, { t: "error", code: "invalid", message: "Invalid JSON." });
    }
    const msg = parseClientMsg(parsed);
    if (!msg) return send(conn, { t: "error", code: "invalid", message: "Invalid message." });
    try {
      for (const o of manager.handle(conn, msg)) send(o.conn, o.msg);
    } catch (e) {
      log("error while handling message:", e);
      send(conn, { t: "error", code: "invalid", message: "Server error." });
    }
  });

  ws.on("close", () => {
    clearInterval(heartbeat);
    clearInterval(refill);
    sockets.delete(conn);
    for (const o of manager.disconnect(conn)) send(o.conn, o.msg);
  });
});

server.listen(PORT, HOST, () => {
  log(`Finden Sie Minden? server on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT} (client: ${DIST_DIR}, rooms: ${DATA_FILE || "not persisted"})`);
});

function shutdown() {
  manager.dirty = true;
  persist();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
