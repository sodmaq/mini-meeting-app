// Single place to configure ICE servers. Add TURN here (or via env) later.
// The client fetches this list from GET /api/ice-servers, so TURN credentials
// never need to be compiled into frontend source.
export function getIceServers() {
  const servers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) {
    servers.push({
      urls: process.env.TURN_URL,
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
}
