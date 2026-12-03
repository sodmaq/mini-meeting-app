import { env } from "./config/env.js";
import { createMeetingServer } from "./createServer.js";

const { httpServer } = createMeetingServer();

httpServer.on("error", (err) => {
  console.error(
    "Server error:",
    err.code === "EADDRINUSE" ? `Port ${env.port} is already in use.` : err,
  );
  process.exit(1);
});
httpServer.listen(env.port, () =>
  console.log(`MeetSpace server listening on http://localhost:${env.port}`),
);
