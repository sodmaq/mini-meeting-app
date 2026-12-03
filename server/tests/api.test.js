import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import { createMeetingServer } from "../src/createServer.js";

const server = createMeetingServer({
  rejoinGraceMs: 0,
  clientOrigins: ["http://localhost:5173"],
});
afterAll(() => server.close());

describe("HTTP API", () => {
  it("GET /health", async () => {
    const res = await request(server.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("creates a room, then reports its info", async () => {
    const created = await request(server.app).post("/api/rooms");
    expect(created.status).toBe(201);
    const info = await request(server.app).get(
      `/api/rooms/${created.body.roomId}`,
    );
    expect(info.status).toBe(200);
    expect(info.body).toMatchObject({ participantCount: 0, isFull: false });
  });

  it("400 for malformed IDs and 404 for unknown rooms", async () => {
    expect((await request(server.app).get("/api/rooms/not-valid")).status).toBe(
      400,
    );
    const missing = await request(server.app).get("/api/rooms/abc-defg-hij");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("ROOM_NOT_FOUND");
  });

  it("serves ICE servers from central config", async () => {
    const res = await request(server.app).get("/api/ice-servers");
    expect(res.body.iceServers[0].urls[0]).toMatch(/^stun:/);
  });

  it("only allows configured CORS origins", async () => {
    const ok = await request(server.app)
      .get("/health")
      .set("Origin", "http://localhost:5173");
    expect(ok.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
    const bad = await request(server.app)
      .get("/health")
      .set("Origin", "http://evil.example");
    expect(bad.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("unknown routes return JSON 404", async () => {
    const res = await request(server.app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
