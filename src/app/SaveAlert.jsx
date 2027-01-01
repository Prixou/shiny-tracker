import { Download } from 'lucide-react';
import { useAppState } from '../state/StoreProvider.jsx';
import { useBackup } from '../features/backup/useBackup.js';
import AlertCard from './AlertCard.jsx';

/** Prévient quand l'appareil n'enregistre plus rien (stockage plein ou bloqué) : sinon tout serait perdu à la fermeture. */
export default function SaveAlert() {
  const failed = useAppState(s => s.saveFailed);
  const { saveFile } = useBackup();
  if (!failed) return null;
  return (
    <AlertCard title="Tes changements ne s'enregistrent plus"
      text="Le stockage du navigateur est plein ou bloqué. Enregistre une sauvegarde avant de fermer l'app, puis libère de la place sur le téléphone.">
      <button className="btn-secondary w-full" onClick={saveFile}><Download className="w-4 h-4" /> Enregistrer une sauvegarde</button>
    </AlertCard>
  );
}
