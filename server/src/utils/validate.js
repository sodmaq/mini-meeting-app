// Format: three lowercase groups, e.g. "abc-defg-hij".
export const ROOM_ID_PATTERN = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
export const MAX_NAME_LENGTH = 40;
export const MAX_SDP_LENGTH = 20000;
export const MAX_CANDIDATE_LENGTH = 2000;

export const isValidRoomId = (id) => typeof id === 'string' && ROOM_ID_PATTERN.test(id);

export function sanitizeName(name) {
  if (typeof name !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, MAX_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : null;
}

export function isValidSessionDescription(sdp, expectedType) {
  return (
    sdp !== null &&
    typeof sdp === 'object' &&
    sdp.type === expectedType &&
    typeof sdp.sdp === 'string' &&
    sdp.sdp.length > 0 &&
    sdp.sdp.length <= MAX_SDP_LENGTH
  );
}

// A null candidate is the end-of-candidates marker and is allowed.
export function isValidIceCandidate(candidate) {
  if (candidate === null) return true;
  return (
    typeof candidate === 'object' &&
    typeof candidate.candidate === 'string' &&
    candidate.candidate.length <= MAX_CANDIDATE_LENGTH &&
    (candidate.sdpMid == null || typeof candidate.sdpMid === 'string') &&
    (candidate.sdpMLineIndex == null || Number.isInteger(candidate.sdpMLineIndex))
  );
}

export function isValidMediaState(state) {
  return (
    state !== null &&
    typeof state === 'object' &&
    typeof state.audio === 'boolean' &&
    typeof state.video === 'boolean'
  );
}
