import { useState } from 'react';
import { Loader2, MonitorSmartphone, Smartphone, Trash2 } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useCloud } from '../../state/cloud.jsx';
import { countOf, fmtNumber } from '../../lib/format.js';
import { Sheet, useConfirm, useToast } from '../../ui/index.js';
import { POINTS_PLACE, usePoints } from './usePoints.js';

/** « Effacer mes données » : cet appareil seulement, ou partout quand un compte est connecté. Annulable. */
export default function EraseSheet({ open, onClose }) {
  const { resetAll } = useActions();
  const { catches, hunts } = useAppState(s => ({ catches: s.catches.length, hunts: s.hunts.length }));
  const cloud = useCloud();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const isOnline = cloud.status !== 'offline';
  const points = usePoints(open);

  const eraseHere = async () => {
    setBusy('here');
    // La synchro s'arrête d'abord : l'effacement ne peut pas partir vers le cloud, ni le cloud revenir ici.
    if (cloud.config) await cloud.signOut({ forget: true });
    resetAll();
    setBusy('');
    onClose();
  };
  const eraseEverywhere = async () => {
    const ok = await confirm({
      title: 'Effacer partout\u00a0?',
      message: 'Tes shiny, chasses et listes disparaîtront du cloud, de cet appareil et de tes autres appareils dès leur prochaine synchro.',
      confirmLabel: 'Effacer partout', danger: true
    });
    if (!ok) return;
    setBusy('everywhere');
    try {
      await cloud.eraseEverywhere();
      onClose();
    } catch (e) {
      toast(`Rien n'a été effacé\u00a0: ${e.message}`, { type: 'error', duration: 6000 });
    } finally {
      setBusy('');
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Effacer mes données" subtitle={`${fmtNumber(catches)} shiny et ${countOf(hunts, 'chasses')} sur cet appareil`} icon={<Trash2 className="w-5 h-5 text-rose-400" />}>
      <div className="space-y-4">
        <p className="text-sm text-slate-300 leading-relaxed">
          Shiny, chasses, objectifs, listes, réglages et conversation avec l'assistant. {points === null ? 'Tu pourras annuler juste après, mais ce navigateur ne garde pas de copie\u00a0: enregistre d\'abord une sauvegarde.' : `Une copie est gardée juste avant dans ${POINTS_PLACE}, et tu pourras annuler.`}
        </p>
        <div className="space-y-3">
          <Choice icon={<Smartphone className="w-5 h-5" />} label={cloud.user ? 'Cet appareil seulement' : 'Effacer cet appareil'} isBusy={busy === 'here'} disabled={!!busy} onClick={eraseHere}>
            {cloud.user ? 'La synchro est d\'abord arrêtée ici\u00a0: le cloud et tes autres appareils gardent tout.'
              : cloud.config ? 'Tu n\'es pas connecté\u00a0: ce qui est dans le cloud y reste.' : 'Tes données ne sont que sur cet appareil.'}
          </Choice>
          {cloud.user && (
            <Choice icon={<MonitorSmartphone className="w-5 h-5" />} label="Cet appareil, le cloud et mes autres appareils" isBusy={busy === 'everywhere'} disabled={!!busy || !isOnline} onClick={eraseEverywhere} danger>
              {isOnline ? 'Il ne restera plus rien nulle part. Une confirmation te sera demandée.' : 'Tu es hors ligne\u00a0: il faut une connexion pour effacer le cloud.'}
            </Choice>
          )}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          La clé de l'assistant reste sur cet appareil&nbsp;: tu peux la supprimer dans les réglages de l'assistant.
        </p>
      </div>
    </Sheet>
  );
}

function Choice({ icon, label, children, isBusy, danger = false, ...button }) {
  return (
    <button {...button} className={`w-full p-4 flex items-start gap-3 rounded-2xl border text-left active:bg-slate-800 ${danger ? 'bg-rose-500/10 border-rose-500/40' : 'bg-slate-950 border-slate-700'}`}>
      <span className={`shrink-0 ${danger ? 'text-rose-300' : 'text-amber-400'}`}>{isBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : icon}</span>
      <span className="min-w-0">
        <span className={`block text-sm font-black ${danger ? 'text-rose-200' : 'text-slate-100'}`}>{label}</span>
        <span className="block text-xs text-slate-400 mt-1 leading-relaxed">{children}</span>
      </span>
    </button>
  );
}
