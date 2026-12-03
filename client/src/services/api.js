export const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000';

async function request(path, options) {
  let res;
  try {
    res = await fetch(`${SERVER_URL}${path}`, options);
  } catch {
    throw Object.assign(new Error('Cannot reach the MeetSpace server. Check that it is running.'), { code: 'NETWORK' });
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body?.error?.message || 'Request failed.'), { code: body?.error?.code || 'HTTP_ERROR' });
  return body;
}

export const createRoom = () => request('/api/rooms', { method: 'POST' });
export const getRoomInfo = (roomId) => request(`/api/rooms/${encodeURIComponent(roomId)}`);
export const getIceServers = async () => (await request('/api/ice-servers')).iceServers;
