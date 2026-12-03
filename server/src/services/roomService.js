import { randomUUID } from 'node:crypto';
import { generateRoomId } from '../utils/roomId.js';
import { isValidRoomId, sanitizeName } from '../utils/validate.js';

export const MAX_PARTICIPANTS = 2;

export class RoomError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RoomError';
    this.code = code;
  }
}

/**
 * In-memory room store. Knows nothing about Socket.IO or HTTP.
 *
 * Room       : { id, createdAt, participants: Map<participantId, Participant> }
 * Participant: { id, name, socketId|null, rejoinToken, removalTimer }
 *
 * A participant whose socket dropped keeps their seat for `rejoinGraceMs`
 * (socketId === null) so they can rejoin with their private rejoinToken.
 */
export function createRoomService({ rejoinGraceMs = 0, emptyRoomTtlMs = 600000, now = () => Date.now() } = {}) {
  const rooms = new Map();
  const socketIndex = new Map(); // socketId -> { roomId, participantId }

  const publicView = (p) => ({ id: p.id, name: p.name });
  const peerOf = (room, participantId) => [...room.participants.values()].find((p) => p.id !== participantId) ?? null;

  function createRoom() {
    let id = generateRoomId();
    while (rooms.has(id)) id = generateRoomId();
    rooms.set(id, { id, createdAt: now(), participants: new Map() });
    return { roomId: id };
  }

  function getRoom(roomId) {
    if (!isValidRoomId(roomId)) throw new RoomError('INVALID_ROOM_ID', 'That meeting ID is not valid.');
    const room = rooms.get(roomId);
    if (!room) throw new RoomError('ROOM_NOT_FOUND', 'This meeting does not exist or has ended.');
    return room;
  }

  function getRoomInfo(roomId) {
    const room = getRoom(roomId);
    return { roomId: room.id, participantCount: room.participants.size, isFull: room.participants.size >= MAX_PARTICIPANTS };
  }

  function joinRoom({ roomId, name, socketId, rejoinToken }) {
    const room = getRoom(roomId);
    const displayName = sanitizeName(name);
    if (!displayName) throw new RoomError('INVALID_NAME', 'Enter a display name to join.');
    if (socketIndex.has(socketId)) throw new RoomError('ALREADY_IN_ROOM', 'You are already in a meeting.');

    // Rejoin: the private token proves this is the same participant, so reclaim the seat.
    if (typeof rejoinToken === 'string') {
      const existing = [...room.participants.values()].find((p) => p.rejoinToken === rejoinToken);
      if (existing) {
        clearTimeout(existing.removalTimer);
        if (existing.socketId) socketIndex.delete(existing.socketId);
        existing.socketId = socketId;
        existing.name = displayName;
        socketIndex.set(socketId, { roomId, participantId: existing.id });
        return { participant: existing, peer: peerOf(room, existing.id), rejoined: true };
      }
    }

    if (room.participants.size >= MAX_PARTICIPANTS) throw new RoomError('ROOM_FULL', 'This meeting already has two participants.');

    const participant = { id: randomUUID(), name: displayName, socketId, rejoinToken: randomUUID(), removalTimer: null };
    room.participants.set(participant.id, participant);
    socketIndex.set(socketId, { roomId, participantId: participant.id });
    return { participant, peer: peerOf(room, participant.id), rejoined: false };
  }

  function removeParticipant(roomId, participantId) {
    const room = rooms.get(roomId);
    const participant = room?.participants.get(participantId);
    if (!participant) return false;
    clearTimeout(participant.removalTimer);
    if (participant.socketId) socketIndex.delete(participant.socketId);
    room.participants.delete(participantId);
    if (room.participants.size === 0) rooms.delete(roomId);
    return true;
  }

  /** Explicit leave: the seat is freed immediately. */
  function leave(socketId) {
    const ref = socketIndex.get(socketId);
    if (!ref) return null;
    const room = rooms.get(ref.roomId);
    const peer = room ? peerOf(room, ref.participantId) : null;
    const participant = room?.participants.get(ref.participantId);
    removeParticipant(ref.roomId, ref.participantId);
    return { roomId: ref.roomId, participant: participant && publicView(participant), peer };
  }

  /** Socket dropped: keep the seat for the grace period, then remove. */
  function disconnect(socketId) {
    const ref = socketIndex.get(socketId);
    if (!ref) return null;
    if (rejoinGraceMs <= 0) return leave(socketId);
    const room = rooms.get(ref.roomId);
    const participant = room?.participants.get(ref.participantId);
    if (!participant) return null;
    socketIndex.delete(socketId);
    participant.socketId = null;
    participant.removalTimer = setTimeout(() => removeParticipant(ref.roomId, ref.participantId), rejoinGraceMs);
    participant.removalTimer.unref?.();
    return { roomId: ref.roomId, participant: publicView(participant), peer: peerOf(room, participant.id) };
  }

  /** Who may receive a message from this socket? Derived server-side; never from client-supplied room info. */
  function resolvePeer(socketId) {
    const ref = socketIndex.get(socketId);
    if (!ref) return null;
    const room = rooms.get(ref.roomId);
    const self = room?.participants.get(ref.participantId);
    if (!self) return null;
    const peer = peerOf(room, self.id);
    return { roomId: room.id, self: publicView(self), peerSocketId: peer?.socketId ?? null };
  }

  function sweepEmptyRooms() {
    let removed = 0;
    for (const [id, room] of rooms) {
      if (room.participants.size === 0 && now() - room.createdAt > emptyRoomTtlMs) {
        rooms.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  return { createRoom, getRoomInfo, joinRoom, leave, disconnect, resolvePeer, sweepEmptyRooms, publicView, roomCount: () => rooms.size };
}
