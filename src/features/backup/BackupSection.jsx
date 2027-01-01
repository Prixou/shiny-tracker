import { Copy, Download, Share2 } from 'lucide-react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { BACKUP_DAYS, backupAge, daysSinceBackup } from '../../domain/backup.js';
import { countOf, fmtNumber } from '../../lib/format.js';
import { useToast } from '../../ui/index.js';
import { useBackup } from './useBackup.js';

/** Enregistrer ou partager ses données, avec la date de la dernière fois. */
export default function BackupSection() {
  const { catches, hunts, lastBackup } = useAppState(s => ({ catches: s.catches.length, hunts: s.hunts.length, lastBackup: s.ui.lastBackup }));
  const backup = useBackup();
  const toast = useToast();
  const days = daysSinceBackup(lastBackup);
  const isOld = catches + hunts > 0 && (days == null || days > BACKUP_DAYS);

  const share = async () => {
    if (await backup.share() === 'downloaded') toast('Partage impossible ici\u00a0: fichier téléchargé', { type: 'info', duration: 4500 });
  };

  return (
    <section className="card p-4 space-y-3">
      <h3 className="label-caps flex items-center gap-2"><Download className="w-4 h-4" /> Sauvegarder</h3>
      <p className="text-sm text-slate-400">
        {fmtNumber(catches)} shiny et {countOf(hunts, 'chasses')} sur cet appareil.
        {' '}<span className={isOld ? 'text-amber-300' : 'text-slate-300'}>Dernière sauvegarde&nbsp;: {backupAge(days)}.</span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={() => { backup.saveFile(); toast('Fichier de sauvegarde téléchargé'); }}>
          <Download className="w-4 h-4" /> Fichier
        </button>
        {typeof navigator.canShare === 'function' ? (
          <button className="btn-secondary" onClick={share}><Share2 className="w-4 h-4" /> Partager</button>
        ) : (
          <button className="btn-secondary" onClick={async () => toast((await backup.copy()) ? 'Sauvegarde copiée' : 'Copie impossible', { type: 'info' })}><Copy className="w-4 h-4" /> Copier</button>
        )}
      </div>
    </section>
  );
}
