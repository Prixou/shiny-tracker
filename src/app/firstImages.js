// Premier lancement : les premières images s'affichent pendant que le service worker s'installe, il ne les a donc pas
// gardées. Dès qu'il prend la main, on les redemande à travers lui, et elles restent disponibles hors ligne.

/** Le serveur d'images refuse les rafales. */
const AT_ONCE = 4;

/** À appeler au démarrage. Sans effet aux lancements suivants : le service worker voit alors passer toutes les images. */
export function keepFirstImages() {
  const worker = navigator.serviceWorker;
  if (!worker || worker.controller) return;
  worker.addEventListener('controllerchange', () => {
    /** @type {string[]} */
    const urls = [];
    let running = 0;
    const next = async () => {
      running++;
      while (urls.length) await fetch(urls.shift(), { mode: 'cors', credentials: 'omit' }).catch(() => {});
      running--;
    };
    const keep = ({ naturalWidth, currentSrc: url }) => {
      // Les images de l'app elle-même sont déjà gardées avec elle.
      if (!naturalWidth || !url.startsWith('http') || url.startsWith(location.origin)) return;
      urls.push(url);
      if (running < AT_ONCE) next();
    };
    for (const img of document.images) {
      if (img.complete) keep(img);
      else img.addEventListener('load', () => keep(img), { once: true });
    }
  }, { once: true });
}
