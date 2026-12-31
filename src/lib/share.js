// Partage et téléchargement de fichiers, presse-papiers (API du navigateur).

export function downloadFile(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Partage un texte sous forme de fichier (Drive, e-mail…). Chrome sur Android refuse les fichiers .json, sans que
 * `canShare` le dise : le même contenu part en .txt, que l'import accepte aussi. Partage impossible : le fichier est
 * téléchargé.
 * @param {string} filename
 * @param {string} text
 * @returns {Promise<'shared' | 'cancelled' | 'downloaded'>}
 */
export async function shareFile(filename, text) {
  const file = new File([text], filename.replace(/\.json$/, '.txt'), { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Shiny Hunter Pro' });
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
      console.warn('Partage refusé', e);
    }
  }
  downloadFile(filename, text);
  return 'downloaded';
}

/** Adresse de l'app, sans l'onglet ni le lien d'import qui la suivent parfois. */
export const appUrl = () => window.location.origin + window.location.pathname;

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
