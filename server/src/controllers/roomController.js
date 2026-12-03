import { getIceServers } from '../config/iceServers.js';

export const createRoomController = (roomService) => ({
  create: (_req, res) => res.status(201).json(roomService.createRoom()),
  // Lets the Join form validate an ID before opening the meeting page.
  info: (req, res, next) => {
    try { res.json(roomService.getRoomInfo(req.params.roomId)); } catch (e) { next(e); }
  },
  iceServers: (_req, res) => res.json({ iceServers: getIceServers() }),
  health: (_req, res) => res.json({ status: 'ok', rooms: roomService.roomCount(), uptime: process.uptime() }),
});
