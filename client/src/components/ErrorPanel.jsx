import { TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ErrorPanel({ title, message, onRetry, retryLabel = 'Try again' }) {
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-2xl border border-line bg-panel p-8 text-center">
      <TriangleAlert className="mx-auto mb-4 text-danger" size={36} aria-hidden />
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <p className="mb-6 text-mist">{message}</p>
      <div className="flex justify-center gap-3">
        {onRetry && <button type="button" onClick={onRetry} className="rounded-lg bg-sand px-4 py-2 font-medium text-ink hover:bg-sand-deep">{retryLabel}</button>}
        <Link to="/" className="rounded-lg border border-line px-4 py-2 hover:bg-panel-hi">Back to home</Link>
      </div>
    </div>
  );
}
