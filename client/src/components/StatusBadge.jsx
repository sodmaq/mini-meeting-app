import { STATUS, STATUS_LABEL } from '../services/connectionStatus.js';

const DOT = {
  [STATUS.CONNECTED]: 'bg-emerald-400',
  [STATUS.CONNECTING]: 'bg-sand animate-pulse',
  [STATUS.WAITING]: 'bg-sky-300 animate-pulse',
  [STATUS.RECONNECTING]: 'bg-orange-400 animate-pulse',
  [STATUS.DISCONNECTED]: 'bg-slate-400',
  [STATUS.FAILED]: 'bg-danger',
};

export default function StatusBadge({ status }) {
  return (
    <div role="status" aria-live="polite" className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-sm">
      <span className={`h-2.5 w-2.5 rounded-full ${DOT[status]}`} aria-hidden />
      {STATUS_LABEL[status]}
    </div>
  );
}
