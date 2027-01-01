// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { loadState, clearAll, attachPersistence } from '../../src/state/persistence.js';
import { textsAside } from '../../src/state/unreadable.js';
import { createAppStore } from '../../src/state/store.js';
import { normalizeCatch } from '../../src/domain/catch.js';
import { normalizeHunt } from '../../src/domain/hunt.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { createCloudMemory } from '../../src/services/cloudMemory.js';
import { createCloudSync } from '../../src/state/cloudSync.js';
import { fakeDb } from './cloudLab.js';

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

/** Place prise dans le stockage : le navigateur compte les clés et les textes. */
const used = () => Object.keys(localStorage).reduce((n, k) => n + k.length + localStorage.getItem(k).length, 0);
/** Stockage limité à cette place, comme sur le téléphone. Renvoie de quoi lever la limite. */
function limitStorage(limit) {
  const { setItem } = Storage.prototype;
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function set(k, v) {
    const before = localStorage.getItem(k);
    if (used() + v.length + (before == null ? k.length : -before.length) > limit) throw new DOMException('plein', 'QuotaExceededError');
    setItem.call(this, k, v);
  });
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  return () => { full.mockRestore(); error.mockRestore(); };
}

describe('migration des anciennes sauvegardes', () => {
  it('v1 (app.jsx d\'origine) : objet par Pokémon, dates fr-FR, anciennes méthodes', () => {
    localStorage.setItem('shiny_tracker_data_v2', JSON.stringify({
      25: { caught: true, date: '12/05/2024', method: 'outbreak_sandwich', ball: 'ultra' },
      4: { caught: false },
      133: { caught: true, timestamp: Date.parse('2024-01-02T12:00:00'), method: 'pokeradar' }
    }));
    const s = loadState();
    expect(s.catches).toHaveLength(2);
    const pika = s.catches.find(c => c.key === '25');
    expect(pika.date).toBe('2024-05-12');
    expect(pika.method).toBe('sv_wild');
    expect(pika.opts).toEqual({ outbreak: true, sparkling: 3 });
    expect(s.catches.find(c => c.key === '133').method).toBe('radar');
    // Le nouveau format est écrit tout de suite, l'ancien est gardé en secours.
    expect(JSON.parse(localStorage.getItem('shp:catches'))).toHaveLength(2);
    expect(localStorage.getItem('shiny_tracker_data_v2')).not.toBe(null);
  });

  it('réglages : valeurs par défaut complétées', () => {
    localStorage.setItem('shp:settings', JSON.stringify({ haptics: false }));
    const s = loadState();
    expect(s.settings.haptics).toBe(false);
    expect(s.settings.myGames).toEqual(DEFAULT_SETTINGS.myGames);
    expect(s.settings.charmGames).toEqual({});
  });

  it('réglages et objectifs abîmés : l\'app s\'ouvre quand même', () => {
    localStorage.setItem('shp:settings', JSON.stringify({ myGames: 'sv', charmGames: null, density: 'x', defaultGame: 'constructor', sound: true, futur: 1 }));
    localStorage.setItem('shp:wishlist', '["25"]');
    localStorage.setItem('shp:ui', '"dex"');
    const s = loadState();
    expect(s.settings).toEqual({ ...DEFAULT_SETTINGS, sound: true, futur: 1 });
    expect(s.wishlist).toEqual({ 25: true });
    expect(s.ui).toEqual({});
  });

  it('captures : champs facultatifs conservés (dont « transféré dans HOME »)', () => {
    const c = normalizeCatch({ key: '506', game: 'bw', method: 'wild', inHome: true, nature: 'Timide', alpha: true });
    expect(c.inHome).toBe(true);
    expect(c.nature).toBe('Timide');
    expect(c.odds).toBe(8192);
    expect(normalizeCatch({ key: '1', game: 'Écarlate / Violet' }).game).toBe('sv');
  });

  it('chasses : taux saisi à la main conservé s\'il diffère du calcul', () => {
    const h = normalizeHunt({ targetId: '25', game: 'sv', method: 'wild', odds: 100 });
    expect(h.customOdds).toBe(100);
    expect(normalizeHunt({ targetId: '25', game: 'sv', method: 'sv_wild', odds: 4096, opts: {} }).customOdds).toBe(null);
    expect(normalizeHunt({})).toBe(null);
  });
});

describe('données illisibles (stockage du téléphone abîmé)', () => {
  const cut = JSON.stringify([{ id: 'a', key: '25', notes: 'coupée au milieu' }]).slice(0, 30);

  it('leur texte est mis de côté : ni le premier changement ni une réouverture ne l\'effacent', () => {
    localStorage.setItem('shp:catches', cut);
    localStorage.setItem('shp:hunts', JSON.stringify([{ id: 'h', targetId: '133', game: 'sv', method: 'sv_wild', count: 40 }]));
    localStorage.setItem('shp:shinies', JSON.stringify({ 1: { caught: true } })); // très ancienne version : ne prend pas la place
    const store = createAppStore(loadState());
    const { flush, detach } = attachPersistence(store);
    expect(store.getState().catches).toEqual([]);
    expect(store.getState().hunts).toMatchObject([{ id: 'h', count: 40 }]);
    store.getState().actions.addCatch('4');
    flush();
    detach();
    expect(textsAside()).toEqual({ 'shp:catches': cut });
    expect(loadState().catches.map(c => c.key)).toEqual(['4']);
    expect(textsAside()).toEqual({ 'shp:catches': cut });
    // Abîmé une deuxième fois, presque vide : le premier texte, le plus complet, reste.
    localStorage.setItem('shp:catches', '[{');
    loadState();
    expect(textsAside()).toEqual({ 'shp:catches': cut });
  });

  it('la version commune avec le cloud est oubliée : la synchro rend ces données au lieu de les y supprimer', () => {
    const link = { userId: 'u1', remoteStamp: 5, pushedStamp: 5, base: { catches: [], hunts: [], wishlist: {}, lists: [] } };
    createCloudMemory().save(link);
    localStorage.setItem('shp:catches', '[]');
    loadState();
    expect(createCloudMemory().load()).toMatchObject(link);
    localStorage.setItem('shp:catches', cut);
    loadState();
    expect(createCloudMemory().load()).toMatchObject({ userId: 'u1', remoteStamp: 0, base: null });
  });

  it('stockage plein : le texte garde sa place, et la version commune est quand même oubliée', () => {
    createCloudMemory().save({ userId: 'u1', remoteStamp: 5, base: { catches: [], hunts: [], wishlist: {}, lists: [] } });
    localStorage.setItem('shp:catches', cut);
    const free = limitStorage(used());
    loadState();
    free();
    expect(textsAside()).toEqual({ 'shp:catches': cut });
    expect(createCloudMemory().load()).toMatchObject({ remoteStamp: 0, base: null });
  });

  it('réglages illisibles : mis de côté eux aussi, sans toucher à la collection ni à la mémoire de la synchro', () => {
    const settings = JSON.stringify({ charm: true, myGames: ['sv', 'za'], charmGames: { sv: true } }).slice(0, 40);
    localStorage.setItem('shp:settings', settings);
    localStorage.setItem('shp:catches', JSON.stringify([{ id: 'a', key: '25' }]));
    createCloudMemory().save({ userId: 'u1', remoteStamp: 5, pushedStamp: 5, lastSync: 5, base: { catches: { a: 1 }, hunts: {}, lists: {}, wishlist: {} } });
    const memory = createCloudMemory().load();
    const state = loadState();
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(state.catches.map(c => c.key)).toEqual(['25']);
    expect(textsAside()).toEqual({ 'shp:settings': settings });
    expect(createCloudMemory().load()).toEqual(memory);
    const store = createAppStore(state);
    const { flush, detach } = attachPersistence(store);
    store.getState().actions.setSettings({ myGames: ['za'] });
    flush();
    detach();
    expect(loadState().settings.myGames).toEqual(['za']);
    expect(textsAside()).toEqual({ 'shp:settings': settings });
  });

  it('effacer cet appareil efface aussi le texte mis de côté', () => {
    localStorage.setItem('shp:lists', '[{');
    loadState();
    expect(textsAside()).toEqual({ 'shp:lists': '[{' });
    clearAll();
    expect(Object.keys({ ...localStorage })).toEqual(['shp:cloud-meta']);
  });
});

describe('effacement', () => {
  it('efface les données et la conversation de l\'assistant, pas la clé API', () => {
    localStorage.setItem('shp:catches', '[]');
    localStorage.setItem('shp:ai-chat', '{}');
    localStorage.setItem('shp:ai', '{"keys":{"gemini":"AIza"}}');
    clearAll();
    expect(localStorage.getItem('shp:catches')).toBe(null);
    expect(localStorage.getItem('shp:ai-chat')).toBe(null);
    expect(localStorage.getItem('shp:ai')).not.toBe(null);
  });
});

describe('sauvegarde automatique du store', () => {
  it('écrit seulement les tranches modifiées, regroupées après un court délai', () => {
    vi.useFakeTimers();
    try {
      const store = createAppStore(loadState());
      const { flush, detach } = attachPersistence(store, { delay: 250 });
      const { actions } = store.getState();
      actions.toggleWish('25');
      actions.toggleWish('133');
      expect(localStorage.getItem('shp:wishlist')).toBe(null);
      vi.advanceTimersByTime(250);
      expect(JSON.parse(localStorage.getItem('shp:wishlist'))).toEqual({ 25: true, 133: true });
      expect(localStorage.getItem('shp:catches')).toBe(null); // non modifiées : pas réécrites
      // Écriture immédiate (application en arrière-plan).
      actions.setUiValue('tab', 'stats');
      flush();
      expect(JSON.parse(localStorage.getItem('shp:ui')).tab).toBe('stats');
      detach();
      actions.toggleWish('4');
      vi.advanceTimersByTime(1000);
      expect(JSON.parse(localStorage.getItem('shp:wishlist'))['4']).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('app ouverte à deux endroits (app installée et onglet du navigateur)', () => {
  // Deux instances de l'app sur le même stockage, comme deux onglets.
  const open = () => {
    const store = createAppStore(loadState());
    const { flush, refresh, detach } = attachPersistence(store, { delay: 250 });
    return { store, get: store.getState, a: store.getState().actions, flush, refresh, detach };
  };
  const stored = key => JSON.parse(localStorage.getItem(`shp:${key}`));

  it('les captures faites dans l\'autre onglet sont reprises, puis conservées à l\'écriture suivante', () => {
    const app = open();
    const browser = open();
    app.a.addCatch('25');
    app.flush();
    browser.refresh(); // évènement « storage » ou retour au premier plan
    expect(browser.get().catches.map(c => c.key)).toEqual(['25']);
    browser.a.addCatch('133');
    browser.flush();
    app.refresh();
    expect(app.get().catches.map(c => c.key).sort()).toEqual(['133', '25']);
    expect(stored('catches')).toHaveLength(2);
    // Rien de reçu n'est réécrit ni annulable : l'annulation ne porte que sur les actions faites ici.
    expect(app.get().undoStack.map(u => u.label)).toEqual(['Capture ajoutée']);
  });

  it('même sans avoir été prévenu, un onglet n\'écrase jamais ce que l\'autre a enregistré', () => {
    const app = open();
    const h1 = app.a.createHunt({ targetId: '1', count: 10 });
    const h2 = app.a.createHunt({ targetId: '4', count: 20 });
    const c1 = app.a.addCatch('150');
    app.a.addCatch('151');
    app.flush();
    const browser = open();
    // Dans l'app : +5 sur une chasse, un shiny de plus, un autre supprimé, une option changée.
    for (let i = 0; i < 5; i++) app.a.increment(h1, 1);
    app.a.addCatch('25');
    app.a.removeCatch(c1);
    app.a.setSettings({ haptics: false });
    app.flush();
    // Dans le navigateur, sans relire : une autre chasse, un autre shiny, une autre option.
    browser.a.increment(h2, 1);
    browser.a.addCatch('133');
    browser.a.setSettings({ sound: true });
    browser.flush();
    expect(Object.fromEntries(stored('hunts').map(h => [h.targetId, h.count]))).toEqual({ 1: 15, 4: 21 });
    expect(stored('catches').map(c => c.key).sort()).toEqual(['133', '151', '25']);
    expect(stored('settings')).toMatchObject({ haptics: false, sound: true });
    expect(browser.get().catches).toHaveLength(3);
  });

  it('même chasse comptée et même liste remplie des deux côtés : tout s\'additionne', () => {
    const app = open();
    const id = app.a.createHunt({ targetId: '133', count: 100 });
    const list = app.a.createList({ name: 'À faire', keys: { 1: true } });
    app.flush();
    const browser = open();
    app.a.increment(id, 10, '+10 rencontres');
    app.a.setInList(list, ['4'], true);
    app.flush();
    browser.a.increment(id, 5, '+5 rencontres');
    browser.a.setInList(list, ['7'], true);
    browser.a.toggleInList(list, '1');
    browser.flush();
    app.refresh();
    for (const d of [app, browser]) {
      expect(d.get().hunts[0].count).toBe(115);
      expect(Object.keys(d.get().lists[0].keys)).toEqual(['4', '7']);
    }
    // Rien ne tourne en boucle : plus rien à reprendre ni à écrire.
    const before = localStorage.getItem('shp:hunts');
    browser.refresh();
    browser.flush();
    app.flush();
    expect(localStorage.getItem('shp:hunts')).toBe(before);
  });

  it('capture faite ici pendant que l\'autre onglet finit un échange : elle part aussi vers le cloud', async () => {
    vi.useFakeTimers();
    const wait = () => vi.setSystemTime(Date.now() + 200);
    // Déjà écrite sur l'appareil à la fin de cet échange, ou pas encore.
    for (const isWritten of [true, false]) {
      localStorage.clear();
      const db = fakeDb();
      const [app, browser] = [open(), open()].map(d => {
        const sync = createCloudSync(d.store, { disk: d, keepPoint: () => {}, isOnline: () => true });
        sync.connect(db.client, 'u1');
        return { ...d, sync };
      });
      app.a.addCatch('1');
      await app.sync.run();
      // Un autre appareil a écrit : l'échange rapporte quelque chose.
      db.row.client_stamp += 1;
      db.row.doc.catches.push({ ...db.row.doc.catches[0], id: 'pc', key: '4' });
      app.a.addCatch('7');
      db.beforeWrite = () => {
        wait();
        browser.a.addCatch('25');
        if (isWritten) browser.flush();
        wait();
      };
      await app.sync.run();
      for (const d of [browser, app]) await d.sync.run();
      expect(db.row.doc.catches.map(c => c.key).sort()).toEqual(['1', '25', '4', '7']);
    }
  });

  it('un stockage vidé ou illisible n\'efface pas les données en mémoire', () => {
    const app = open();
    app.a.addCatch('25');
    app.flush();
    localStorage.removeItem('shp:catches');
    app.refresh();
    expect(app.get().catches).toHaveLength(1);
    localStorage.setItem('shp:catches', '[{"id":');
    app.refresh();
    expect(app.get().catches).toHaveLength(1);
    app.a.addCatch('133');
    app.flush();
    expect(stored('catches')).toHaveLength(2);
  });
});

describe('écriture impossible', () => {
  it('signalée, puis retentée : rien n\'est perdu quand la place revient', () => {
    const store = createAppStore(loadState());
    const { flush } = attachPersistence(store, { delay: 250 });
    const { addCatch, setUiValue } = store.getState().actions;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('plein', 'QuotaExceededError'); });
    addCatch('25');
    flush();
    expect(store.getState().saveFailed).toBe(true);
    setItem.mockRestore();
    error.mockRestore();
    // Un simple changement d'onglet suffit : l'écriture ratée repart avec lui.
    setUiValue('tab', 'stats');
    flush();
    expect(store.getState().saveFailed).toBe(false);
    expect(JSON.parse(localStorage.getItem('shp:catches')).map(c => c.key)).toEqual(['25']);
  });

  it('stockage plein : la mémoire de la synchro cède sa place, et garde de quoi reconnaître les suppressions', () => {
    const synced = Array.from({ length: 200 }, (_, i) => normalizeCatch({ id: `c${i}`, key: '25', updatedAt: 5 + i }));
    const memory = createCloudMemory();
    memory.save({ userId: 'u1', remoteStamp: 9, base: { catches: synced, hunts: [], wishlist: {}, lists: [] } });
    const store = createAppStore({ ...loadState(), catches: synced });
    const { flush } = attachPersistence(store);
    // Une place déjà presque prise par la version commune.
    const free = limitStorage(used() + 30_000);
    store.getState().actions.addCatch('133');
    flush();
    free();
    expect(store.getState().saveFailed).toBe(false);
    expect(JSON.parse(localStorage.getItem('shp:catches'))).toHaveLength(201);
    expect(createCloudMemory().load().base.catches).toMatchObject({ c0: 5, c199: 204 });
  });

  it('stockage plein : la conversation de l\'assistant laisse sa place aux captures', () => {
    localStorage.setItem('shp:ai-chat', 'x'.repeat(5000));
    const free = limitStorage(5100);
    const store = createAppStore();
    const { detach } = attachPersistence(store);
    store.getState().actions.addCatch('25');
    detach();
    free();
    expect(JSON.parse(localStorage.getItem('shp:catches'))).toHaveLength(1);
    expect(localStorage.getItem('shp:ai-chat')).toBe(null);
    expect(store.getState().saveFailed).toBe(false);
  });
});
