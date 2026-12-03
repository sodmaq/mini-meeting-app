# Learning Report

## 1. What I knew about WebRTC at the start

Not much. I had heard the name and knew it was used for video calls in the browser, but I did not know how it worked. I had not built anything with it before this assessment.

## 2. Resources used

- The WebRTC site, https://webrtc.org/, which is where I learned the basic idea: browsers connect directly to each other, and a separate server is only needed to help them find each other.
- Claude (an AI assistant). It wrote the first version of the code from the assessment brief and explained parts of it when I asked. I describe how I used it in the README.

## 3. Most difficult problem

The hardest problem I actually hit was getting the server to run on my Windows computer. When I ran `npm run dev`, the server printed "Completed running 'src/server.js'. Waiting for file changes before restarting..." and then did nothing. It never started listening, and there was no error message.

A second problem was testing a network drop. I put Chrome DevTools offline for about ten seconds and then back online, and nothing changed. The call stayed connected, so I could not see the reconnect behavior.

## 4. How I investigated and resolved it

For the server: I looked at the code and the terminal output. The server only started if a check said the file was being run directly, and that check compared file paths in a way that does not work on Windows paths. So the server was built but never started. I fixed it by moving the server setup into its own file (`createServer.js`) so `server.js` simply starts it with no check. After that, `npm run dev` printed the "listening" message and the automated server tests still passed (26 of 26). I worked out the fix with Claude's help.

For the network test: I did not find a fix. My guess is that DevTools offline mode does not close a connection that is already open, so the app never saw a disconnect. I have not confirmed that. I wrote it up as "not conclusive" in `docs/TESTING.md`. The server side of reconnecting is covered by an automated test, but I have not seen it work in a browser.

What I understood by the end: the Socket.IO server only passes messages (offer, answer, ICE candidates) between the two people. The video and audio go directly between the browsers. The app shows "Connected" only when the WebRTC connection itself says it is connected, not just because both people are in the same room.

## 5. Scaling to 500 simultaneous participants

There are two different cases, and they need different answers.

**Case 1: 500 people online at once, in many two-person meetings.** The video goes straight between the two browsers, so my server is not carrying it. The server only helps people find each other. One server can probably handle that at first. To be safe I would run more than one copy of it, and use Redis (a shared store) so all the copies know which rooms exist. I would also add a TURN server. Some people are behind networks that block direct connections, and TURN relays their video for them.

**Case 2: 500 people in one meeting.** This does not work with my current design. Right now each person sends their video directly to the other person. In a meeting of 500, each person would have to send their video to 499 others at the same time, and no laptop or home internet can do that.

The usual fix is a media server, called an SFU (for example LiveKit or mediasoup). Each person sends their video once, to the server. The server then passes it on to everyone who needs it. Even then I would not show 500 videos on screen. I would show the person speaking and a few others.

I did not build any of this. It is only my plan.

## 6. Time spent

| Activity       | Hours |
| -------------- | ----- |
| Research       | 5     |
| Implementation | 10    |
| Debugging      | 6     |
| Testing        | 10    |
