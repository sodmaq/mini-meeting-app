export const STATUS = {
  CONNECTING: 'connecting',
  WAITING: 'waiting',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  RECONNECTING: 'reconnecting',
  FAILED: 'failed',
};

export const STATUS_LABEL = {
  [STATUS.CONNECTING]: 'Connecting',
  [STATUS.WAITING]: 'Waiting for participant',
  [STATUS.CONNECTED]: 'Connected',
  [STATUS.DISCONNECTED]: 'Disconnected',
  [STATUS.RECONNECTING]: 'Reconnecting',
  [STATUS.FAILED]: 'Failed',
};

/** Maps native RTCPeerConnection.connectionState onto the app's status (null = no change). */
export function statusFromPeerState(state) {
  switch (state) {
    case 'connected': return STATUS.CONNECTED;
    case 'connecting':
    case 'new': return STATUS.CONNECTING;
    case 'disconnected': return STATUS.RECONNECTING; // often transient; recovery starts
    case 'failed': return STATUS.FAILED;
    default: return null;
  }
}
