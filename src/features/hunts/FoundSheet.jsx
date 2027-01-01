import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { unitOf } from '../../data/methods.js';
import { huntOdds, huntTotal } from '../../domain/hunt.js';
import { catchRatio } from '../../domain/luck.js';
import { countOf, fmtOdds, todayIso } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { Sheet } from '../../ui/index.js';
import CaptureForm from '../pokemon/CaptureForm.jsx';

/** Détails déjà saisis, par chasse : un panneau fermé par mégarde les retrouve en se rouvrant. */
const drafts = new Map();

/** « Shiny trouvé ! » : détails de la capture puis fin de la chasse. */
export default function FoundSheet({ open, onClose, hunt, onFound }) {
  const { finishHunt } = useActions();
  const owned = useAppState(s => s.catches.filter(c => c.key === hunt.targetId).length);
  const [typed, setTyped] = useState(() => drafts.get(hunt.id) || {});
  if (!open) return null;
  const p = getPokemon(hunt.targetId);
  // Le reste suit la chasse (jeu, méthode, notes) et la date du jour.
  const details = { ball: 'pokeball', date: todayIso(), method: hunt.method, game: hunt.game, nickname: '', gender: '', notes: hunt.notes || '', ...typed };
  const change = patch => setTyped(t => {
    const next = { ...t, ...patch };
    drafts.set(hunt.id, next);
    return next;
  });
  const confirm = () => {
    drafts.delete(hunt.id);
    // Date laissée à aujourd'hui : heure réelle de la capture ; date changée : celle choisie (via CaptureForm).
    const c = finishHunt(hunt.id, details);
    feedback.success();
    onClose();
    if (c) onFound({ id: c.id, pokemon: p, ratio: catchRatio(c), count: countOf(c.count, unitOf(c)) });
  };
  return (
    <Sheet open onClose={onClose} title={`${p?.name} shiny\u00a0!`} subtitle={`${countOf(huntTotal(hunt), unitOf(hunt))} · ${fmtOdds(huntOdds(hunt))}`}
      icon={<Sparkles className="w-5 h-5" />}
      footer={<button className="btn-primary w-full bg-emerald-500 active:bg-emerald-400" onClick={confirm}><Sparkles className="w-4 h-4" /> Enregistrer la capture</button>}>
      {owned > 0 && (
        <p className="mb-4 text-xs text-sky-200 bg-sky-500/10 border border-sky-500/30 rounded-2xl p-3">
          Tu possèdes déjà {owned} exemplaire{owned > 1 ? 's' : ''} de ce shiny&nbsp;: celui-ci sera ajouté en plus.
        </p>
      )}
      <CaptureForm value={details} onChange={change} showCounts={false} showProvisional={false} />
    </Sheet>
  );
}
