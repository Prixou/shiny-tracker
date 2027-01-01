import { useEffect, useRef } from 'react';
import { Send, Square, WifiOff } from 'lucide-react';
import { useSettled } from '../../lib/hooks.js';

/** Zone de saisie de l'assistant : question, envoi, arrêt de la réponse en cours. */
export default function Composer({ value, onChange, onSubmit, onStop, busy, online, configured }) {
  const inputRef = useRef(null);
  // « Arrêter » prend la place d'« Envoyer », et inversement.
  const settled = useSettled(busy);

  // Hauteur automatique, jusqu'à six lignes environ.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  return (
    <div className="space-y-2">
      {!online && <p className="text-xs text-slate-400 flex items-center gap-1.5"><WifiOff className="w-3.5 h-3.5" /> Hors ligne&nbsp;: l'assistant a besoin d'internet.</p>}
      <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); onSubmit(value); }}>
        <textarea
          ref={inputRef}
          rows={1}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSubmit(value); } }}
          enterKeyHint="send"
          placeholder={configured ? 'Pose ta question…' : 'Configure d\'abord l\'assistant'}
          aria-label="Message pour l'assistant"
          className="input flex-1 py-3 resize-none leading-snug max-h-36"
          disabled={!configured}
        />
        {busy ? (
          <button type="button" onClick={onStop} disabled={!settled} className="shrink-0 w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 text-slate-100 flex items-center justify-center" aria-label="Arrêter">
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button type="submit" disabled={!settled || !value.trim() || !online || !configured} className="shrink-0 w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center disabled:opacity-40" aria-label="Envoyer">
            <Send className="w-5 h-5" />
          </button>
        )}
      </form>
    </div>
  );
}
