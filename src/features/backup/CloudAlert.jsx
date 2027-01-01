import { useState } from 'react';
import { ChevronRight, CloudAlert as AlertIcon, CloudOff, RefreshCw } from 'lucide-react';
import { useCloud } from '../../state/cloud.jsx';
import { pointDate } from '../../domain/restorePoints.js';
import { Sheet, useToast } from '../../ui/index.js';
import DecisionSheet from './DecisionSheet.jsx';
import SignInForm from './SignInForm.jsx';

const PROBLEMS = {
  conflict: 'Synchro en pause\u00a0: à toi de décider',
  cutOff: 'Synchro arrêtée\u00a0: reconnecte-toi',
  stuck: 'Synchro en panne'
};

/**
 * Synchro arrêtée : une ligne en haut de chaque écran, pour ne pas croire ses données à l'abri. Rien quand tout va
 * bien, ni pour une coupure de quelques minutes.
 */
export default function CloudAlert() {
  const cloud = useCloud();
  /** Problème dont le panneau est ouvert. */
  const [panel, setPanel] = useState('');
  const problem = cloud.conflict ? 'conflict' : cloud.isCutOff ? 'cutOff' : cloud.isStuck ? 'stuck' : '';
  // Réglé : son panneau se ferme, et ne se rouvrira pas tout seul la fois suivante.
  if (panel && panel !== problem) setPanel('');
  return (
    <>
      {problem && (
        <button onClick={problem === 'conflict' ? cloud.openDecision : () => setPanel(problem)} className="mb-4 w-full min-h-11 px-4 py-2 flex items-center gap-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-left active:bg-amber-500/20">
          <AlertIcon className="w-5 h-5 shrink-0 text-amber-300" />
          <span className="flex-1 min-w-0 text-sm font-bold text-amber-100">{PROBLEMS[problem]}</span>
          <ChevronRight className="w-4 h-4 shrink-0 text-amber-300" />
        </button>
      )}
      <DecisionSheet />
      <CutOffSheet open={panel === 'cutOff'} onClose={() => setPanel('')} />
      <StuckSheet open={panel === 'stuck'} onClose={() => setPanel('')} />
      <Sheet open={cloud.hasBadLink} onClose={cloud.forgetLink} title="Lien de connexion expiré" icon={<CloudOff className="w-5 h-5" />}>
        <div className="space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">Ce lien a expiré ou a déjà servi. Demande un nouveau code pour te connecter.</p>
          <SignInForm />
        </div>
      </Sheet>
    </>
  );
}

function CutOffSheet({ open, onClose }) {
  const cloud = useCloud();
  return (
    <Sheet open={open} onClose={onClose} title="Synchro arrêtée" icon={<CloudOff className="w-5 h-5" />}>
      <div className="space-y-4">
        <p className="text-sm text-slate-300 leading-relaxed">Cet appareil n'est plus connecté à ton compte. Tes données sont toujours là, mais tes changements ne partent plus vers le cloud.</p>
        <SignInForm />
        <button className="btn-ghost w-full" onClick={() => cloud.signOut()}>Ne plus synchroniser cet appareil</button>
      </div>
    </Sheet>
  );
}

function StuckSheet({ open, onClose }) {
  const cloud = useCloud();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    const isDone = await cloud.syncNow();
    setBusy(false);
    if (isDone) { toast('Synchro rétablie'); onClose(); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Synchro en panne" icon={<AlertIcon className="w-5 h-5" />}
      footer={<button className="btn-primary w-full" onClick={retry} disabled={busy}><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> Réessayer</button>}>
      <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
        {cloud.error && <p role="status" className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-200">{cloud.error}</p>}
        <p>Tes changements sont bien enregistrés sur cet appareil. Ils partiront tout seuls dès que le serveur répondra.</p>
        {cloud.lastSync && <p>Dernière synchro réussie&nbsp;: <strong className="text-slate-100">{pointDate(cloud.lastSync)}</strong>.</p>}
        <p className="text-xs text-slate-400">Supabase met en pause un projet gratuit resté 7 jours sans activité&nbsp;: connecte-toi à supabase.com pour le relancer.</p>
      </div>
    </Sheet>
  );
}
