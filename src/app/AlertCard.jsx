import { AlertTriangle } from 'lucide-react';

/** Problème à régler, en haut de chaque écran : ce qui se passe, et les boutons pour s'en sortir. */
export default function AlertCard({ title, text, children }) {
  return (
    <div role="alert" className="mb-4 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-3">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 text-rose-300 mt-0.5" />
        <div className="min-w-0 text-sm text-rose-100">
          <div className="font-black">{title}</div>
          <p className="mt-1 text-rose-200">{text}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2">{children}</div>
    </div>
  );
}
