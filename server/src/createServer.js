import http from "node:http";
import { Server } from "socket.io";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { createRoomService } from "./services/roomService.js";
import { registerSignaling } from "./socket/signaling.js";

/** Builds the full server without listening, so tests can bind an ephemeral port. */
export function createMeetingServer(overrides = {}) {
  const config = { ...env, ...overrides };
  const roomService = createRoomService({
    rejoinGraceMs: config.rejoinGraceMs,
    emptyRoomTtlMs: config.emptyRoomTtlMs,
  });
  const app = createApp({ roomService, clientOrigins: config.clientOrigins });
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigins, methods: ["GET", "POST"] },
    maxHttpBufferSize: 64 * 1024, // signaling messages are tiny; cap abuse
  });
  registerSignaling(io, roomService);
  const sweeper = setInterval(() => roomService.sweepEmptyRooms(), 60000);
  sweeper.unref();
  return {
    app,
    httpServer,
    io,
    roomService,
    close: () => {
      clearInterval(sweeper);
      io.close();
    },
  };
}
