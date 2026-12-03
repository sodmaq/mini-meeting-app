import { RoomError } from '../services/roomService.js';

const STATUS_BY_CODE = { INVALID_ROOM_ID: 400, ROOM_NOT_FOUND: 404, ROOM_FULL: 409 };

export function notFound(_req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof RoomError) {
    return res.status(STATUS_BY_CODE[err.code] ?? 400).json({ error: { code: err.code, message: err.message } });
  }
  console.error('[http] unexpected error:', err);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.' } });
}
