import LZString from 'lz-string';
import { describe, it, expect } from 'vitest';
import { buildExport, parseImport, encodeCompact } from '../../src/domain/backup.js';
import { NO_DATA } from '../../src/domain/appData.js';
import { mergeData, mergeImport } from '../../src/domain/sync.js';
import { createCatch } from '../../src/domain/catch.js';
import { createHunt, huntElapsed, huntTotal } from '../../src/domain/hunt.js';
import { createList } from '../../src/domain/lists.js';

const catches = [
  { id: 'c1', key: '25', date: '2026-10-01', method: 'sv_wild', ball: 'pokeball', game: 'sv', count: 120, odds: 512, elapsedMs: 3600000, nickname: 'Pika', updatedAt: 10 },
  { id: 'c2', key: '506', date: '2026-09-01', method: 'wild', ball: 'poke', game: 'bw', count: 0, odds: 8192, elapsedMs: 0, updatedAt: 10, inHome: true }
];
const hunts = [{ id: 'h1', targetId: '133', game: 'xy', method: 'radar', opts: {}, charm: true, count: 12, step: 1, phases: [], elapsedMs: 60000, startedAt: 123, status: 'active', updatedAt: 10 }];
const data = { catches, hunts, wishlist: { 448: true }, lists: [{ id: 'l1', name: 'Avant la Banque', emoji: '⏳', keys: { 506: true } }], settings: { charm: true } };

describe('sauvegarde et restauration', () => {
  it('l\'export complet se relit à l\'identique (sans chrono en cours)', () => {
    const back = parseImport(JSON.stringify(buildExport(data)));
    expect(back.catches.map(c => c.id)).toEqual(['c1', 'c2']);
    expect(back.catches[1].inHome).toBe(true);
    expect(back.hunts[0].startedAt).toBe(null);
    expect(back.wishlist).toEqual({ 448: true });
    expect(back.lists[0].name).toBe('Avant la Banque');
  });

  it('le format compact (QR code, lien) garde l\'essentiel', () => {
    const code = encodeCompact(data);
    for (const input of [code, `https://exemple.fr/#import=${code}`]) {
      const back = parseImport(input);
      expect(back.catches.map(c => [c.key, c.date, c.count, c.odds])).toEqual([['25', '2026-10-01', 120, 512], ['506', '2026-09-01', 0, 8192]]);
      expect(back.catches[0].nickname).toBe('Pika');
      expect(back.hunts[0].targetId).toBe('133');
      expect(back.lists[0].keys).toEqual({ 506: true });
    }
  });

  it('un lien d\'import cité dans une note n\'est pas pris pour la sauvegarde', () => {
    const file = buildExport({ ...data, catches: [{ ...data.catches[0], notes: `reçu par https://exemple.fr/#import=${encodeCompact(data)}` }] });
    expect(parseImport(JSON.stringify(file))).toMatchObject({ partial: false, catches: [{ id: data.catches[0].id }] });
  });

  it('refuse un contenu vide ou illisible', () => {
    for (const text of ['n\'importe quoi', '', '{"catches":[{"id":"a"', '[1, 2]', 'https://exemple.fr/#import=coupe', LZString.compressToEncodedURIComponent('{"c":3,"s":5}')]) {
      expect(() => parseImport(text), text).toThrow('vérifie que le fichier ou le code est complet');
    }
    for (const data of ['{}', { catches: [null] }, { settings: { haptics: false } }]) expect(() => parseImport(data)).toThrow('ni shiny, ni chasse, ni liste');
  });
});

describe('QR code ou lien importé sur un appareil déjà rempli', () => {
  const T = 1_700_000_000_000;
  const phone = {
    catches: [{ ...catches[0], date: '2023-11-14', notes: 'Au bord du lac', nature: 'Timide', updatedAt: T - 3600_000 }],
    hunts: [{ ...hunts[0], count: 50, startedAt: null, notes: 'Zone 3', updatedAt: T, createdAt: 1, phases: [{ count: 80, at: T - 60_000, key: '25', note: 'fui' }] }],
    wishlist: {}, lists: [{ id: 'l1', name: 'Nouveau nom', emoji: '⏳', keys: {}, updatedAt: T }]
  };
  const scan = other => mergeImport(phone, parseImport(encodeCompact(other)));

  it('données plus anciennes : rien ne change, ni les notes ni les détails', () => {
    const old = { ...phone, hunts: [{ ...phone.hunts[0], count: 12, phases: [], updatedAt: T - 60_000 }], lists: [{ ...phone.lists[0], name: 'Ancien nom', updatedAt: T - 60_000 }] };
    expect(scan(old)).toEqual(phone);
  });

  it('chasse plus avancée ailleurs : compteur et phases repris, notes gardées', () => {
    const pc = { ...phone, hunts: [{ ...phone.hunts[0], count: 7, notes: '', updatedAt: T + 60_000, phases: [{ ...phone.hunts[0].phases[0], note: '' }, { count: 90, at: T, key: '', note: '' }] }] };
    const [h] = scan(pc).hunts;
    expect(h).toMatchObject({ count: 7, notes: 'Zone 3', createdAt: 1 });
    expect(h.phases).toEqual([phone.hunts[0].phases[0], { count: 90, at: T, key: '', note: '' }]);
  });

  it('ancien lien, sans date de modification : la chasse de l\'appareil est gardée', () => {
    const link = parseImport(encodeCompact({ ...phone, hunts: [{ ...phone.hunts[0], count: 1, updatedAt: 0 }] }));
    expect(mergeImport(phone, link).hunts[0].count).toBe(50);
    expect(mergeImport({ ...phone, hunts: [] }, link).hunts[0].count).toBe(1); // absente d'ici : ajoutée
  });
});

describe('sauvegarde fusionnée avec les données de cet appareil', () => {
  const T = 1_700_000_000_000;
  const file = () => parseImport(JSON.stringify(buildExport({
    ...NO_DATA,
    hunts: [
      { ...createHunt({ targetId: '25', count: 230 }, { now: T }), id: 'h1' },
      { ...createHunt({ targetId: '133', count: 12 }, { now: T }), id: 'h2', phases: [{ count: 41, at: T, key: '16', note: 'erreur' }] }
    ],
    lists: [{ ...createList({ name: 'Équipe', keys: { 1: true, 2: true } }, T), id: 'l1' }],
    wishlist: { 150: true }
  })));
  /** Compteur corrigé, phase et Pokémon de la liste retirés depuis la sauvegarde. */
  const corrected = at => {
    const { hunts, lists } = file();
    return { ...NO_DATA, hunts: [{ ...hunts[0], count: 24, updatedAt: at }, { ...hunts[1], count: 13, phases: [], updatedAt: at }], lists: [{ ...lists[0], keys: { 1: true }, updatedAt: at }] };
  };

  it('ancienne sauvegarde : corrections gardées, ce qui manque ajouté', () => {
    const mine = corrected(T + 60_000);
    expect(mergeImport(mine, file())).toEqual({ ...mine, wishlist: { 150: true } });
  });

  it('sauvegarde plus récente : ses chasses et ses listes remplacent celles d\'ici', () => {
    const { hunts, lists } = file();
    expect(mergeImport(corrected(T - 60_000), file())).toMatchObject({ hunts, lists });
  });
});

describe('fusion de deux appareils', () => {
  it('la version modifiée le plus récemment gagne, sans doublon', () => {
    const current = { catches, hunts, wishlist: { 448: true }, lists: [] };
    const incoming = {
      catches: [{ ...catches[0], nickname: 'Nouveau', updatedAt: 20 }, { ...catches[1], updatedAt: 5, inHome: false }, { id: 'c3', key: '1', date: '2026-10-02', ball: 'poke', count: 5, updatedAt: 1 }],
      hunts: [{ ...hunts[0], count: 30, startedAt: null, updatedAt: 20 }],
      wishlist: { 1: true },
      lists: []
    };
    const merged = mergeData(current, incoming);
    expect(merged.catches).toHaveLength(3);
    expect(merged.catches.find(c => c.id === 'c1').nickname).toBe('Nouveau');
    expect(merged.catches.find(c => c.id === 'c2').inHome).toBe(true);
    // Le chrono qui tourne sur cet appareil n'est pas arrêté par une version distante plus récente.
    expect(merged.hunts[0]).toMatchObject({ count: 30, startedAt: 123 });
    expect(merged.wishlist).toEqual({ 448: true, 1: true });
  });

  it('un deuxième exemplaire du même Pokémon, le même jour ou sans date, n\'est jamais pris pour un doublon', () => {
    const a = createCatch('129', { date: '2026-10-05' });
    const b = createCatch('129', { date: '2026-10-05', nickname: 'Deuxième', notes: 'le vrai', game: 'xy' });
    const undated = ['X', 'Y'].map(id => ({ ...createCatch('25', { date: '', timestamp: 0 }), id }));
    const only = (...list) => ({ catches: list, hunts: [], wishlist: {}, lists: [] });
    expect(mergeData(only(a), only(b, a)).catches.map(c => c.nickname).sort()).toEqual(['', 'Deuxième']);
    expect(mergeData(only(undated[0]), only(undated[1])).catches).toHaveLength(2);
    // Même chose par un fichier de sauvegarde ou un lien, qui portent les identifiants.
    for (const file of [JSON.stringify(buildExport(only(b, a))), encodeCompact(only(b, a))]) {
      expect(mergeData(only(a), parseImport(file)).catches).toHaveLength(2);
    }
  });

  it('fichier où une même capture figure deux fois : une seule est ajoutée', () => {
    const { catches: found } = mergeData(NO_DATA, { ...NO_DATA, catches: [{ ...catches[0], notes: 'avant' }, { ...catches[0], notes: 'après' }] });
    expect(found.map(c => c.notes)).toEqual(['après']);
  });

  it('anciens fichiers sans identifiant : réimportés, ils n\'ajoutent que ce qui manque', () => {
    const v1 = { 25: { caught: true, date: '12/05/2024', timestamp: Date.parse('2024-05-12T18:00:00Z'), method: 'wild', ball: 'loveball', count: 320 } };
    const file = JSON.stringify({ shinyState: { ...v1, 133: { caught: true, date: '01/02/2025', method: 'wild', ball: 'pokeball' } } });
    const here = parseImport(JSON.stringify({ shinyState: v1 }));
    // Depuis, la fiche a été corrigée ici : la réimporter ne la double pas et n'y touche pas.
    const current = { ...here, catches: [{ ...here.catches[0], ball: 'ultra', notes: 'Corrigée' }] };
    const merged = mergeData(current, parseImport(file));
    expect(merged.catches.map(c => [c.key, c.ball]).sort()).toEqual([['133', 'pokeball'], ['25', 'ultra']]);
    // Deux exemplaires dans le fichier, un seul ici : le deuxième est ajouté.
    const twice = parseImport(JSON.stringify({ catches: [{ key: '25', date: '2024-05-12' }, { key: '25', date: '2024-05-12' }] }));
    expect(mergeData(current, twice).catches).toHaveLength(2);
  });

  it('même ancienne sauvegarde reprise séparément par deux appareils : pas de collection en double', () => {
    const file = JSON.stringify({ shinyState: { 25: { caught: true, timestamp: Date.parse('2024-05-12T18:21:07.123Z') }, 4: { caught: true, timestamp: Date.parse('2025-01-02T07:03:59.456Z') } } });
    const [phone, pc] = [parseImport(file), parseImport(file)];
    expect(phone.catches[0].id).not.toBe(pc.catches[0].id);
    const doc = { ...pc, catches: pc.catches.map(c => ({ ...c, nickname: 'PC', updatedAt: c.updatedAt + 1000 })) };
    const merged = mergeData(phone, { ...doc, noId: [] });
    expect(merged.catches.map(c => [c.key, c.nickname]).sort()).toEqual([['25', 'PC'], ['4', 'PC']]);
  });
});

describe('fusion à trois versions : ce que chaque appareil a ajouté depuis la dernière synchro', () => {
  const T = Date.parse('2026-12-31T20:00:00Z');
  const MIN = 60_000;
  const start = { ...createHunt({ targetId: '133', game: 'sv', count: 100 }, { now: T }), id: 'h1', elapsedMs: 60 * MIN };
  const only = (hunts, lists = [], wishlist = {}, catches = []) => ({ catches, hunts, wishlist, lists });
  /** Fusion de la même chasse avancée des deux côtés depuis `base`. */
  const merge = (mine, theirs, base = start) => mergeData(only([mine]), only([theirs]), base && only([base]), T + 90 * MIN).hunts[0];
  const later = (patch, min = 10) => ({ ...start, ...patch, updatedAt: T + min * MIN });

  it('300 rencontres ici, une note et 20 rencontres là-bas : tout est gardé', () => {
    const phone = later({ count: 400, elapsedMs: 180 * MIN }, 30);
    const pc = later({ count: 120, elapsedMs: 75 * MIN, notes: 'penser au Charme' }, 60);
    for (const merged of [merge(phone, pc), merge(pc, phone)]) {
      expect(merged).toMatchObject({ count: 420, elapsedMs: 195 * MIN, notes: 'penser au Charme', phases: [] });
      // Nouvelle version : ni celle d'ici, ni celle de là-bas.
      expect([phone.updatedAt, pc.updatedAt, start.updatedAt]).not.toContain(merged.updatedAt);
    }
  });

  it('un seul côté a changé : sa version est reprise telle quelle, même si son horloge retarde', () => {
    const pc = later({ count: 150 }, -60);
    expect(merge(start, pc)).toBe(pc);
    expect(merge(pc, start)).toBe(pc);
  });

  it('correction du compteur d\'un côté, rencontres de l\'autre', () => {
    expect(merge(later({ count: 90 }), later({ count: 130 })).count).toBe(120);
    // Remise à zéro ici : il reste ce que l'autre appareil a compté depuis.
    expect(merge(later({ count: 0, elapsedMs: 0 }), later({ count: 130, elapsedMs: 70 * MIN }))).toMatchObject({ count: 30, elapsedMs: 10 * MIN });
  });

  it('phase terminée ici, rencontres comptées là-bas : le total est exact', () => {
    const phone = later({ count: 5, phases: [{ count: 120, at: T + MIN, key: '25', note: '' }] });
    const merged = merge(phone, later({ count: 110 }));
    expect(merged.phases).toEqual(phone.phases);
    expect(huntTotal(merged)).toBe(100 + 25 + 10);
  });

  it('une phase terminée de chaque côté : les deux sont gardées, dans l\'ordre, sans compter deux fois le départ', () => {
    const phone = later({ count: 5, phases: [{ count: 120, at: T + 2 * MIN, key: '25', note: '' }] });
    const pc = later({ count: 7, phases: [{ count: 130, at: T + MIN, key: '4', note: '' }] });
    const merged = merge(phone, pc);
    expect(merged.phases.map(p => p.key)).toEqual(['4', '25']);
    expect(huntTotal(merged)).toBe(100 + 25 + 37);
    expect(merged.count).toBe(12);
  });

  it('compteur commun réparti dans deux phases de l\'autre côté : retiré de l\'une puis de l\'autre', () => {
    // Des 109 rencontres du compteur commun, l'autre appareil a fait une phase de 100 et une de 9.
    const base = later({ count: 109 });
    const phone = later({ count: 0, phases: [{ count: 109, at: T + MIN, key: '4', note: '' }] });
    const pc = later({ count: 3, phases: [{ count: 100, at: T + 2 * MIN, key: '25', note: '' }, { count: 9, at: T + 3 * MIN, key: '7', note: '' }] });
    for (const merged of [merge(phone, pc, base), merge(pc, phone, base)]) {
      expect(merged.phases.map(p => [p.key, p.count])).toEqual([['4', 109], ['25', 0], ['7', 0]]);
      expect(merged.count).toBe(3);
    }
  });

  it('phase déjà réduite par une première fusion : un changement d\'ici ne la rétablit pas entière', () => {
    const base = later({ count: 8, phases: [{ count: 100, at: T + 2 * MIN, key: '25', note: '' }] });
    const pc = { ...base, phases: [{ count: 100, at: T + MIN, key: '4', note: '' }, { count: 0, at: T + 2 * MIN, key: '25', note: '' }], updatedAt: T + 20 * MIN };
    const phone = { ...base, count: 11, updatedAt: T + 30 * MIN };
    for (const merged of [merge(phone, pc, base), merge(pc, phone, base)]) {
      expect(merged.phases).toEqual(pc.phases);
      expect(merged.count).toBe(11);
    }
  });

  it('même phase supprimée des deux côtés : le compteur en cours n\'y perd rien', () => {
    const base = later({ count: 50, phases: [{ count: 100, at: T + MIN, key: '25', note: '' }] });
    const [phone, pc] = [{ ...base, phases: [], count: 60, updatedAt: T + 20 * MIN }, { ...base, phases: [], updatedAt: T + 30 * MIN }];
    for (const merged of [merge(phone, pc, base), merge(pc, phone, base)]) expect(merged).toMatchObject({ phases: [], count: 60 });
  });

  it('chrono en marche ici : il continue, et le temps de l\'autre appareil s\'ajoute', () => {
    const phone = later({ count: 160, startedAt: T + 30 * MIN });
    const merged = merge(phone, later({ count: 110, elapsedMs: 65 * MIN }));
    expect(merged.startedAt).toBe(phone.startedAt);
    expect(merged.count).toBe(170);
    expect(huntElapsed(merged, T + 90 * MIN)).toBe((60 + 60 + 5) * MIN);
    // Chasse terminée là-bas pendant ce temps : plus de chrono en marche sur une chasse finie.
    const done = merge(phone, later({ status: 'done', finishedAt: T + 20 * MIN }));
    expect(done).toMatchObject({ status: 'done', startedAt: null, finishedAt: T + 20 * MIN, count: 160 });
    expect(huntElapsed(done, T + 200 * MIN)).toBe(120 * MIN);
  });

  it('sans version commune : la plus grande valeur de chaque côté, les réglages de la plus récente', () => {
    const phone = later({ count: 400, elapsedMs: 180 * MIN, notes: 'ancienne note' }, 30);
    const pc = later({ count: 120, elapsedMs: 200 * MIN, notes: 'note récente', method: 'masuda' }, 60);
    for (const merged of [merge(phone, pc, null), merge(pc, phone, null)]) {
      expect(merged).toMatchObject({ count: 400, elapsedMs: 200 * MIN, notes: 'note récente', method: 'masuda' });
    }
    // Plus de phases d'un côté : elles sont gardées, et le plus grand total aussi.
    const phased = later({ count: 5, phases: [{ count: 80, at: T, key: '25', note: 'fui' }] }, 5);
    expect(merge(phased, pc, null)).toMatchObject({ phases: phased.phases, count: 40 });
  });

  it('liste remplie des deux côtés : union des Pokémon, sans les retraits, nom le plus récent', () => {
    const list = { ...createList({ name: 'Z-A', keys: { 1: true, 2: true } }, T), id: 'l1' };
    const phone = { ...list, keys: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true }, updatedAt: T + MIN };
    const pc = { ...list, name: 'Légendes Z-A', keys: { 2: true, 7: true }, updatedAt: T + 2 * MIN };
    const base = only([], [list]);
    expect(mergeData(only([], [phone]), only([], [pc]), base).lists).toMatchObject([{ id: 'l1', name: 'Légendes Z-A', keys: { 2: true, 3: true, 4: true, 5: true, 6: true, 7: true } }]);
    expect(Object.keys(mergeData(only([], [phone]), only([], [pc]), base).lists[0].keys)).not.toContain('1');
    // Sans version commune, rien n'est retiré.
    expect(Object.keys(mergeData(only([], [phone]), only([], [pc])).lists[0].keys)).toHaveLength(7);
  });

  it('même capture complétée des deux côtés : surnom d\'ici, rangement de là-bas', () => {
    const c = { ...createCatch('25', { date: '2026-10-05' }, {}, T), id: 'c1' };
    const phone = { ...c, nickname: 'Étincelle', boxed: true, updatedAt: T + 2 * MIN };
    const pc = { ...c, notes: 'Zone 3', inHome: true, updatedAt: T + MIN };
    const merged = mergeData(only([], [], {}, [phone]), only([], [], {}, [pc]), only([], [], {}, [c])).catches[0];
    expect(merged).toMatchObject({ nickname: 'Étincelle', boxed: true, notes: 'Zone 3', inHome: true });
  });

  it('mémoire de synchro d\'une version précédente (dates seules) : suppressions reconnues, rien de perdu', () => {
    const c = { ...createCatch('25', {}, {}, T), id: 'c1' };
    const base = { catches: { c1: T }, hunts: { h1: start.updatedAt }, lists: {}, wishlist: {} };
    const mine = only([later({ count: 400 })], [], {}, [c]);
    const merged = mergeData(mine, only([later({ count: 120, notes: 'PC' }, 60)]), base, T + 90 * MIN);
    expect(merged.catches).toEqual([]);
    expect(merged.hunts[0]).toMatchObject({ count: 400, notes: 'PC' });
  });
});

describe('temps d\'un chrono en marche', () => {
  it('compté dans le fichier de sauvegarde et dans le lien', () => {
    const now = Date.now();
    const running = { ...createHunt({ targetId: '133', count: 90 }), startedAt: now - 2 * 3600_000, elapsedMs: 600_000 };
    const mine = { catches: [], hunts: [running], wishlist: {}, lists: [] };
    for (const file of [JSON.stringify(buildExport(mine)), encodeCompact(mine)]) {
      const [h] = parseImport(file).hunts;
      expect(h.startedAt).toBe(null);
      expect(h.elapsedMs / 60_000).toBeCloseTo(130, 0);
    }
    expect(running.startedAt).toBe(now - 2 * 3600_000); // l'export ne touche pas au chrono
  });
});
