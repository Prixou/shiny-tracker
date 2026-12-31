import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// BASE_PATH permet l'hébergement dans un sous-dossier (ex. GitHub Pages : /shiny-tracker/).
const base = process.env.BASE_PATH || '/';

/** Début de l'identifiant du commit construit ('' hors d'un dépôt git). */
function commit() {
  try {
    return (process.env.GITHUB_SHA || execSync('git rev-parse HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).slice(0, 7);
  } catch {
    return '';
  }
}

/**
 * Raccourcis de l'icône (appui long). Android n'affiche que les trois premiers. Panneaux possibles après `ouvrir=` :
 * START_PANELS dans src/app/navigation.js.
 */
const shortcuts = [
  { name: 'Compteur de chasse', short_name: 'Chasses', url: '?tab=hunts' },
  { name: 'Que chasser ce soir\u00a0?', short_name: 'Ce soir', url: '?tab=hunts&ouvrir=ce-soir' },
  { name: 'Nouvelle chasse', short_name: 'Nouvelle', url: '?tab=hunts&ouvrir=nouvelle-chasse' },
  { name: 'Pokédex shiny', short_name: 'Pokédex', url: '?tab=dex' }
].map(s => ({ ...s, url: base + s.url, icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] }));

export default defineConfig({
  base,
  build: { chunkSizeWarningLimit: 700 },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Affichés dans les Réglages : le numéro de version change rarement, pas la date ni le commit.
    __BUILD__: JSON.stringify({ date: new Date().toISOString().slice(0, 10), commit: commit() })
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Shiny Hunter Pro',
        short_name: 'Shiny Hunter',
        description: 'Pokédex shiny, compteur de rencontres, journal et statistiques de chasse aux Pokémon chromatiques.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#020617',
        theme_color: '#020617',
        categories: ['games', 'utilities'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        shortcuts
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Libère la place prise par les images des anciennes versions, avant d'installer celle-ci.
        importScripts: ['sw-images.js'],
        // Les bibliothèques de l'assistant IA (≈ 600 Ko) ne sont téléchargées qu'à la première utilisation.
        globIgnores: ['**/assets/claude-*.js', '**/assets/gemini-*.js', 'sw-images.js'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/(claude|gemini)-[\w-]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'assistant', expiration: { maxEntries: 10 } }
          },
          {
            urlPattern: ({ url }) => url.hostname === 'raw.githubusercontent.com',
            handler: 'CacheFirst',
            // Seules les vraies images sont gardées (200) : jamais une erreur du serveur, ni une réponse illisible.
            // L'ancien cache « sprites » les acceptait : voir public/sw-images.js.
            options: {
              cacheName: 'images',
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 365, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] }
            }
          }
        ]
      }
    })
  ]
});
