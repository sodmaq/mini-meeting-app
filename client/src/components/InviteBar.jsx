import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { inviteLink } from '../utils/roomId.js';

export default function InviteBar({ roomId }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const link = inviteLink(roomId);
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt('Copy this meeting link:', link); // clipboard blocked (e.g. insecure context)
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex items-center gap-2">
      <code className="rounded-lg border border-line bg-panel px-3 py-1.5 text-sm tracking-wide" aria-label="Meeting ID">{roomId}</code>
      <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-sand px-3 py-1.5 text-sm font-medium text-ink hover:bg-sand-deep">
        {copied ? <Check size={16} /> : <Copy size={16} />}
        {copied ? 'Link copied' : 'Copy invite link'}
      </button>
    </div>
  );
}
