import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Header from '../components/Header.jsx';
import ErrorPanel from '../components/ErrorPanel.jsx';
import MeetingRoom from '../components/MeetingRoom.jsx';
import { useUser } from '../context/UserContext.jsx';
import { getRoomInfo } from '../services/api.js';
import { parseRoomId } from '../utils/roomId.js';

export default function Meeting() {
  const { roomId: rawId } = useParams();
  const roomId = parseRoomId(rawId);
  const { name, setName } = useUser();
  const [draft, setDraft] = useState(name);
  const [joined, setJoined] = useState(Boolean(name.trim()));
  const [check, setCheck] = useState({ state: 'loading' });

  // Validate the room before asking for camera access.
  useEffect(() => {
    if (!roomId) { setCheck({ state: 'error', title: 'Invalid meeting ID', message: 'Meeting IDs look like abc-defg-hij.' }); return undefined; }
    let live = true;
    setCheck({ state: 'loading' });
    getRoomInfo(roomId)
      .then((info) => { if (live) setCheck(info.isFull && !joined ? { state: 'error', title: 'This meeting is full', message: 'Two people are already in this meeting.' } : { state: 'ok' }); })
      .catch((e) => live && setCheck({ state: 'error', title: e.code === 'ROOM_NOT_FOUND' ? 'Meeting not found' : 'Can’t reach the meeting', message: e.message }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  let body;
  if (check.state === 'loading') body = <p className="mt-24 text-center text-mist" role="status">Checking meeting…</p>;
  else if (check.state === 'error') body = <ErrorPanel title={check.title} message={check.message} />;
  else if (!joined) {
    body = (
      <form className="mx-auto mt-16 max-w-sm rounded-2xl border border-line bg-panel p-8" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setName(draft.trim()); setJoined(true); } }}>
        <h2 className="mb-1 text-xl font-bold">Join meeting</h2>
        <p className="mb-5 font-mono text-sm text-sand">{roomId}</p>
        <label htmlFor="join-name" className="mb-2 block text-sm text-mist">Your name</label>
        <input id="join-name" autoFocus value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} className="mb-5 w-full rounded-lg border border-line bg-room px-4 py-3" />
        <button type="submit" disabled={!draft.trim()} className="w-full rounded-lg bg-sand px-4 py-3 font-bold text-ink hover:bg-sand-deep disabled:opacity-50">Continue</button>
      </form>
    );
  } else body = <MeetingRoom roomId={roomId} name={name.trim()} />;

  return (
    <div className="flex h-full flex-col">
      <Header />
      <main className="min-h-0 flex-1">{body}</main>
    </div>
  );
}
