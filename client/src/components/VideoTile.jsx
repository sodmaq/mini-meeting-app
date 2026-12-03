import { useEffect, useRef } from 'react';
import { MicOff } from 'lucide-react';

const initials = (name) => (name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export default function VideoTile({ stream, name, label, muted = false, videoOn = true, micOn = true, mirrored = false, placeholder }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) el.srcObject = stream ?? null;
  }, [stream]);

  const showVideo = Boolean(stream) && videoOn;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-line bg-panel" data-testid={`tile-${label}`}>
      <video
        ref={ref} autoPlay playsInline muted={muted}
        className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''} ${showVideo ? '' : 'invisible'}`}
      />
      {!showVideo && (
        <div className="absolute inset-0 grid place-items-center bg-panel-hi">
          {stream || !placeholder ? (
            <div className="grid h-24 w-24 place-items-center rounded-full bg-sand text-3xl font-bold text-ink sm:h-28 sm:w-28" aria-label={`${name} has their camera off`}>
              {initials(name)}
            </div>
          ) : (
            <p className="px-6 text-center text-mist">{placeholder}</p>
          )}
        </div>
      )}
      <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg bg-room/80 px-2.5 py-1 text-sm backdrop-blur">
        {!micOn && <MicOff size={14} className="text-danger" aria-label="Microphone off" />}
        <span>{name}{label === 'local' ? ' (you)' : ''}</span>
      </div>
    </div>
  );
}
