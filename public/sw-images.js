// Ajouté au service worker (voir vite.config.js) : s'exécute quand une nouvelle version s'installe.
// Les anciennes versions gardaient les images dans le cache « sprites » sans que leur contenu soit lisible :
// Chrome comptait environ 7 Mo pour chacune, au point de refuser l'installation des mises à jour. On note leurs
// adresses et on libère la place ; l'app les retélécharge ensuite en douceur (src/app/imageCache.js).
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (!(await caches.has('sprites'))) return;
    const old = await caches.open('sprites');
    const requests = await old.keys();
    const urls = requests.map(request => request.url);
    // Une par une : supprimer le cache d'un bloc ne rend la place que bien plus tard (tant qu'une page l'utilise).
    await Promise.all(requests.map(request => old.delete(request)));
    await caches.delete('sprites');
    // Une installation ratée laisse l'ancienne version ranger d'autres images : la liste déjà notée est complétée.
    const todo = await caches.open('images-a-reprendre');
    const noted = await todo.match('liste').then(res => res?.json()) || [];
    await todo.put('liste', new Response(JSON.stringify([...new Set([...noted, ...urls])])));
  })());
});
