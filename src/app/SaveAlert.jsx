import { AlertTriangle, Download } from 'lucide-react';
import { useAppState } from '../state/StoreProvider.jsx';
import { useBackup } from '../features/backup/useBackup.js';

/** Prévient quand l'appareil n'enregistre plus rien (stockage plein ou bloqué) : sinon tout serait perdu à la fermeture. */
export default function SaveAlert() {
  const failed = useAppState(s => s.saveFailed);
  const { saveFile } = useBackup();
  if (!failed) return null;
  return (
    <div role="alert" className="mb-4 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-3">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0 text-rose-300 mt-0.5" />
        <div className="min-w-0 text-sm text-rose-100">
          <div className="font-black">Tes changements ne s'enregistrent plus</div>
          <p className="mt-1 text-rose-200">Le stockage du navigateur est plein ou bloqué. Enregistre une sauvegarde avant de fermer l'app, puis libère de la place sur le téléphone.</p>
        </div>
      </div>
      <button className="btn-secondary w-full" onClick={saveFile}><Download className="w-4 h-4" /> Enregistrer une sauvegarde</button>
    </div>
  );
}
