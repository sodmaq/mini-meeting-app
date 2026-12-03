export const ROOM_ID_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

/** Accepts a bare ID or a full invitation link and returns a normalised ID (or null). */
export function parseRoomId(input) {
  if (typeof input !== 'string') return null;
  const candidate = input.trim().toLowerCase().split('/').filter(Boolean).pop() ?? '';
  return ROOM_ID_PATTERN.test(candidate) ? candidate : null;
}

export const inviteLink = (roomId) => `${window.location.origin}/room/${roomId}`;
