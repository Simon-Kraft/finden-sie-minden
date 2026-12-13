import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // the bundled Natural Earth map data (~330 KB) makes the main chunk larger than Vite's default limit
  build: { chunkSizeWarningLimit: 1000 },
  // development: forward the online multiplayer WebSocket to the game server (npm run dev:server)
  server: {
    proxy: {
      // WS_PROXY: a game server on another port (e.g. a test server next to a running one)
      "/ws": { target: process.env.WS_PROXY ?? "ws://localhost:8787", ws: true },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "scripts/**/*.test.ts"],
  },
});
