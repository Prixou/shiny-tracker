import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { downloadImages, missingImages, offlineImages } from '../../src/services/offlineImages.js';
import { POKE_BALLS, POKEMON_TYPES } from '../../src/data/constants.js';
import { POKEDEX, artworkUrl, spriteUrl } from '../../src/data/pokedex.js';

const ALL = offlineImages();
let kept;
let asked;
/** Réponse du serveur d'images pour cette adresse ; `null` : réseau coupé. */
let answer;
/** Nombre d'images que l'appareil peut garder. */
let room;

beforeEach(() => {
  vi.useFakeTimers();
  kept = new Set();
  asked = [];
  answer = () => 200;
  room = Infinity;
  const put = async url => {
    if (kept.size >= room) throw new DOMException('plein', 'QuotaExceededError');
    kept.add(url);
  };
  vi.stubGlobal('caches', { open: async () => ({ keys: async () => [...kept].map(url => ({ url })), put }) });
  vi.stubGlobal('navigator', { onLine: true, serviceWorker: { controller: {} } });
  vi.stubGlobal('fetch', async url => {
    asked.push(url);
    const status = answer(url, asked.length);
    if (status == null) throw new TypeError('Failed to fetch');
    // Le service worker range seul les bonnes réponses.
    if (status === 200 && navigator.serviceWorker.controller) setTimeout(() => kept.add(url), 50);
    return { ok: status === 200, status };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Laisse passer les courtes attentes du rangement. */
const finished = async promise => { await vi.runAllTimersAsync(); return promise; };

describe('images du mode hors ligne', () => {
  it('toutes celles des listes et des fiches : Pokémon, variantes, femelles, Balls et types, sans doublon', () => {
    const all = new Set(ALL);
    expect(all.size).toBe(ALL.length);
    // Chaque Pokémon a la sienne ; à ces deux adresses, il n'y a pas de petit sprite : l'illustration le remplace.
    const isAbsent = url => /\/pokemon\/shiny\/female\/(902|916)\.png$/.test(url);
    expect(ALL.filter(isAbsent)).toEqual([]);
    expect(POKEDEX.filter(p => !all.has(isAbsent(spriteUrl(p)) ? artworkUrl(p) : spriteUrl(p))).map(p => p.key)).toEqual([]);
    expect(ALL.filter(u => u.includes('pokemon-type-svg-icons'))).toHaveLength(18);
    expect(POKEMON_TYPES).toHaveLength(18);
    expect(ALL.filter(u => u.includes('/items/')).length).toBeGreaterThan(POKE_BALLS.length / 2);
  });

  it('une image sur trois refusée : les manquantes sont connues, et elles seules sont redemandées', async () => {
    const urls = ALL.slice(0, 60);
    answer = url => (urls.indexOf(url) % 3 === 0 ? 429 : 200);
    const progress = vi.fn();
    const missing = await finished(downloadImages(urls, progress));
    expect(missing).toHaveLength(20);
    expect(progress).toHaveBeenLastCalledWith(60);
    asked = [];
    answer = () => 200;
    expect(await finished(downloadImages(missing))).toEqual([]);
    expect(asked).toHaveLength(20);
    expect(await missingImages(urls)).toEqual([]);
  });

  it('une image reçue mais pas rangée compte comme manquante', async () => {
    const urls = ALL.slice(0, 10);
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200 }));
    expect(await finished(downloadImages(urls))).toEqual(urls);
  });

  it('première visite, sans service worker aux commandes : la page range elle-même', async () => {
    navigator.serviceWorker.controller = null;
    expect(await finished(downloadImages(ALL.slice(0, 10)))).toEqual([]);
    expect(kept.size).toBe(10);
  });

  it('téléphone plein : ce qui est déjà rangé est compté, et on n\'insiste pas', async () => {
    navigator.serviceWorker.controller = null;
    room = 40;
    const missing = await finished(downloadImages(ALL));
    expect(missing).toHaveLength(ALL.length - 40);
    expect(asked.length).toBeLessThan(100);
  });

  it('réseau perdu ou serveur chargé : on n\'insiste pas sur les 1 600 images', async () => {
    answer = (_, n) => (n <= 100 ? 200 : null);
    const missing = await finished(downloadImages(ALL));
    expect(missing).toHaveLength(ALL.length - 100);
    expect(asked.length).toBeLessThan(150);
    asked = [];
    navigator.onLine = false;
    await finished(downloadImages(missing));
    expect(asked).toEqual([]);
  });

  it('sans cache dans le navigateur : tout manque, sans erreur', async () => {
    vi.stubGlobal('caches', undefined);
    delete globalThis.caches;
    expect(await missingImages(ALL)).toBe(ALL);
  });
});
