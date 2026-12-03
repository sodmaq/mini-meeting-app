import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { io as connect } from "socket.io-client";
import { createMeetingServer } from "../src/createServer.js";

let server;
let url;
const clients = [];

beforeAll(async () => {
  server = createMeetingServer({ rejoinGraceMs: 0 });
  await new Promise((r) => server.httpServer.listen(0, r));
  url = `http://localhost:${server.httpServer.address().port}`;
});
afterEach(() => {
  clients.splice(0).forEach((c) => c.close());
});
afterAll(async () => {
  server.close();
  await new Promise((r) => server.httpServer.close(r));
});

const client = async () => {
  const s = connect(url, { transports: ["websocket"], reconnection: false });
  clients.push(s);
  await new Promise((r) => s.on("connect", r));
  return s;
};
const emit = (s, event, payload) =>
  new Promise((r) => s.emit(event, payload, r));
const once = (s, event, ms = 1000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(new Error(`timeout waiting for ${event}`)),
      ms,
    );
    s.once(event, (p) => {
      clearTimeout(t);
      resolve(p);
    });
  });
const silent = (s, event, ms = 200) =>
  new Promise((resolve, reject) => {
    s.once(event, () => reject(new Error(`unexpected ${event}`)));
    setTimeout(resolve, ms);
  });
const newRoom = async () => (await emit(await client(), "create-room")).roomId;
const SDP = { type: "offer", sdp: "v=0\r\n" };

describe("Socket.IO signaling", () => {
  it("create-room emits room-created and acks", async () => {
    const s = await client();
    const created = once(s, "room-created");
    const ack = await emit(s, "create-room");
    expect(ack.ok).toBe(true);
    expect((await created).roomId).toBe(ack.roomId);
  });

  it("join-room notifies the existing participant, who should start the offer", async () => {
    const roomId = await newRoom();
    const a = await client();
    const b = await client();
    expect(
      (await emit(a, "join-room", { roomId, name: "Ada" })).peer,
    ).toBeNull();
    const joined = once(a, "participant-joined");
    const bAck = await emit(b, "join-room", { roomId, name: "Grace" });
    expect(bAck.peer.name).toBe("Ada");
    expect((await joined).participant.name).toBe("Grace");
  });

  it("rejects a third participant with room-full", async () => {
    const roomId = await newRoom();
    for (const n of ["A", "B"])
      await emit(await client(), "join-room", { roomId, name: n });
    const c = await client();
    const full = once(c, "room-full");
    const ack = await emit(c, "join-room", { roomId, name: "C" });
    expect(ack.ok).toBe(false);
    expect(ack.error.code).toBe("ROOM_FULL");
    expect((await full).code).toBe("ROOM_FULL");
  });

  it("rejects invalid and nonexistent rooms", async () => {
    const c = await client();
    expect(
      (await emit(c, "join-room", { roomId: "x", name: "A" })).error.code,
    ).toBe("INVALID_ROOM_ID");
    expect(
      (await emit(c, "join-room", { roomId: "abc-defg-hij", name: "A" })).error
        .code,
    ).toBe("ROOM_NOT_FOUND");
    expect((await emit(c, "join-room", null)).ok).toBe(false);
  });

  it("relays offer/answer/ice only to the peer, with a server-set sender", async () => {
    const roomId = await newRoom();
    const a = await client();
    const b = await client();
    const aAck = await emit(a, "join-room", { roomId, name: "A" });
    await emit(b, "join-room", { roomId, name: "B" });
    const gotOffer = once(b, "offer");
    await emit(a, "offer", { sdp: SDP, from: "spoofed" });
    const msg = await gotOffer;
    expect(msg.from).toBe(aAck.self.id); // spoofed value overwritten
    const gotIce = once(a, "ice-candidate");
    await emit(b, "ice-candidate", {
      candidate: {
        candidate: "candidate:1 1 udp 1 1.1.1.1 1 typ host",
        sdpMid: "0",
        sdpMLineIndex: 0,
      },
    });
    expect((await gotIce).candidate.sdpMid).toBe("0");
  });

  it("never leaks signaling to another room", async () => {
    const r1 = await newRoom();
    const r2 = await newRoom();
    const a = await client();
    const b = await client();
    const outsider = await client();
    await emit(a, "join-room", { roomId: r1, name: "A" });
    await emit(b, "join-room", { roomId: r1, name: "B" });
    await emit(outsider, "join-room", { roomId: r2, name: "O" });
    const leak = silent(outsider, "offer");
    await emit(a, "offer", { sdp: SDP, roomId: r2, to: outsider.id }); // client-supplied routing is ignored
    await leak;
  });

  it("refuses signaling from sockets that have not joined a room", async () => {
    const roomId = await newRoom();
    const a = await client();
    const stranger = await client();
    await emit(a, "join-room", { roomId, name: "A" });
    const ack = await emit(stranger, "offer", { sdp: SDP });
    expect(ack.error.code).toBe("NOT_IN_ROOM");
  });

  it("rejects malformed signaling payloads", async () => {
    const roomId = await newRoom();
    const a = await client();
    const b = await client();
    await emit(a, "join-room", { roomId, name: "A" });
    await emit(b, "join-room", { roomId, name: "B" });
    for (const [event, payload] of [
      ["offer", { sdp: { type: "answer", sdp: "x" } }],
      ["offer", { sdp: "string" }],
      ["answer", { sdp: { type: "answer", sdp: "x".repeat(30000) } }],
      ["ice-candidate", { candidate: { candidate: 42 } }],
      ["media-state", { audio: "yes", video: true }],
      ["offer", undefined],
    ]) {
      expect((await emit(a, event, payload)).error.code).toBe(
        "INVALID_PAYLOAD",
      );
    }
  });

  it("removes a participant on disconnect and notifies the peer", async () => {
    const roomId = await newRoom();
    const a = await client();
    const b = await client();
    await emit(a, "join-room", { roomId, name: "A" });
    await emit(b, "join-room", { roomId, name: "B" });
    const left = once(b, "participant-left");
    a.close();
    expect((await left).participant.name).toBe("A");
    expect(server.roomService.getRoomInfo(roomId).participantCount).toBe(1);
  });

  it("leave-room frees the seat so a new participant can join", async () => {
    const roomId = await newRoom();
    const a = await client();
    const b = await client();
    await emit(a, "join-room", { roomId, name: "A" });
    await emit(b, "join-room", { roomId, name: "B" });
    const left = once(b, "participant-left");
    await emit(a, "leave-room");
    await left;
    const c = await client();
    expect((await emit(c, "join-room", { roomId, name: "C" })).ok).toBe(true);
  });
});

describe("Rejoin after a network drop", () => {
  it("lets the same participant reclaim their seat with the rejoin token, and the peer renegotiates", async () => {
    const graceServer = createMeetingServer({ rejoinGraceMs: 2000 });
    await new Promise((r) => graceServer.httpServer.listen(0, r));
    const gurl = `http://localhost:${graceServer.httpServer.address().port}`;
    const mk = async () => {
      const s = connect(gurl, {
        transports: ["websocket"],
        reconnection: false,
      });
      clients.push(s);
      await new Promise((r) => s.on("connect", r));
      return s;
    };
    const { roomId } = await emit(await mk(), "create-room");
    const a = await mk();
    const b = await mk();
    const aAck = await emit(a, "join-room", { roomId, name: "A" });
    await emit(b, "join-room", { roomId, name: "B" });
    const left = once(b, "participant-left");
    a.close();
    await left;
    const rejoinedEvt = once(b, "participant-joined");
    const a2 = await mk();
    const ack = await emit(a2, "join-room", {
      roomId,
      name: "A",
      rejoinToken: aAck.rejoinToken,
    });
    expect(ack.rejoined).toBe(true);
    expect(ack.self.id).toBe(aAck.self.id);
    expect((await rejoinedEvt).rejoined).toBe(true);
    graceServer.close();
    await new Promise((r) => graceServer.httpServer.close(r));
  });
});
