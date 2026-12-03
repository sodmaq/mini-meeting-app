import { useCallback, useEffect, useRef, useState } from 'react';
import { EVENTS } from '../services/events.js';
import { getIceServers } from '../services/api.js';
import { createSignalingSocket, emitWithAck } from '../services/socket.js';
import { STATUS, statusFromPeerState } from '../services/connectionStatus.js';

const FALLBACK_ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
const DISCONNECT_GRACE_MS = 3000; // wait this long on "disconnected" before restarting ICE
const CALLEE_FAIL_TIMEOUT_MS = 20000;
const MAX_ICE_RESTARTS = 3;
const FATAL_CODES = new Set(['ROOM_FULL', 'ROOM_NOT_FOUND', 'INVALID_ROOM_ID', 'INVALID_NAME']);

const toInit = (d) => ({ type: d.type, sdp: d.sdp });

/**
 * Owns the signaling socket and the RTCPeerConnection for one meeting.
 *
 * Roles (avoids offer "glare"):
 *   caller = the participant who was already in the room when the other joined. Sends offers, owns ICE restarts.
 *   callee = the participant who joined later. Only answers.
 *
 * The WebRTC connectionState — not room membership — decides "connected".
 */
export function useWebRTC({ roomId, name, localStream, audioEnabled, videoEnabled }) {
  const [status, setStatus] = useState(STATUS.CONNECTING);
  const [error, setError] = useState(null); // { code, message, fatal }
  const [self, setSelf] = useState(null);
  const [remotePeer, setRemotePeer] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteMedia, setRemoteMedia] = useState({ audio: true, video: true });
  const controls = useRef({ leave: () => {}, retry: () => {} });
  const socketRef = useRef(null);
  const mediaRef = useRef({ audio: audioEnabled, video: videoEnabled });

  // Tell the peer about mute/camera changes (the video track keeps flowing as black frames when disabled).
  useEffect(() => {
    mediaRef.current = { audio: audioEnabled, video: videoEnabled };
    const s = socketRef.current;
    if (s?.connected && (status === STATUS.CONNECTED || status === STATUS.CONNECTING)) s.emit(EVENTS.MEDIA_STATE, mediaRef.current);
  }, [audioEnabled, videoEnabled, status]);

  useEffect(() => {
    if (!localStream || !roomId || !name) return undefined;

    let cancelled = false;
    let intentionalLeave = false;
    let socket = null;
    let pc = null;
    let role = null;
    let rejoinToken = null;
    let pendingCandidates = [];
    let restartTimer = null;
    let failTimer = null;
    let restartAttempts = 0;
    let hadConnection = false;
    let iceServers = FALLBACK_ICE;

    const safe = (fn) => (...args) => { if (!cancelled) fn(...args); };
    const fatal = (err) => { setError({ code: err.code ?? 'ERROR', message: err.message, fatal: true }); setStatus(STATUS.FAILED); };

    function clearTimers() { clearTimeout(restartTimer); clearTimeout(failTimer); restartTimer = null; failTimer = null; }

    function closePeerConnection({ keepPending = false } = {}) {
      clearTimers();
      if (pc) {
        const old = pc;
        pc = null; // handlers check `pc === thisPc`, so late events from `old` are ignored
        old.onicecandidate = old.ontrack = old.onconnectionstatechange = old.oniceconnectionstatechange = old.onsignalingstatechange = null;
        old.getSenders().forEach((s) => { try { old.removeTrack(s); } catch { /* already closed */ } });
        old.close();
      }
      if (!keepPending) pendingCandidates = [];
      setRemoteStream(null);
    }

    const send = (event, payload) => { if (socket?.connected) socket.emit(event, payload); };

    async function restartIce() {
      if (!pc || role !== 'caller' || !socket?.connected) return;
      if (pc.signalingState !== 'stable') { restartTimer = setTimeout(safe(restartIce), 1000); return; }
      try {
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        send(EVENTS.OFFER, { sdp: toInit(pc.localDescription), iceRestart: true });
      } catch (e) { console.warn('[webrtc] ICE restart failed', e); }
    }

    function onPeerConnectionState(thisPc) {
      if (pc !== thisPc || cancelled) return;
      const state = thisPc.connectionState;
      const next = statusFromPeerState(state);
      if (state === 'connected') {
        hadConnection = true; restartAttempts = 0; clearTimers(); setError(null);
        setStatus(STATUS.CONNECTED);
        send(EVENTS.MEDIA_STATE, mediaRef.current);
        return;
      }
      if (state === 'disconnected') {
        setStatus(STATUS.RECONNECTING);
        clearTimeout(restartTimer);
        if (role === 'caller') restartTimer = setTimeout(safe(restartIce), DISCONNECT_GRACE_MS);
        return;
      }
      if (state === 'failed') {
        restartAttempts += 1;
        if (role === 'caller' && restartAttempts <= MAX_ICE_RESTARTS) {
          setStatus(STATUS.RECONNECTING);
          restartIce();
        } else if (role === 'callee') {
          setStatus(STATUS.RECONNECTING); // the caller drives recovery; give it time
          clearTimeout(failTimer);
          failTimer = setTimeout(safe(() => { if (pc === thisPc && pc.connectionState !== 'connected') setStatus(STATUS.FAILED); }), CALLEE_FAIL_TIMEOUT_MS);
        } else {
          setStatus(STATUS.FAILED);
        }
        return;
      }
      if (next && state !== 'closed') setStatus(hadConnection && next === STATUS.CONNECTING ? STATUS.RECONNECTING : next);
    }

    function createPeerConnection() {
      const thisPc = new RTCPeerConnection({ iceServers });
      pc = thisPc;
      localStream.getTracks().forEach((track) => thisPc.addTrack(track, localStream));
      thisPc.onicecandidate = (e) => { if (pc === thisPc && e.candidate) send(EVENTS.ICE_CANDIDATE, { candidate: e.candidate.toJSON() }); };
      thisPc.ontrack = (e) => { if (pc === thisPc) setRemoteStream(e.streams[0] ?? new MediaStream([e.track])); };
      thisPc.onconnectionstatechange = () => onPeerConnectionState(thisPc);
      thisPc.oniceconnectionstatechange = () => console.debug('[webrtc] ice:', thisPc.iceConnectionState);
      thisPc.onsignalingstatechange = () => console.debug('[webrtc] signaling:', thisPc.signalingState);
      return thisPc;
    }

    async function flushPendingCandidates() {
      const queued = pendingCandidates; pendingCandidates = [];
      for (const c of queued) { try { await pc?.addIceCandidate(c); } catch (e) { console.debug('[webrtc] stale candidate ignored', e.message); } }
    }

    async function startCall() {
      closePeerConnection();
      role = 'caller';
      const thisPc = createPeerConnection();
      try {
        const offer = await thisPc.createOffer();
        await thisPc.setLocalDescription(offer);
        if (pc === thisPc) send(EVENTS.OFFER, { sdp: toInit(thisPc.localDescription) });
      } catch (e) { console.error('[webrtc] createOffer failed', e); setStatus(STATUS.FAILED); }
    }

    async function handleOffer({ sdp, iceRestart }) {
      role = 'callee';
      // An ICE-restart offer renegotiates the live connection; anything else is a fresh connection.
      if (!(iceRestart && pc && pc.signalingState !== 'closed')) { closePeerConnection({ keepPending: true }); createPeerConnection(); }
      const thisPc = pc;
      try {
        await thisPc.setRemoteDescription(sdp);
        await flushPendingCandidates();
        const answer = await thisPc.createAnswer();
        await thisPc.setLocalDescription(answer);
        if (pc === thisPc) send(EVENTS.ANSWER, { sdp: toInit(thisPc.localDescription) });
      } catch (e) { console.error('[webrtc] handleOffer failed', e); setStatus(STATUS.FAILED); }
    }

    async function handleAnswer({ sdp }) {
      if (!pc || pc.signalingState !== 'have-local-offer') return; // stale or duplicate answer
      try { await pc.setRemoteDescription(sdp); await flushPendingCandidates(); } catch (e) { console.error('[webrtc] handleAnswer failed', e); }
    }

    async function handleCandidate({ candidate }) {
      if (!candidate) return;
      if (!pc || !pc.remoteDescription) { pendingCandidates.push(candidate); return; } // not lost: flushed after setRemoteDescription
      try { await pc.addIceCandidate(candidate); } catch (e) { console.debug('[webrtc] candidate ignored', e.message); }
    }

    async function join() {
      try {
        const res = await emitWithAck(socket, EVENTS.JOIN_ROOM, { roomId, name, rejoinToken });
        if (cancelled) return;
        rejoinToken = res.rejoinToken;
        setSelf(res.self); setRemotePeer(res.peer); setError(null);
        if (res.peer) { setStatus(hadConnection ? STATUS.RECONNECTING : STATUS.CONNECTING); } // joiner now waits for the peer's offer
        else { closePeerConnection(); setStatus(STATUS.WAITING); }
        send(EVENTS.MEDIA_STATE, mediaRef.current);
      } catch (err) {
        if (cancelled) return;
        if (FATAL_CODES.has(err.code)) fatal(err); else setError({ code: err.code ?? 'JOIN_FAILED', message: err.message, fatal: false });
      }
    }

    function bindSocket() {
      socket.on('connect', safe(() => { if (hadConnection || rejoinToken) setStatus(STATUS.RECONNECTING); join(); }));
      socket.on('disconnect', safe((reason) => {
        if (intentionalLeave) return;
        console.warn('[socket] disconnected:', reason);
        setStatus(hadConnection ? STATUS.RECONNECTING : STATUS.DISCONNECTED);
      }));
      socket.on('connect_error', safe(() => {
        setError({ code: 'SOCKET_UNREACHABLE', message: 'Cannot reach the meeting server. Retrying…', fatal: false });
        setStatus(hadConnection ? STATUS.RECONNECTING : STATUS.DISCONNECTED);
      }));
      socket.on(EVENTS.PARTICIPANT_JOINED, safe(({ participant }) => { setRemotePeer(participant); setStatus(STATUS.CONNECTING); startCall(); }));
      socket.on(EVENTS.PARTICIPANT_LEFT, safe(() => {
        closePeerConnection(); role = null; setRemotePeer(null); setRemoteMedia({ audio: true, video: true });
        setStatus(STATUS.WAITING);
      }));
      socket.on(EVENTS.OFFER, safe(handleOffer));
      socket.on(EVENTS.ANSWER, safe(handleAnswer));
      socket.on(EVENTS.ICE_CANDIDATE, safe(handleCandidate));
      socket.on(EVENTS.MEDIA_STATE, safe((m) => setRemoteMedia({ audio: Boolean(m.audio), video: Boolean(m.video) })));
      socket.on(EVENTS.SIGNALING_ERROR, safe((err) => { if (FATAL_CODES.has(err.code)) fatal(err); }));
    }

    function teardown() {
      closePeerConnection();
      if (socket) {
        if (socket.connected) socket.emit(EVENTS.LEAVE_ROOM);
        socket.removeAllListeners();
        socket.disconnect();
      }
      socketRef.current = null; socket = null;
    }

    controls.current = {
      leave: () => { intentionalLeave = true; teardown(); setRemotePeer(null); setSelf(null); setStatus(STATUS.DISCONNECTED); },
      // Manual recovery: give up the seat and rejoin cleanly (peer is notified and renegotiates).
      retry: async () => {
        if (!socket?.connected) { socket?.connect(); return; }
        try { await emitWithAck(socket, EVENTS.LEAVE_ROOM); } catch { /* proceed anyway */ }
        closePeerConnection(); rejoinToken = null; restartAttempts = 0; hadConnection = false; role = null;
        setError(null); setStatus(STATUS.CONNECTING); join();
      },
    };

    (async () => {
      iceServers = await getIceServers().catch(() => FALLBACK_ICE);
      if (cancelled) return;
      socket = createSignalingSocket();
      socketRef.current = socket;
      bindSocket();
    })();

    return () => { cancelled = true; intentionalLeave = true; teardown(); };
  }, [roomId, name, localStream]);

  const leave = useCallback(() => controls.current.leave(), []);
  const retry = useCallback(() => controls.current.retry(), []);
  return { status, error, self, remotePeer, remoteStream, remoteMedia, leave, retry };
}
