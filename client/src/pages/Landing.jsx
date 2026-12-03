import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import Header from '../components/Header.jsx';
import { useUser } from '../context/UserContext.jsx';
import { createRoom, getRoomInfo } from '../services/api.js';
import { parseRoomId } from '../utils/roomId.js';

const inputClass = 'w-full rounded-lg border border-line bg-room px-4 py-3 placeholder:text-mist/60';

export default function Landing() {
  const navigate = useNavigate();
  const { name, setName } = useUser();
  const [roomInput, setRoomInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(task) {
    setBusy(true); setError('');
    try { await task(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const create = () => run(async () => { const { roomId } = await createRoom(); navigate(`/room/${roomId}`); });

  const join = (e) => {
    e.preventDefault();
    return run(async () => {
      const roomId = parseRoomId(roomInput);
      if (!roomId) throw new Error('Enter a meeting ID like abc-defg-hij, or paste an invite link.');
      const info = await getRoomInfo(roomId); // validates before connecting
      if (info.isFull) throw new Error('This meeting already has two participants.');
      navigate(`/room/${roomId}`);
    });
  };

  return (
    <div className="min-h-full">
      <Header />
      <main className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 sm:px-10 lg:grid-cols-[1.2fr_1fr] lg:pt-20">
        <section>
          <p className="mb-5 font-mono text-2xl tracking-widest text-sand sm:text-3xl" aria-hidden>abc-defg-hij</p>
          <h1 className="max-w-xl text-4xl font-bold leading-tight tracking-tight sm:text-6xl">One link. Two people. Face to face.</h1>
          <p className="mt-6 max-w-md text-lg text-mist">
            MeetSpace connects two browsers directly with live video and audio. Create a meeting, send the link, and talk.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-6 sm:p-8" aria-label="Start or join a meeting">
          <label htmlFor="name" className="mb-2 block text-sm text-mist">Your name</label>
          <input id="name" className={inputClass} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" />

          <button type="button" onClick={create} disabled={busy} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sand px-4 py-3 font-bold text-ink hover:bg-sand-deep disabled:opacity-60">
            <Plus size={18} aria-hidden /> Create meeting
          </button>

          <div className="my-6 flex items-center gap-3 text-sm text-mist" aria-hidden><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>

          <form onSubmit={join}>
            <label htmlFor="room" className="mb-2 block text-sm text-mist">Meeting ID or invite link</label>
            <div className="flex gap-2">
              <input id="room" className={inputClass} value={roomInput} onChange={(e) => setRoomInput(e.target.value)} placeholder="abc-defg-hij" autoComplete="off" spellCheck={false} />
              <button type="submit" disabled={busy || !roomInput.trim()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-4 font-medium hover:bg-panel-hi disabled:opacity-50">
                Join meeting <ArrowRight size={16} aria-hidden />
              </button>
            </div>
          </form>
          {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
        </section>
      </main>
    </div>
  );
}
