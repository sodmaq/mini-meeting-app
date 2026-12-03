import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';

function RoundButton({ onClick, off, danger, disabled, label, children }) {
  const style = danger ? 'bg-danger text-white hover:brightness-110'
    : off ? 'bg-white text-ink hover:bg-slate-200' : 'bg-panel-hi text-white hover:bg-line';
  return (
    <button
      type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={off}
      className={`grid h-12 w-12 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${style}`}
    >
      {children}
    </button>
  );
}

export default function Controls({ audioEnabled, videoEnabled, hasAudio, hasVideo, onToggleAudio, onToggleVideo, onLeave }) {
  return (
    <div className="flex items-center justify-center gap-4" role="group" aria-label="Meeting controls">
      <RoundButton onClick={onToggleAudio} off={!audioEnabled} disabled={!hasAudio} label={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}>
        {audioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
      </RoundButton>
      <RoundButton onClick={onToggleVideo} off={!videoEnabled} disabled={!hasVideo} label={videoEnabled ? 'Turn camera off' : 'Turn camera on'}>
        {videoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
      </RoundButton>
      <RoundButton onClick={onLeave} danger label="Leave meeting"><PhoneOff size={20} /></RoundButton>
    </div>
  );
}
