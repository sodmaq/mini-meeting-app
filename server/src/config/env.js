const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

export const env = {
  port: toInt(process.env.PORT, 4000),
  // Comma-separated list of allowed browser origins. Never "*" in production.
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  // How long a disconnected participant keeps their seat so they can rejoin.
  rejoinGraceMs: toInt(process.env.REJOIN_GRACE_MS, 15000),
  // Rooms nobody ever joined are swept after this long.
  emptyRoomTtlMs: toInt(process.env.EMPTY_ROOM_TTL_MS, 10 * 60 * 1000),
};
