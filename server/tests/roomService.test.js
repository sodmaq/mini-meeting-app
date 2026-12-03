import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRoomService, RoomError } from '../src/services/roomService.js';
import { isValidRoomId } from '../src/utils/validate.js';

const codeOf = (fn) => { try { fn(); } catch (e) { return e instanceof RoomError ? e.code : `other:${e.message}`; } return null; };

describe('roomService', () => {
  afterEach(() => vi.useRealTimers());

  it('creates rooms with valid, unique IDs', () => {
    const svc = createRoomService();
    const ids = new Set(Array.from({ length: 200 }, () => svc.createRoom().roomId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(isValidRoomId(id)).toBe(true);
  });

  it('joins an existing room and reports the existing peer', () => {
    const svc = createRoomService();
    const { roomId } = svc.createRoom();
    const a = svc.joinRoom({ roomId, name: 'Ada', socketId: 's1' });
    expect(a.peer).toBeNull();
    const b = svc.joinRoom({ roomId, name: 'Grace', socketId: 's2' });
    expect(b.peer.name).toBe('Ada');
    expect(svc.getRoomInfo(roomId)).toMatchObject({ participantCount: 2, isFull: true });
  });

  it('rejects a third participant with ROOM_FULL', () => {
    const svc = createRoomService();
    const { roomId } = svc.createRoom();
    svc.joinRoom({ roomId, name: 'A', socketId: 's1' });
    svc.joinRoom({ roomId, name: 'B', socketId: 's2' });
    expect(codeOf(() => svc.joinRoom({ roomId, name: 'C', socketId: 's3' }))).toBe('ROOM_FULL');
  });

  it('handles invalid and nonexistent rooms, bad names and duplicate joins', () => {
    const svc = createRoomService();
    expect(codeOf(() => svc.joinRoom({ roomId: '../etc', name: 'A', socketId: 's1' }))).toBe('INVALID_ROOM_ID');
    expect(codeOf(() => svc.joinRoom({ roomId: undefined, name: 'A', socketId: 's1' }))).toBe('INVALID_ROOM_ID');
    expect(codeOf(() => svc.joinRoom({ roomId: 'abc-defg-hij', name: 'A', socketId: 's1' }))).toBe('ROOM_NOT_FOUND');
    const { roomId } = svc.createRoom();
    expect(codeOf(() => svc.joinRoom({ roomId, name: '   ', socketId: 's1' }))).toBe('INVALID_NAME');
    svc.joinRoom({ roomId, name: 'A', socketId: 's1' });
    expect(codeOf(() => svc.joinRoom({ roomId, name: 'A', socketId: 's1' }))).toBe('ALREADY_IN_ROOM');
  });

  it('removes participants on disconnect and deletes empty rooms', () => {
    const svc = createRoomService({ rejoinGraceMs: 0 });
    const { roomId } = svc.createRoom();
    svc.joinRoom({ roomId, name: 'A', socketId: 's1' });
    svc.joinRoom({ roomId, name: 'B', socketId: 's2' });
    const res = svc.disconnect('s1');
    expect(res.participant.name).toBe('A');
    expect(res.peer.name).toBe('B');
    expect(svc.getRoomInfo(roomId).participantCount).toBe(1);
    svc.disconnect('s2');
    expect(codeOf(() => svc.getRoomInfo(roomId))).toBe('ROOM_NOT_FOUND');
  });

  it('keeps a seat during the grace period and lets the owner rejoin with the token', () => {
    vi.useFakeTimers();
    const svc = createRoomService({ rejoinGraceMs: 5000 });
    const { roomId } = svc.createRoom();
    const a = svc.joinRoom({ roomId, name: 'A', socketId: 's1' });
    svc.joinRoom({ roomId, name: 'B', socketId: 's2' });
    svc.disconnect('s1');
    // Seat is still held: a stranger cannot take it.
    expect(codeOf(() => svc.joinRoom({ roomId, name: 'X', socketId: 's9' }))).toBe('ROOM_FULL');
    const back = svc.joinRoom({ roomId, name: 'A', socketId: 's3', rejoinToken: a.participant.rejoinToken });
    expect(back.rejoined).toBe(true);
    expect(back.participant.id).toBe(a.participant.id);
    vi.advanceTimersByTime(10000);
    expect(svc.getRoomInfo(roomId).participantCount).toBe(2);
  });

  it('frees the seat once the grace period expires', () => {
    vi.useFakeTimers();
    const svc = createRoomService({ rejoinGraceMs: 5000 });
    const { roomId } = svc.createRoom();
    svc.joinRoom({ roomId, name: 'A', socketId: 's1' });
    svc.joinRoom({ roomId, name: 'B', socketId: 's2' });
    svc.disconnect('s1');
    vi.advanceTimersByTime(5001);
    expect(svc.getRoomInfo(roomId).participantCount).toBe(1);
  });

  it('resolvePeer only returns the sender\'s own room peer', () => {
    const svc = createRoomService();
    const r1 = svc.createRoom().roomId;
    const r2 = svc.createRoom().roomId;
    svc.joinRoom({ roomId: r1, name: 'A', socketId: 'a1' });
    svc.joinRoom({ roomId: r1, name: 'B', socketId: 'a2' });
    svc.joinRoom({ roomId: r2, name: 'C', socketId: 'b1' });
    expect(svc.resolvePeer('a1').peerSocketId).toBe('a2');
    expect(svc.resolvePeer('b1').peerSocketId).toBeNull();
    expect(svc.resolvePeer('stranger')).toBeNull();
  });

  it('sweeps stale rooms nobody joined', () => {
    let t = 0;
    const svc = createRoomService({ emptyRoomTtlMs: 1000, now: () => t });
    svc.createRoom();
    t = 500; expect(svc.sweepEmptyRooms()).toBe(0);
    t = 1500; expect(svc.sweepEmptyRooms()).toBe(1);
    expect(svc.roomCount()).toBe(0);
  });
});
