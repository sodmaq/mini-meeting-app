import { io } from 'socket.io-client';
import { SERVER_URL } from './api.js';

// One socket per meeting page instance (not a module singleton), so unmounting
// can never leave stale listeners behind.
export const createSignalingSocket = () =>
  io(SERVER_URL, { transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 3000 });

export const emitWithAck = (socket, event, payload, timeoutMs = 5000) =>
  new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (err, res) => {
      if (err) return reject(Object.assign(new Error('The server did not respond in time.'), { code: 'TIMEOUT' }));
      if (res && res.ok === false) return reject(Object.assign(new Error(res.error?.message || 'Request rejected.'), { code: res.error?.code }));
      return resolve(res);
    });
  });
