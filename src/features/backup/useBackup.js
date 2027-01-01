import { useMemo } from 'react';
import { useActions, useStoreApi } from '../../state/StoreProvider.jsx';
import { backupFilename, buildExport } from '../../domain/backup.js';
import { copyText, downloadFile, shareFile } from '../../lib/share.js';

/** Sauvegardes qui sortent de l'app : fichier, partage, copie. Chacune remet à jour « Dernière sauvegarde ». */
export function useBackup() {
  const store = useStoreApi();
  const { setUiValue } = useActions();
  return useMemo(() => {
    const json = () => JSON.stringify(buildExport(store.getState()), null, 1);
    const note = () => setUiValue('lastBackup', Date.now());
    return {
      saveFile() {
        downloadFile(backupFilename(), json());
        note();
      },
      /** Renvoie ce qui s'est passé : 'shared', 'cancelled' ou 'downloaded'. */
      async share() {
        const result = await shareFile(backupFilename(), json());
        if (result !== 'cancelled') note();
        return result;
      },
      async copy() {
        const isCopied = await copyText(json());
        if (isCopied) note();
        return isCopied;
      }
    };
  }, [store, setUiValue]);
}
