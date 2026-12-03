import { RoomError } from '../services/roomService.js';
import { isValidIceCandidate, isValidMediaState, isValidSessionDescription } from '../utils/validate.js';

// Event names: keep in sync with client/src/services/events.js
export const EVENTS = {
  CREATE_ROOM: 'create-room',
  JOIN_ROOM: 'join-room',
  LEAVE_ROOM: 'leave-room',
  ROOM_CREATED: 'room-created',
  ROOM_JOINED: 'room-joined',
  ROOM_FULL: 'room-full',
  PARTICIPANT_JOINED: 'participant-joined',
  PARTICIPANT_LEFT: 'participant-left',
  OFFER: 'offer',
  ANSWER: 'answer',
  ICE_CANDIDATE: 'ice-candidate',
  MEDIA_STATE: 'media-state',
  SIGNALING_ERROR: 'signaling-error',
};

const ack = (cb, payload) => typeof cb === 'function' && cb(payload);

export function registerSignaling(io, roomService, { logger = console } = {}) {
  io.on('connection', (socket) => {
    const fail = (cb, error) => {
      const known = error instanceof RoomError;
      if (!known) logger.error('[signaling] unexpected error:', error);
      const payload = {
        code: known ? error.code : 'INTERNAL_ERROR',
        message: known ? error.message : 'Something went wrong on the server.',
      };
      if (payload.code === 'ROOM_FULL') socket.emit(EVENTS.ROOM_FULL, payload);
      socket.emit(EVENTS.SIGNALING_ERROR, payload);
      ack(cb, { ok: false, error: payload });
    };

    socket.on(EVENTS.CREATE_ROOM, (_payload, cb) => {
      try {
        const { roomId } = roomService.createRoom();
        socket.emit(EVENTS.ROOM_CREATED, { roomId });
        ack(cb, { ok: true, roomId });
      } catch (e) { fail(cb, e); }
    });

    socket.on(EVENTS.JOIN_ROOM, (payload, cb) => {
      try {
        const { roomId, name, rejoinToken } = payload ?? {};
        const { participant, peer, rejoined } = roomService.joinRoom({ roomId, name, socketId: socket.id, rejoinToken });
        socket.join(roomId);
        const self = roomService.publicView(participant);
        const result = { roomId, self, peer: peer && roomService.publicView(peer), rejoinToken: participant.rejoinToken, rejoined };
        socket.emit(EVENTS.ROOM_JOINED, result);
        // The participant already in the room is told to start the offer; the joiner only answers.
        if (peer?.socketId) io.to(peer.socketId).emit(EVENTS.PARTICIPANT_JOINED, { participant: self, rejoined });
        ack(cb, { ok: true, ...result });
      } catch (e) { fail(cb, e); }
    });

    const relay = (event, validate) => (payload, cb) => {
      const route = roomService.resolvePeer(socket.id);
      if (!route) return fail(cb, new RoomError('NOT_IN_ROOM', 'Join a meeting before sending signaling messages.'));
      if (!validate(payload)) return fail(cb, new RoomError('INVALID_PAYLOAD', 'Malformed signaling message.'));
      // Only the single peer in the sender's own room can ever receive this.
      if (route.peerSocketId) io.to(route.peerSocketId).emit(event, { ...payload, from: route.self.id });
      return ack(cb, { ok: true, delivered: Boolean(route.peerSocketId) });
    };

    socket.on(EVENTS.OFFER, relay(EVENTS.OFFER, (p) => p && isValidSessionDescription(p.sdp, 'offer') && (p.iceRestart === undefined || typeof p.iceRestart === 'boolean')));
    socket.on(EVENTS.ANSWER, relay(EVENTS.ANSWER, (p) => p && isValidSessionDescription(p.sdp, 'answer')));
    socket.on(EVENTS.ICE_CANDIDATE, relay(EVENTS.ICE_CANDIDATE, (p) => p && isValidIceCandidate(p.candidate)));
    socket.on(EVENTS.MEDIA_STATE, relay(EVENTS.MEDIA_STATE, (p) => p && isValidMediaState(p)));

    const announceDeparture = (result) => {
      if (result?.peer?.socketId) io.to(result.peer.socketId).emit(EVENTS.PARTICIPANT_LEFT, { participant: result.participant });
    };

    socket.on(EVENTS.LEAVE_ROOM, (_payload, cb) => {
      const result = roomService.leave(socket.id);
      if (result) socket.leave(result.roomId);
      announceDeparture(result);
      ack(cb, { ok: true });
    });

    socket.on('disconnect', () => announceDeparture(roomService.disconnect(socket.id)));
  });
}
