import { useState } from 'react';
import { Cloud, CloudAlert, LogOut, RefreshCw, Settings2 } from 'lucide-react';
import { useCloud } from '../../state/cloud.jsx';
import { pointDate } from '../../domain/restorePoints.js';
import { useToast } from '../../ui/index.js';
import ServerSheet from './ServerSheet.jsx';
import SignInForm from './SignInForm.jsx';

const STATUS = {
  loading: { label: 'Connexion au serveur…', cls: 'text-slate-400' },
  idle: { label: 'Synchronisé', cls: 'text-emerald-300' },
  syncing: { label: 'Synchronisation…', cls: 'text-amber-300' },
  offline: { label: 'Hors ligne\u00a0: envoi au retour du réseau', cls: 'text-slate-400' },
  conflict: { label: 'En pause\u00a0: à toi de décider', cls: 'text-amber-300' },
  error: { label: 'En panne\u00a0: rien ne part vers le cloud', cls: 'text-rose-300' }
};

/** Compte cloud de l'appareil : serveur, connexion, état de la synchro. */
export default function CloudSection() {
  const cloud = useCloud();
  const toast = useToast();
  const [showServer, setShowServer] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const { status } = cloud;

  const leave = async () => {
    setIsLeaving(true);
    try { await cloud.signOut(); } catch (e) { toast(e.message || 'Erreur', { type: 'error' }); } finally { setIsLeaving(false); }
  };

  // Écrit en toutes lettres quand la synchro est en panne : le message d'erreur y renvoie.
  const configure = <button className="btn-secondary w-full" onClick={() => setShowServer(true)}><Settings2 className="w-4 h-4" /> Configurer le serveur</button>;

  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-center justify-between min-h-5">
        <h3 className="label-caps flex items-center gap-2"><Cloud className="w-4 h-4" /> Synchronisation cloud</h3>
        {cloud.config && status !== 'error' && (
          <button onClick={() => setShowServer(true)} className="icon-btn -my-3 -mr-2 text-slate-400" aria-label="Configurer le serveur"><Settings2 className="w-4 h-4" /></button>
        )}
      </div>

      {status === 'off' && (
        <>
          <p className="text-sm text-slate-400">Retrouve tes données en direct sur ton téléphone et ton PC avec un compte. Il faut d'abord relier l'app à un projet Supabase gratuit&nbsp;: les étapes sont données ici.</p>
          {configure}
        </>
      )}
      {status === 'signedOut' && <SignInForm />}
      {status !== 'off' && status !== 'signedOut' && (
        <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-sm">
          {cloud.user && <div className="font-bold text-slate-100 truncate">{cloud.user.email}</div>}
          <div className={`text-xs ${STATUS[status].cls}`}>
            {STATUS[status].label}{status === 'idle' && cloud.lastSync ? ` · ${pointDate(cloud.lastSync)}` : ''}
          </div>
          {status !== 'idle' && status !== 'syncing' && cloud.lastSync && <div className="text-xs text-slate-400 mt-1">Dernière synchro réussie&nbsp;: {pointDate(cloud.lastSync)}</div>}
          {cloud.error && <div className="text-xs text-rose-300 mt-1">{cloud.error}</div>}
        </div>
      )}
      {status === 'conflict' && <button className="btn-primary w-full" onClick={cloud.openDecision}><CloudAlert className="w-4 h-4" /> Décider</button>}
      {cloud.user ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
            <button className="btn-secondary" onClick={cloud.syncNow} disabled={status === 'syncing'}><RefreshCw className={`w-4 h-4 ${status === 'syncing' ? 'animate-spin' : ''}`} /> Synchroniser</button>
            <button className="btn-secondary" onClick={leave} disabled={isLeaving}><LogOut className="w-4 h-4" /> Déconnexion</button>
          </div>
          {status !== 'conflict' && status !== 'error' && (
            <p className="text-xs text-slate-400">Tes changements partent tout seuls. Une chasse ou une liste avancée sur deux appareils garde ce que chacun a ajouté.</p>
          )}
        </>
      ) : status === 'error' && <button className="btn-secondary w-full" onClick={cloud.syncNow}><RefreshCw className="w-4 h-4" /> Réessayer</button>}
      {status === 'error' && configure}

      <ServerSheet open={showServer} onClose={() => setShowServer(false)} />
    </section>
  );
}
