# Testing

Screenshots and test logs are in `docs/evidence/`.

## Automated tests

| Suite                                    | Command                 | Result              |
| ---------------------------------------- | ----------------------- | ------------------- |
| Server (room logic, HTTP API, signaling) | `cd server && npm test` | 26 passed, 0 failed |
| Client (helpers, camera hook, controls)  | `cd client && npm test` | 10 passed, 0 failed |

Logs: `docs/evidence/server-tests.txt`, `docs/evidence/client-tests.txt`.
The Playwright spec in `client/e2e/` was written but I did not run it, so I make no claim about it.

## Manual test cases (two browsers, same machine)

### TC-1 Two people join and the call connects

- **Steps:** Created a meeting in one browser and copied the invite link. Opened it in a second browser, entered a name and allowed camera and microphone.
- **Expected:** First browser shows "Waiting for participant", then both show "Connected" with video.
- **Actual:** As expected. Evidence: `m1-host-waiting.png`, `m1-connected-both.png`.
- **Status:** Pass

### TC-2 Camera off

- **Steps:** Turned the camera off in one browser and looked at the other.
- **Expected:** The other side shows an avatar instead of an empty video.
- **Actual:** Avatar with initials shown. Evidence: `m2-camera-off.png`.
- **Status:** Pass

### TC-3 Leave and rejoin (failure/recovery scenario)

- **Steps:** The guest clicked Leave. Checked the host's screen. The guest then opened the invite link again and rejoined.
- **Expected:** Host goes back to "Waiting for participant". The guest can rejoin the same room and the call reconnects.
- **Actual:** As expected. Evidence: `m3-after-leave.png`, `m3-rejoined.png`.
- **Status:** Pass

### TC-4 Camera and microphone permission denied (failure scenario)

- **Steps:** Blocked camera and microphone for the site in the browser, then opened a meeting.
- **Expected:** A clear message and a way to try again, with no crash.
- **Actual:** Error panel with a "Try again" button. Evidence: `m5-permission-denied.png`.
- **Status:** Pass

### TC-5 Third person tries to join a full room (failure scenario)

- **Steps:** With two people connected, opened the invite link in a third window.
- **Expected:** A "meeting is full" message, and the existing call is not affected.
- **Actual:** As expected. Evidence: `m6-room-full.png`.
- **Status:** Pass

### TC-6 Temporary network loss (not conclusive)

- **Steps:** In Chrome DevTools, set Network to Offline for about 10 seconds, then back to Online.
- **Expected:** Status changes to Reconnecting and then returns to Connected.
- **Actual:** Nothing happened. The status stayed Connected and the call carried on.
- **Status:** Not conclusive. My guess is that DevTools offline mode doesn't close a WebSocket that is already open, so the app never saw a real disconnect. I have not confirmed this. The reconnect path is covered on the server side by an automated test (rejoin with token after a drop) but I have not seen it work in a browser.

### TC-7 Different networks / TURN

- **Status:** Not run. Everything was tested on one machine, so there was no NAT between the two sessions.

## What I changed during testing

- The server first failed to start on Windows because of how it checked whether `server.js` was the entry file. I moved the server setup into `createServer.js` so `server.js` just starts it.

## Remaining limitations

- The reconnect-after-network-loss flow has not been seen working in a browser (TC-6).
- No testing across different networks, so no evidence about connections needing a TURN server.
- After a page refresh, a participant gets a new session. The old seat is held for 15 seconds, so rejoining right away can show "meeting is full" until it expires.
- Meetings are kept in server memory, so restarting the server ends all of them.
