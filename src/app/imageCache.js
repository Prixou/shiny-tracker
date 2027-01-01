// Images gardées hors ligne par les anciennes versions de l'app : le service worker a noté leurs adresses et libéré
// leur place (public/sw-images.js). On les retélécharge ici, petit à petit, à travers le service worker, qui les
// range dans son nouveau cache : ce qui avait été vu reste disponible hors ligne.

const OLD_CACHE = 'sprites';
const TODO_CACHE = 'images-a-reprendre';
const TODO = 'liste';
const AT_ONCE = 4;

/** Reprend les images d'une ancienne version ; ce qui n'a pas pu l'être (hors ligne, serveur chargé) attend le prochain démarrage. */
export async function moveOldImages() {
  // Page affichée sans service worker : rien ne serait gardé.
  if (!('caches' in window) || !navigator.serviceWorker?.controller) return;
  // Restes d'une page de l'ancienne version encore ouverte pendant la mise à jour.
  await caches.delete(OLD_CACHE);
  if (!(await caches.has(TODO_CACHE))) return;
  const todo = await caches.open(TODO_CACHE);
  /** @type {string[]} */
  const urls = await todo.match(TODO).then(res => res?.json()) || [];
  let stopped = false;
  const next = async () => {
    while (urls.length && !stopped) {
      const url = urls.pop();
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' }).catch(() => null);
      // 404 : cette image n'existe pas, il n'y avait qu'une page d'erreur à sa place.
      if (res?.ok || res?.status === 404) continue;
      urls.push(url);
      stopped = true;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  if (stopped) await todo.put(TODO, new Response(JSON.stringify(urls)));
  else await caches.delete(TODO_CACHE);
}
