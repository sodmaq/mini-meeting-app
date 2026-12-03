import { useCallback, useEffect, useRef, useState } from 'react';
import { describeMediaError, isMediaDevicesSupported } from '../utils/mediaErrors.js';

const CONSTRAINTS = { audio: { echoCancellation: true, noiseSuppression: true }, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } };

/**
 * Acquires camera + mic and exposes real track toggles.
 * If one device is missing we fall back to the other so a meeting is still possible,
 * and report what is missing.
 */
export function useLocalMedia() {
  const [stream, setStream] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const streamRef = useRef(null);
  const attempt = useRef(0);

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
  }, []);

  const acquire = useCallback(async () => {
    const id = ++attempt.current;
    setLoading(true); setError(null); setNotice(null);
    if (!isMediaDevicesSupported()) {
      setError('This browser cannot access a camera or microphone, or the page is not secure (use HTTPS or localhost).');
      setLoading(false);
      return;
    }
    let result = null;
    let firstError = null;
    try {
      result = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    } catch (err) {
      firstError = err;
      // Partial fallback: try audio-only or video-only when a device is missing/unreadable.
      if (['NotFoundError', 'DevicesNotFoundError', 'NotReadableError', 'OverconstrainedError'].includes(err.name)) {
        for (const c of [{ audio: CONSTRAINTS.audio, video: false }, { audio: false, video: CONSTRAINTS.video }]) {
          try { result = await navigator.mediaDevices.getUserMedia(c); break; } catch { /* try next */ }
        }
      }
    }
    if (id !== attempt.current) { result?.getTracks().forEach((t) => t.stop()); return; } // superseded or unmounted
    if (!result) { setError(describeMediaError(firstError)); setLoading(false); return; }
    streamRef.current = result;
    const hasAudio = result.getAudioTracks().length > 0;
    const hasVideo = result.getVideoTracks().length > 0;
    setAudioEnabled(hasAudio); setVideoEnabled(hasVideo);
    if (!hasAudio) setNotice('No microphone available. You can still join and be seen.');
    if (!hasVideo) setNotice('No camera available. You can still join and be heard.');
    setStream(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    acquire();
    return () => { attempt.current += 1; release(); }; // unmount: stop every track
  }, [acquire, release]);

  const toggle = (kind, setter) => () => {
    const tracks = kind === 'audio' ? streamRef.current?.getAudioTracks() : streamRef.current?.getVideoTracks();
    if (!tracks?.length) return;
    const next = !tracks[0].enabled;
    tracks.forEach((t) => { t.enabled = next; }); // the real media change
    setter(next);
  };

  return {
    stream, loading, error, notice, audioEnabled, videoEnabled,
    toggleAudio: toggle('audio', setAudioEnabled),
    toggleVideo: toggle('video', setVideoEnabled),
    retry: acquire,
    release,
  };
}
