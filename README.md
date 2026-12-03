# MeetSpace — Mini Real-Time Meeting Application

A two-person video meeting app built on native WebRTC (`RTCPeerConnection`), with Socket.IO used only for signaling. No third-party video SDKs, no database.

> **Verification status (read this first).** The backend (room logic, HTTP API, Socket.IO signaling) has automated tests that were executed and pass. The client builds and its unit/component tests pass. **A live camera-to-camera call between two real browsers has not been verified yet**, because the authoring environment had no browser or camera. Follow [How to test with two browser sessions](#how-to-test-with-two-browser-sessions) and record results in `docs/TESTING.md` before relying on it.

## Features
- Create a meeting (unique ID like `abc-defg-hij`) or join by ID / invite link, with validation *before* connecting.
- Live audio/video between two browsers; hard limit of two participants with a clear "meeting is full" screen.
- Mic and camera toggles that change the real `MediaStreamTrack.enabled`; the peer sees an avatar when your camera is off.
- Copy invite link, participant names, responsive dark UI (side by side on desktop, stacked on mobile).
- Connection states driven by the real `RTCPeerConnection.connectionState`: Connecting, Waiting for participant, Connected, Disconnected, Reconnecting, Failed.
- Recovery: ICE restart, Socket.IO reconnect with seat-preserving rejoin, manual "Reconnect".
- Graceful handling of permission denied / no device / device busy, with audio-only or video-only fallback.

## Technology
React 18 + Vite + Tailwind CSS v4 + React Router + Lucide (client); Node 20+ / Express / Socket.IO (server, ES modules); Vitest, React Testing Library, Supertest, Playwright (spec provided).

## Project layout
```
client/src/{components,pages,hooks,services,context,utils}   server/src/{config,controllers,services,socket,middleware,utils}
client/e2e/meeting.spec.js   server/tests/   docs/
```
Key files: `client/src/hooks/useWebRTC.js` (all WebRTC logic), `client/src/hooks/useLocalMedia.js`, `server/src/services/roomService.js` (pure room logic, no sockets), `server/src/socket/signaling.js` (thin event layer).

## Architecture
```
Browser A ──┐  Socket.IO (signaling only: offer/answer/ICE/media-state)  ┌── Browser B
            ├──────────────────────► Express + Socket.IO ◄──────────────┤
            │                          roomService (in-memory Map)       │
            └────────────── WebRTC media (SRTP, peer-to-peer) ───────────┘
                         STUN (TURN can be added in config)
```
Media never touches the server. The server only relays small signaling messages between the two seats of one room.

## How WebRTC works here
1. Each client calls `getUserMedia` **before** joining, so it is ready to answer the moment a peer appears (avoids the "peer joined before I was ready" race).
2. The participant already in the room (the **caller**) receives `participant-joined`, creates an `RTCPeerConnection`, adds its tracks, and sends an `offer`. The later joiner (the **callee**) only answers. Fixed roles prevent offer/answer glare.
3. ICE candidates are relayed as they are found. A candidate that arrives before the remote description is set is **queued and flushed** after `setRemoteDescription`.
4. `ontrack` provides the remote stream. "Connected" is shown only when `connectionState === 'connected'`; joining a Socket.IO room never implies that.
5. ICE servers come from `GET /api/ice-servers` (central config in `server/src/config/iceServers.js`, TURN via env vars).

## Signaling protocol
| Event | Direction | Notes |
|---|---|---|
| `create-room` / `room-created` | C→S / S→C | Also available as `POST /api/rooms` (used by the UI) |
| `join-room` {roomId,name,rejoinToken?} | C→S | Ack `{ok,self,peer,rejoinToken}`; also emits `room-joined` |
| `participant-joined` / `participant-left` | S→C | To the *other* participant only |
| `offer`, `answer`, `ice-candidate`, `media-state` | C→S→peer | Server derives the recipient from the sender's own room membership and stamps `from`; client-supplied room/target fields are ignored |
| `room-full`, `signaling-error` | S→C | Codes: `ROOM_FULL`, `ROOM_NOT_FOUND`, `INVALID_ROOM_ID`, `INVALID_NAME`, `NOT_IN_ROOM`, `INVALID_PAYLOAD` |
| `leave-room` | C→S | Frees the seat immediately |

## Reliability and recovery
- **ICE restart:** if the connection goes `disconnected` (3 s grace) or `failed`, the caller sends a new offer with `iceRestart: true` on the *same* peer connection (up to 3 attempts), then shows **Failed** with a Reconnect button.
- **Socket drop:** the server keeps the dropped participant's seat for `REJOIN_GRACE_MS` (default 15 s). On Socket.IO reconnect the client sends its private `rejoinToken` and reclaims the seat; the peer is told to renegotiate. A stranger cannot steal the held seat. The peer connection is always closed before being recreated, so no duplicates.
- **Cleanup:** leaving or unmounting stops every track, closes the peer connection, detaches handlers, emits `leave-room`, removes all socket listeners and disconnects. Late async results (e.g. `getUserMedia` resolving after unmount) are discarded and their tracks stopped.

## Install and run
Requires Node 20+.
```bash
cd server && npm install && cp .env.example .env && npm run dev     # http://localhost:4000
cd client && npm install && cp .env.example .env && npm run dev     # http://localhost:5173
```
Environment variables — server: `PORT`, `CLIENT_ORIGIN` (comma-separated allowed origins), `REJOIN_GRACE_MS`, `EMPTY_ROOM_TTL_MS`, optional `TURN_URL`/`TURN_USERNAME`/`TURN_CREDENTIAL`. Client: `VITE_SERVER_URL`. `.env` files are git-ignored; `.env.example` files contain no secrets.

## How to test with two browser sessions
1. Start server and client. Open `http://localhost:5173` in Chrome.
2. Enter a name, click **Create meeting**, allow camera/mic. Status should read *Waiting for participant*.
3. Click **Copy invite link**. Open it in a different browser (or an incognito window / a phone on the same network that can reach your machine — note camera access off-localhost needs HTTPS).
4. Enter a name, allow camera/mic. Both sides should reach **Connected** and show each other's video.
5. Try: mute, camera off (peer shows avatar), a third window (should say the meeting is full), Leave (peer returns to *Waiting*), and recovery: toggle airplane mode / DevTools → Network → Offline for ~5 s on one side and back online.

## Automated tests
```bash
cd server && npm test            # Vitest + Supertest + real Socket.IO clients (26 tests)
cd client && npm test            # Vitest + React Testing Library (10 tests)
cd client && npx playwright install chromium && npm run test:e2e   # browser journey with fake media
```
See `docs/TESTING.md` for what was executed and what is still pending.

## Known limitations
- State is in server memory: a server restart ends all meetings; one server instance only.
- STUN only by default: peers behind symmetric NATs/strict firewalls need a TURN server (configurable, not provisioned).
- Room IDs are the only access control (unguessable but not authenticated); no passwords or lobby.
- A brief socket drop on one side makes the peer renegotiate even if the media path would have survived (simplicity over cleverness).
- Disabled camera sends black frames rather than removing the track; the peer is informed via `media-state` and shows an avatar.
- No Playwright run, no cross-browser/mobile-device verification yet (see verification status).

## Future improvements
TURN deployment, authenticated rooms, screen sharing, in-call chat, stats overlay (`getStats`), TypeScript, structured logging/metrics.

## Scaling to 500 simultaneous participants (proposal, not implemented)
**Two different goals:** (a) 500 concurrent *users* spread over many two-person meetings, and (b) 500 participants in *one* meeting. They need different designs.

**Why P2P mesh fails:** every participant uploads a separate encoded stream to every other one. With *n* people that is *n−1* uploads and downloads per client and *n(n−1)/2* connections overall; at 500 that is ~125,000 connections and impossible uplink and CPU on every device. Mesh is practical only to ~4–6 people.

**(a) 500 concurrent users in 2-person rooms** is mostly a signaling problem: it fits one Node instance, but for availability and growth: run N stateless signaling instances behind a load balancer with sticky sessions (or WebSocket-only transport), use the Socket.IO Redis adapter so `io.to(socketId)` reaches sockets on other nodes, and move the room map into Redis (hashes with TTL, atomic seat counting via Lua/`WATCH`) so any node can enforce the 2-seat rule. Deploy TURN (coturn, UDP 3478/TLS 5349 + relay port range, short-lived HMAC credentials from the server) since roughly 10–20% of real-world sessions need relay; scale TURN horizontally behind DNS/anycast and budget bandwidth.

**(b) 500 in one meeting** requires an **SFU** (LiveKit or mediasoup): each client sends one upstream (with simulcast/SVC layers) to the SFU, which selectively forwards layers to subscribers. Even then, 500 *rendered* videos is not realistic: use "speaker + N visible tiles" with last-N/active-speaker selection, so most participants are audio-only or subscribe to few streams; large rooms are often split into presenters and viewers (webinar mode), possibly with cascaded SFUs across regions. Media servers are CPU/bandwidth-bound: size by streams forwarded (not users), pin a room to one node (or cascade nodes), autoscale on forwarded-bitrate/CPU, and apply admission control. LiveKit gives rooms, auth tokens, egress and multi-node routing out of the box (Redis-coordinated); mediasoup gives maximum control but you build room/node orchestration yourself.

**Cross-cutting:** load balancing (L4 for UDP media, sticky L7 for signaling), health checks and graceful drain, **observability** (per-call connection success rate, ICE failure/TURN-usage ratio, RTT/jitter/packet loss from `getStats` reported to a metrics backend such as Prometheus/Grafana, centralized logs, tracing across signaling and SFU), rate limiting and abuse controls, and a **database** (Postgres) only when persistence is needed: users, scheduled meetings, access control, audit/usage records — never media.
