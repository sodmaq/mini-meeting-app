import { Link } from 'react-router-dom';
import { Video } from 'lucide-react';

export default function Header() {
  return (
    <header className="flex items-center justify-between px-5 py-4 sm:px-10">
      <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-sand text-ink"><Video size={20} aria-hidden /></span>
        MeetSpace
      </Link>
      <span className="hidden text-sm text-mist sm:block">Peer-to-peer. Nothing is recorded.</span>
    </header>
  );
}
