import { useEffect, useState } from 'react';

/** Attentes avant de réessayer une image qui n'a pas pu se charger (coupure de réseau, serveur chargé). */
const RETRY_AFTER = [5_000, 30_000];

/**
 * Image prise sur le web. Un échec n'est pas définitif : nouvel essai au retour du réseau et un peu plus tard,
 * en coulisses, pendant que le dessin de remplacement reste affiché.
 * `crossOrigin` permet au service worker de savoir si l'image est la bonne : sans lui, une page d'erreur serait
 * gardée comme une image, et Chrome compterait plusieurs Mo de stockage par image.
 * @param {string} url
 * @returns {{ failed: boolean, img: { src: string, crossOrigin: 'anonymous', draggable: false, onError: () => void } }}
 */
export function useRemoteImage(url) {
  const [failedUrl, setFailedUrl] = useState(/** @type {string | null} */ (null));
  const failed = failedUrl === url;
  useEffect(() => {
    if (!failed) return;
    const retry = () => {
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => setFailedUrl(null);
      probe.src = url;
    };
    const timers = RETRY_AFTER.map(ms => setTimeout(retry, ms));
    window.addEventListener('online', retry);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('online', retry);
    };
  }, [failed, url]);
  return { failed, img: { src: url, crossOrigin: 'anonymous', draggable: false, onError: () => setFailedUrl(url) } };
}
