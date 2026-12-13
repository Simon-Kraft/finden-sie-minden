// Browser side of online multiplayer: one WebSocket to the game server, automatic
// reconnect + rejoin (the session token is kept in localStorage).

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameState, GridConfig, Tip } from "../engine/types";
import { regionOf, type RegionId } from "../config/regions";
import type { ClientMsg, ErrorCode, LobbyInfo, ServerMsg, StateMeta } from "./protocol";
import { PROTOCOL_VERSION } from "./protocol";

export type OnlineStatus = "idle" | "connecting" | "open" | "reconnecting";

export interface OnlineSession {
  code: string;
  token: string;
  playerId: string;
}

export interface OnlineGame {
  state: GameState;
  meta: StateMeta;
  grid: GridConfig;
  region: RegionId;
}

export interface OnlineApi {
  status: OnlineStatus;
  session: OnlineSession | null;
  lobby: LobbyInfo | null;
  game: OnlineGame | null;
  /** open tipping: unconfirmed stones of the current tipper (only for the current game state) */
  draft: { seq: number; playerId: string; tip: Partial<Tip> } | null;
  error: { code: ErrorCode | "connection" | "kicked"; message: string } | null;
  /** open a connection and create / join a room, or rejoin the stored session */
  connect(first: Extract<ClientMsg, { t: "create" | "join" | "rejoin" }>): void;
  send(msg: ClientMsg): void;
  leave(): void;
  clearError(): void;
}

const SESSION_KEY = "minden-finder:v1:online-session";

export function loadSession(): OnlineSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as OnlineSession) : null;
  } catch {
    return null;
  }
}

function storeSession(s: OnlineSession | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

/** ws(s)://<same host>/ws, or VITE_WS_URL when the client is hosted separately from the server */
export function wsUrl(): string {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_WS_URL;
  if (env) return env;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws`;
}

export function useOnline(): OnlineApi {
  const [status, setStatus] = useState<OnlineStatus>("idle");
  const [session, setSession] = useState<OnlineSession | null>(loadSession);
  const [lobby, setLobby] = useState<LobbyInfo | null>(null);
  const [game, setGame] = useState<OnlineGame | null>(null);
  const [draft, setDraft] = useState<OnlineApi["draft"]>(null);
  const [error, setError] = useState<OnlineApi["error"]>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef(session);
  const pendingFirst = useRef<ClientMsg | null>(null);
  const retry = useRef({ attempt: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, wanted: false });

  const updateSession = (s: OnlineSession | null) => {
    sessionRef.current = s;
    setSession(s);
    storeSession(s);
  };

  const onMessage = useCallback((msg: ServerMsg) => {
    switch (msg.t) {
      case "welcome":
        updateSession({ code: msg.code, token: msg.token, playerId: msg.playerId });
        setError(null);
        break;
      case "lobby":
        setLobby(msg.lobby);
        break;
      case "state":
        setGame({ state: msg.state, meta: msg.meta, grid: msg.grid, region: regionOf(msg.region) });
        setDraft((d) => (d && d.seq === msg.meta.seq ? d : null));
        break;
      case "draft":
        setDraft({ seq: msg.seq, playerId: msg.playerId, tip: msg.tip });
        break;
      case "noState":
        setGame(null);
        break;
      case "kicked":
        retry.current.wanted = false;
        updateSession(null);
        setLobby(null);
        setGame(null);
        setError({ code: "kicked", message: "kicked" });
        wsRef.current?.close();
        break;
      case "error":
        if (msg.code === "stale") break; // double click / someone else was faster – a fresh state follows
        if ((msg.code === "bad_token" || msg.code === "room_not_found") && sessionRef.current) {
          // the stored room does not exist any more
          updateSession(null);
          setLobby(null);
          setGame(null);
        }
        setError({ code: msg.code, message: msg.message });
        break;
      case "pong":
        break;
    }
  }, []);

  const open = useCallback(() => {
    clearTimeout(retry.current.timer);
    const ws = new WebSocket(wsUrl());
    wsRef.current = ws;
    setStatus((s) => (s === "open" || s === "reconnecting" ? "reconnecting" : "connecting"));
    ws.onopen = () => {
      retry.current.attempt = 0;
      setStatus("open");
      const s = sessionRef.current;
      const first = pendingFirst.current ?? (s ? ({ t: "rejoin", code: s.code, token: s.token, v: PROTOCOL_VERSION } as ClientMsg) : null);
      pendingFirst.current = null;
      if (first) ws.send(JSON.stringify(first));
    };
    ws.onmessage = (ev) => {
      try {
        onMessage(JSON.parse(String(ev.data)) as ServerMsg);
      } catch {
        /* ignore malformed */
      }
    };
    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      if (!retry.current.wanted) {
        setStatus("idle");
        return;
      }
      setStatus("reconnecting");
      const delay = Math.min(10_000, 800 * 2 ** retry.current.attempt++);
      retry.current.timer = setTimeout(open, delay);
      if (retry.current.attempt === 4) setError({ code: "connection", message: "connection" });
    };
  }, [onMessage]);

  // keep-alive (some hosts close idle WebSockets after ~60 s)
  useEffect(() => {
    const t = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify({ t: "ping" }));
    }, 25_000);
    return () => clearInterval(t);
  }, []);

  useEffect(
    () => () => {
      retry.current.wanted = false;
      clearTimeout(retry.current.timer);
      wsRef.current?.close();
    },
    [],
  );

  const connect = useCallback<OnlineApi["connect"]>(
    (first) => {
      retry.current.wanted = true;
      setError(null);
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(first));
      else {
        pendingFirst.current = first;
        if (!ws || ws.readyState !== WebSocket.CONNECTING) open();
      }
    },
    [open],
  );

  const send = useCallback((msg: ClientMsg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }, []);

  const leave = useCallback(() => {
    send({ t: "leave" });
    retry.current.wanted = false;
    updateSession(null);
    setLobby(null);
    setGame(null);
    setTimeout(() => wsRef.current?.close(), 50);
  }, [send]);

  return { status, session, lobby, game, draft, error, connect, send, leave, clearError: () => setError(null) };
}
