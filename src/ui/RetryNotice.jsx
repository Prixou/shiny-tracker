import { RefreshCw, WifiOff } from 'lucide-react';

/** Données qui n'ont pas pu se charger (hors ligne, mise à jour en cours) : on le dit et on propose de réessayer. */
export default function RetryNotice({ onRetry, children = 'Lieux indisponibles pour le moment.', className = '' }) {
  return (
    <div role="alert" className={`flex items-center gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800 ${className}`}>
      <WifiOff className="w-5 h-5 shrink-0 text-amber-400" />
      <span className="flex-1 min-w-0 text-sm text-slate-300">{children}</span>
      <button onClick={onRetry} className="btn-secondary shrink-0 min-h-11 px-4 text-sm"><RefreshCw className="w-4 h-4" /> Réessayer</button>
    </div>
  );
}
