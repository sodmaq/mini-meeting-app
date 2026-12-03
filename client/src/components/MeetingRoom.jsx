import { useNavigate } from 'react-router-dom';
import { useLocalMedia } from '../hooks/useLocalMedia.js';
import { useWebRTC } from '../hooks/useWebRTC.js';
import { STATUS } from '../services/connectionStatus.js';
import Controls from './Controls.jsx';
import ErrorPanel from './ErrorPanel.jsx';
import InviteBar from './InviteBar.jsx';
import StatusBadge from './StatusBadge.jsx';
import VideoTile from './VideoTile.jsx';

export default function MeetingRoom({ roomId, name }) {
  const navigate = useNavigate();
  const media = useLocalMedia();
  const rtc = useWebRTC({ roomId, name, localStream: media.stream, audioEnabled: media.audioEnabled, videoEnabled: media.videoEnabled });

  function leave() {
    rtc.leave();
    media.release();
    navigate('/');
  }

  if (media.loading) return <p className="mt-24 text-center text-mist" role="status">Requesting camera and microphone…</p>;
  if (media.error) return <ErrorPanel title="Can’t access your camera or microphone" message={media.error} onRetry={media.retry} />;
  if (rtc.error?.fatal) {
    const titles = { ROOM_FULL: 'This meeting is full', ROOM_NOT_FOUND: 'Meeting not found' };
    return <ErrorPanel title={titles[rtc.error.code] ?? 'Can’t join this meeting'} message={rtc.error.message} />;
  }

  const waiting = rtc.status === STATUS.WAITING;
  const remoteName = rtc.remotePeer?.name ?? 'Participant';

  return (
    <div className="mx-auto flex h-full max-w-6xl flex-col gap-4 px-4 pb-6 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <InviteBar roomId={roomId} />
        <StatusBadge status={rtc.status} />
      </div>

      {media.notice && <p className="rounded-lg border border-line bg-panel px-4 py-2 text-sm text-mist">{media.notice}</p>}
      {rtc.error && !rtc.error.fatal && <p role="alert" className="rounded-lg border border-danger/50 bg-panel px-4 py-2 text-sm">{rtc.error.message}</p>}

      <div className="grid flex-1 content-center gap-4 md:grid-cols-2">
        <VideoTile
          label="remote" stream={rtc.remoteStream} name={remoteName}
          videoOn={rtc.remoteMedia.video} micOn={rtc.remoteMedia.audio}
          placeholder={waiting ? 'Waiting for someone to join. Share the invite link.' : 'Connecting to the other participant…'}
        />
        <VideoTile label="local" stream={media.stream} name={name} muted mirrored videoOn={media.videoEnabled} micOn={media.audioEnabled} />
      </div>

      {rtc.status === STATUS.FAILED && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <span className="text-mist">The connection could not be restored.</span>
          <button type="button" onClick={rtc.retry} className="rounded-lg bg-sand px-3 py-1.5 font-medium text-ink hover:bg-sand-deep">Reconnect</button>
        </div>
      )}

      <Controls
        audioEnabled={media.audioEnabled} videoEnabled={media.videoEnabled}
        hasAudio={Boolean(media.stream?.getAudioTracks().length)} hasVideo={Boolean(media.stream?.getVideoTracks().length)}
        onToggleAudio={media.toggleAudio} onToggleVideo={media.toggleVideo} onLeave={leave}
      />
    </div>
  );
}
