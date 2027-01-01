import { useState } from 'react';
import { ChevronRight, History, Trash2 } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useCloud } from '../../state/cloud.jsx';
import { KEEP, POINT_REASONS, pointDate } from '../../domain/restorePoints.js';
import { countOf, fmtNumber } from '../../lib/format.js';
import { clearPoints, readPoint } from '../../services/restorePoints.js';
import { Sheet, useConfirm, useToast } from '../../ui/index.js';
import { usePoints } from './usePoints.js';

const contents = ({ catches, hunts }) => `${fmtNumber(catches)} shiny et ${countOf(hunts, 'chasses')}`;

/** Points de restauration : le dernier, et la liste pour revenir en arrière. */
export default function RestoreSection() {
  const [open, setOpen] = useState(false);
  const points = usePoints();

  return (
    <section className="card p-4 space-y-3">
      <h3 className="label-caps flex items-center gap-2"><History className="w-4 h-4" /> Points de restauration</h3>
      <p className="text-sm text-slate-400">
        {points === null ? 'Ce navigateur ne permet pas d\'en garder (navigation privée, ou stockage bloqué). Pense à enregistrer une sauvegarde.'
          : 'Copies automatiques, gardées sur cet appareil\u00a0: une par jour où quelque chose change, et une avant chaque effacement.'}
      </p>
      {points && (points.length ? (
        <button className="btn-secondary w-full" onClick={() => setOpen(true)}><History className="w-4 h-4" /> Revenir en arrière</button>
      ) : (
        <p className="text-sm text-slate-400">Aucune pour l'instant&nbsp;: la première viendra avec ton prochain changement.</p>
      ))}
      <PointsSheet open={open && !!points?.length} points={points} onClose={() => setOpen(false)} />
    </section>
  );
}

function PointsSheet({ open, points, onClose }) {
  const { restore } = useActions();
  const current = useAppState(s => ({ catches: s.catches.length, hunts: s.hunts.length }));
  const { user } = useCloud();
  const confirm = useConfirm();
  const toast = useToast();

  const goBack = async point => {
    const ok = await confirm({
      title: 'Revenir en arrière\u00a0?',
      message: `Tes données d'aujourd'hui (${contents(current)}) seront remplacées par celles du ${pointDate(point.at)} (${contents(point)}).${user ? ' Tes autres appareils suivront.' : ''} Tu pourras annuler.`,
      confirmLabel: 'Revenir en arrière'
    });
    if (!ok) return;
    const data = await readPoint(point.id);
    if (!data) { toast('Cette copie n\'est plus lisible', { type: 'error' }); return; }
    restore(data, `Retour au ${pointDate(point.at)}`);
    onClose();
  };
  const clear = async () => {
    const ok = await confirm({ title: 'Supprimer ces copies\u00a0?', message: 'Tes données actuelles restent là, mais tu ne pourras plus revenir en arrière avec ces points de restauration.', confirmLabel: 'Supprimer', danger: true });
    if (ok && await clearPoints()) toast('Points de restauration supprimés');
  };

  return (
    <Sheet open={open} onClose={onClose} title="Points de restauration" subtitle={`${KEEP} au plus, gardés sur cet appareil`} icon={<History className="w-5 h-5" />}>
      {open && (
        <div className="space-y-4">
          <ul className="space-y-2">
            {points.map(p => (
              <li key={p.id}>
                <button onClick={() => goBack(p)} className="w-full min-h-14 px-4 py-2.5 flex items-center gap-3 rounded-2xl bg-slate-950 border border-slate-800 text-left active:bg-slate-800">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-slate-100">{pointDate(p.at)}</span>
                    <span className="block text-xs text-slate-400">{POINT_REASONS[p.reason] || 'Copie automatique'}</span>
                    <span className="block text-xs text-amber-300">{contents(p)}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </li>
            ))}
          </ul>
          <button className="btn-ghost w-full text-rose-300" onClick={clear}><Trash2 className="w-4 h-4" /> Supprimer ces copies</button>
        </div>
      )}
    </Sheet>
  );
}
