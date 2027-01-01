import { useState } from 'react';
import { AlertTriangle, CloudDownload, Loader2 } from 'lucide-react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { useCloud } from '../../state/cloud.jsx';
import { countOf, fmtNumber } from '../../lib/format.js';
import { Sheet, useConfirm, useToast } from '../../ui/index.js';
import { POINTS_PLACE, usePoints } from './usePoints.js';

const contents = (catches, hunts) => <><strong className="text-slate-100">{fmtNumber(catches)}</strong> shiny et <strong className="text-slate-100">{fmtNumber(hunts)}</strong> chasse{hunts > 1 ? 's' : ''}</>;

/**
 * Synchro en pause, à décider : des données ici et dans le cloud à la première connexion, ou un appareil vidé.
 * « Plus tard » (ou Retour) ne change rien : la synchro attend, et la question reste en haut de l'écran.
 */
export default function DecisionSheet() {
  const cloud = useCloud();
  const here = useAppState(s => ({ catches: s.catches.length, hunts: s.hunts.length }));
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const points = usePoints(cloud.deciding);
  const remote = cloud.conflict?.remote;
  const isEmpty = cloud.conflict?.reason === 'empty';

  const choose = async (choice, message) => {
    setBusy(choice);
    if (await cloud.resolve(choice) && message) toast(message);
    setBusy('');
  };
  const replaceCloud = async () => {
    const ok = await confirm({
      title: isEmpty ? 'Effacer aussi le cloud\u00a0?' : 'Remplacer le cloud\u00a0?',
      message: `Le cloud contient ${fmtNumber(remote.catches.length)} shiny et ${countOf(remote.hunts.length, 'chasses')}\u00a0: il n'en restera que ce qui est sur cet appareil, et tes autres appareils suivront.${points === null ? '' : ` Une copie du cloud est gardée ici, dans ${POINTS_PLACE}.`}`,
      confirmLabel: isEmpty ? 'Effacer le cloud' : 'Remplacer', danger: true
    });
    if (ok) await choose('local', isEmpty ? 'Cloud effacé' : 'Cloud remplacé');
  };
  const button = (choice, label, className, onClick) => (
    <button className={`${className} w-full`} disabled={!!busy} onClick={onClick}>{busy === choice && <Loader2 className="w-4 h-4 animate-spin" />}{label}</button>
  );

  return (
    <Sheet open={cloud.deciding} onClose={cloud.closeDecision} title={isEmpty ? 'Cet appareil a été vidé' : 'Données déjà dans le cloud'}
      icon={isEmpty ? <CloudDownload className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5 text-amber-400" />}>
      {remote && (
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            {isEmpty ? <>Le cloud contient toujours {contents(remote.catches.length, remote.hunts.length)}. Rien n'y a été effacé.</>
              : <>Ton compte contient déjà {contents(remote.catches.length, remote.hunts.length)}&nbsp;; cet appareil, {contents(here.catches, here.hunts)}. Que veux-tu garder&nbsp;?</>}
          </p>
          {cloud.error && <p role="alert" className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">{cloud.error}. Rien n'a changé&nbsp;: réessaie dans un instant.</p>}
          {isEmpty ? (
            <div className="space-y-2">
              {button('merge', 'Récupérer le cloud', 'btn-primary', () => choose('merge', 'Tes données sont revenues'))}
              {button('local', 'Effacer aussi le cloud', 'btn-secondary text-rose-300', replaceCloud)}
            </div>
          ) : (
            <div className="space-y-2">
              {button('merge', 'Fusionner (recommandé)', 'btn-primary', () => choose('merge', 'Données réunies'))}
              <p className="text-xs text-slate-400 px-1 pb-2">Tout est réuni sur tes appareils, rien n'est perdu.</p>
              {button('cloud', 'Garder seulement le cloud', 'btn-secondary', () => choose('cloud'))}
              <p className="text-xs text-slate-400 px-1 pb-2">Remplace les données de cet appareil. {points === null ? 'Tu pourras annuler.' : 'Une copie est gardée, et tu pourras annuler.'}</p>
              {button('local', 'Remplacer le cloud par cet appareil', 'btn-secondary text-rose-300', replaceCloud)}
            </div>
          )}
          <button className="btn-ghost w-full" disabled={!!busy} onClick={cloud.closeDecision}>Plus tard</button>
          <p className="text-xs text-slate-400 text-center text-balance">En attendant, la synchro est en pause&nbsp;: rien ne part, rien n'est perdu.</p>
        </div>
      )}
    </Sheet>
  );
}
