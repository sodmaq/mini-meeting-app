import { describe, it, expect } from 'vitest';
import { parseRoomId } from '../utils/roomId.js';
import { describeMediaError } from '../utils/mediaErrors.js';
import { STATUS, statusFromPeerState } from '../services/connectionStatus.js';

describe('parseRoomId', () => {
  it('accepts ids and invite links', () => {
    expect(parseRoomId('abc-defg-hij')).toBe('abc-defg-hij');
    expect(parseRoomId('  ABC-DEFG-HIJ ')).toBe('abc-defg-hij');
    expect(parseRoomId('http://localhost:5173/room/abc-defg-hij')).toBe('abc-defg-hij');
  });
  it('rejects malformed input', () => {
    for (const bad of ['', 'abc', 'abc-defg', '../..', 'abc-defg-hij-k', null, undefined, 42]) expect(parseRoomId(bad)).toBeNull();
  });
});

describe('describeMediaError', () => {
  it('maps browser errors to actionable messages', () => {
    expect(describeMediaError({ name: 'NotAllowedError' })).toMatch(/blocked/i);
    expect(describeMediaError({ name: 'NotFoundError' })).toMatch(/no camera or microphone/i);
    expect(describeMediaError({ name: 'NotReadableError' })).toMatch(/in use/i);
    expect(describeMediaError(new Error('x'))).toMatch(/could not access/i);
  });
});

describe('statusFromPeerState', () => {
  it('lets the WebRTC state decide connection status', () => {
    expect(statusFromPeerState('connected')).toBe(STATUS.CONNECTED);
    expect(statusFromPeerState('disconnected')).toBe(STATUS.RECONNECTING);
    expect(statusFromPeerState('failed')).toBe(STATUS.FAILED);
    expect(statusFromPeerState('closed')).toBeNull();
  });
});
