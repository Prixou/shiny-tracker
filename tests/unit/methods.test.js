import { describe, it, expect } from 'vitest';
import { activeOptions, chainText, gameMethods, METHOD_BY_ID, METHODS, methodOptions, migrateMethod, shortMethodName, unitOf } from '../../src/data/methods.js';
import { averageEncounters, charmAvailable, cumulativeChance, encountersFor, isDynamic, luckRatio, nextTier, oddsAt, oddsContext } from '../../src/data/odds.js';
import { GAMES } from '../../src/data/games.js';
import { GUIDES } from '../../src/data/guides.js';

// Taux publiés (Serebii, Bulbapedia, Rotom Labs…). Les guides divisent souvent simplement (4096 / 5 = 819)
// alors que l'app calcule la probabilité exacte (819,6) : on tolère ±1 sur le dénominateur.
const raw = (cfg, chain = 0) => oddsAt({ opts: {}, charm: false, ...cfg }, chain);
const odds = (cfg, chain = 0) => ({
  toBe: expected => expect(Math.abs(raw(cfg, chain) - expected), `1/${raw(cfg, chain).toFixed(1)} au lieu de 1/${expected}`).toBeLessThanOrEqual(1)
});

describe('taux de base par génération', () => {
  it('1/8192 en Gen 2 à 5, 1/4096 ensuite', () => {
    for (const game of ['gsc', 'rse', 'frlg', 'dpp', 'hgss', 'bw', 'b2w2']) odds({ game, method: 'wild' }).toBe(8192);
    for (const game of ['xy', 'oras', 'sm', 'usum', 'letsgo', 'swsh', 'bdsp', 'pla', 'sv', 'za']) odds({ game, method: 'wild' }).toBe(4096);
  });
  it('Charme Chroma : +2 tirages en général, ×4 en Z-A et Légendes Arceus', () => {
    odds({ game: 'sv', method: 'sv_wild', charm: true }).toBe(1366);
    odds({ game: 'b2w2', method: 'wild', charm: true }).toBe(2731);
    odds({ game: 'za', method: 'za_wild', charm: true }).toBe(1024);
    odds({ game: 'pla', method: 'pla_wild', charm: true }).toBe(819); // ×4, et la fiche au niveau 10
  });
  it('pas de Charme dans les jeux qui n\'en ont pas', () => {
    expect(charmAvailable('dpp', 'wild')).toBe(false);
    odds({ game: 'dpp', method: 'wild', charm: true }).toBe(8192);
  });
  it('Charme sans effet : cadeaux partout, rencontres fixes d\'EB, ÉV et Z-A, tout sauf les œufs dans DEPS', () => {
    expect(charmAvailable('usum', 'reset')).toBe(true);
    expect(charmAvailable('usum', 'reset', { gift: true })).toBe(false);
    odds({ game: 'usum', method: 'reset', charm: true }).toBe(1366);
    odds({ game: 'usum', method: 'reset', charm: true, opts: { gift: true } }).toBe(4096);
    for (const game of ['swsh', 'sv', 'za']) odds({ game, method: 'reset', charm: true }).toBe(4096);
    for (const method of ['radar', 'wild', 'reset', 'underground']) expect(charmAvailable('bdsp', method), method).toBe(false);
    odds({ game: 'bdsp', method: 'masuda', charm: true }).toBe(512);
    odds({ game: 'bdsp', method: 'wild', charm: true }).toBe(4096);
  });
});

describe('Écarlate / Violet', () => {
  it('sandwich, apparition massive et Charme', () => {
    odds({ game: 'sv', method: 'sv_wild', opts: { sparkling: 3 } }).toBe(1024);
    odds({ game: 'sv', method: 'sv_wild', charm: true, opts: { outbreak: true } }, 60).toBe(819);
    odds({ game: 'sv', method: 'sv_wild', charm: true, opts: { outbreak: true, sparkling: 3 } }, 60).toBe(512);
  });
  it('les KO comptent par paliers (30 puis 60)', () => {
    const cfg = { game: 'sv', method: 'sv_wild', charm: true, opts: { outbreak: true, sparkling: 3 } };
    odds(cfg, 29).toBe(683);
    odds(cfg, 30).toBe(586);
    odds(cfg, 60).toBe(512);
    expect(isDynamic(oddsContext({ ...cfg }))).toBe(true);
    expect(isDynamic(oddsContext({ game: 'sv', method: 'sv_wild', opts: {} }))).toBe(false);
  });
  it('évènement boosté : +0,5 % tiré avant le sandwich et le Charme', () => {
    odds({ game: 'sv', method: 'sv_wild', opts: { eventBoost: true } }).toBe(191);
    odds({ game: 'sv', method: 'sv_wild', charm: true, opts: { outbreak: true, sparkling: 3, eventBoost: true } }, 60).toBe(144);
  });
});

describe('Légendes Arceus et Z-A', () => {
  it('recherche parfaite, apparitions massives et Mégapparitions', () => {
    odds({ game: 'pla', method: 'pla_wild', opts: { research: 3 } }).toBe(1024);
    odds({ game: 'pla', method: 'pla_wild', charm: true, opts: { research: 3 } }).toBe(585);
    odds({ game: 'pla', method: 'pla_mo', charm: true, opts: { research: 3 } }).toBe(128);
    odds({ game: 'pla', method: 'pla_mmo', charm: true, opts: { research: 3 } }).toBe(216);
  });
  it('Légendes Arceus : avoir le Charme suppose chaque fiche au moins au niveau 10', () => {
    for (const [method, rate] of [['pla_wild', 819], ['pla_mo', 137], ['pla_mmo', 241]]) {
      for (const opts of [{}, { research: 0 }, { research: 1 }]) odds({ game: 'pla', method, charm: true, opts }).toBe(rate);
      expect(raw({ game: 'pla', method, charm: true, opts: { research: 3 } })).toBeLessThan(raw({ game: 'pla', method, charm: true }));
      expect(raw({ game: 'pla', method })).toBeGreaterThan(raw({ game: 'pla', method, opts: { research: 1 } })); // sans Charme : fiche incomplète possible
    }
    // « Autre » n'a pas ce réglage, mais le Charme y suppose la même chose ; ailleurs, il ne vaut que ses tirages.
    odds({ game: 'pla', method: 'other', charm: true }).toBe(819);
    odds({ game: 'pla', method: 'other' }).toBe(4096);
    odds({ game: 'swsh', method: 'other', charm: true }).toBe(1366);
    const card = cfg => activeOptions({ game: 'pla', method: 'pla_wild', opts: {}, ...cfg });
    expect([card({ charm: true }), card({ charm: true, opts: { research: 3 } }), card({})]).toEqual([['Recherche Niveau 10'], ['Recherche Parfaite'], []]);
  });
  it('donuts Brillance de Z-A et fossiles', () => {
    odds({ game: 'za', method: 'za_wild', charm: true, opts: { sparkling: 3 } }).toBe(586);
    odds({ game: 'za', method: 'za_fossil', charm: true }).toBe(4096);
  });
  it('téléportation en boucle : plusieurs cibles par cycle, sans donut (il n\'agit que dans Extra Illumis)', () => {
    const one = oddsAt({ game: 'za', method: 'za_fasttravel', charm: true, opts: { spawns: 1 } });
    const four = oddsAt({ game: 'za', method: 'za_fasttravel', charm: true, opts: { spawns: 4 } });
    expect(Math.round(one)).toBe(1024);
    expect(four).toBeCloseTo(one / 4, 0);
    // Ancienne chasse enregistrée avec un donut : plus compté.
    expect(oddsAt({ game: 'za', method: 'za_fasttravel', charm: true, opts: { sparkling: 3, spawns: 1 } })).toBe(one);
  });
});

describe('méthodes à chaîne et reproduction', () => {
  it('Masuda selon la génération', () => {
    odds({ game: 'dpp', method: 'masuda' }).toBe(1639);
    odds({ game: 'bw', method: 'masuda' }).toBe(1366);
    odds({ game: 'b2w2', method: 'masuda', charm: true }).toBe(1024);
    odds({ game: 'xy', method: 'masuda' }).toBe(683);
    odds({ game: 'sv', method: 'masuda', charm: true }).toBe(512);
  });
  it('Poké Radar : 1/200 à 40 en Gen 4, 1/100 dans X / Y, et la table du jeu à chaque chaîne dans DEPS', () => {
    const at = (game, chain, charm = false) => Math.round(raw({ game, method: 'radar', charm }, chain));
    expect([at('dpp', 40), at('xy', 40)]).toEqual([200, 100]);
    expect([0, 10, 20, 30, 35, 36, 37, 38, 39, 40, 41].map(c => at('bdsp', c))).toEqual([4096, 2521, 1820, 1310, 1192, 993, 799, 400, 200, 99, 99]);
    expect(at('bdsp', 40, true)).toBe(99);
    expect(at('bdsp', 12.5)).toBe(2341); // compteur à virgule d'une sauvegarde : le taux de la chaîne de 12
    for (const game of ['dpp', 'xy', 'bdsp']) for (let c = 1; c <= 40; c++) expect(at(game, c), `${game}, chaîne ${c}`).toBeLessThan(at(game, c - 1));
  });
  it('Navi-Dex : selon le niveau de recherche', () => {
    const at = (level, charm = false) => Math.round(raw({ game: 'oras', method: 'dexnav', charm, opts: { level } }));
    // Moyennes sur une chaîne de 100, calculées à part (tirage de la génération d'une rencontre de ROSA).
    for (const [level, plain, charm] of [[25, 1976, 718], [50, 1570, 580], [100, 971, 368], [200, 774, 296], [500, 594, 229], [999, 428, 166]]) {
      expect([at(level), at(level, true)], `niveau ${level}`).toEqual([plain, charm]);
    }
    expect(at(undefined)).toBe(971); // chasse d'avant ce réglage : niveau 100
  });
  it('Ultra-Brèches : anneau et distance, sans Charme, plafonné à 5 000 années-lumière', () => {
    const at = (ring, distance, charm = false) => 1 / raw({ game: 'usum', method: 'wormhole', charm, opts: { ring, distance } });
    expect([1, 2, 3, 4].map(ring => Math.round(at(ring, 5000) * 100))).toEqual([1, 10, 19, 36]);
    expect(at(4, 9000)).toBe(at(4, 5000));
    expect(at(3, 5000, true)).toBe(at(3, 5000));
  });
  it('Grands Souterrains : chance doublée après 40 Taupiqueur', () => {
    odds({ game: 'bdsp', method: 'underground' }).toBe(4096);
    odds({ game: 'bdsp', method: 'underground', opts: { diglett: true } }).toBe(2048);
  });
  it('pêche à la chaîne, SOS, Combo Capture, Safari des Amis, Dynamax', () => {
    odds({ game: 'xy', method: 'chain_fishing' }, 20).toBe(100);
    expect(raw({ game: 'xy', method: 'chain_fishing' }, 19)).toBeGreaterThan(raw({ game: 'xy', method: 'chain_fishing' }, 20));
    expect(raw({ game: 'xy', method: 'chain_fishing' }, 60)).toBe(raw({ game: 'xy', method: 'chain_fishing' }, 20)); // plafond à 20 prises
    odds({ game: 'usum', method: 'sos', charm: true }, 31).toBe(274);
    odds({ game: 'letsgo', method: 'catch_combo' }, 31).toBe(342);
    odds({ game: 'letsgo', method: 'catch_combo', charm: true, opts: { lure: true } }, 31).toBe(274);
    odds({ game: 'xy', method: 'friend_safari' }).toBe(819);
    odds({ game: 'swsh', method: 'dynamax' }).toBe(300);
    odds({ game: 'swsh', method: 'dynamax', charm: true }).toBe(100);
  });
  it('taux personnalisé prioritaire', () => {
    odds({ game: 'sv', method: 'sv_wild', customOdds: 777 }).toBe(777);
  });
});

describe('taux cités dans les textes : ceux du moteur', () => {
  /** Ce dont parle le conseil de chaque jeu, dans l'ordre du texte : configuration et longueur de chaîne. */
  const TIPS = {
    za: [[{ method: 'za_wild', charm: true }], [{ method: 'za_wild', charm: true, opts: { sparkling: 3 } }]],
    sv: [[{ method: 'sv_wild', charm: true, opts: { outbreak: true, sparkling: 3 } }, 60]],
    pla: [[{ method: 'pla_mo', charm: true, opts: { research: 3 } }]],
    bdsp: [[{ method: 'radar' }, 40]],
    swsh: [[{ method: 'dynamax', charm: true }]],
    letsgo: [[{ method: 'catch_combo', charm: true, opts: { lure: true } }, 31]],
    usum: [[{ method: 'sos', charm: true }, 31]],
    sm: [[{ method: 'sos', charm: true }, 31]],
    oras: [[{ method: 'chain_fishing' }, 20]],
    xy: [[{ method: 'radar' }, 40]],
    b2w2: [[{ method: 'masuda', charm: true }]],
    bw: [[{ method: 'masuda' }]],
    hgss: [[{ method: 'masuda' }]],
    dpp: [[{ method: 'radar' }, 40]],
    rse: [[{ method: 'wild' }]],
    frlg: [[{ method: 'wild' }]],
    gsc: [[{ method: 'wild' }]],
    pogo: [[{ method: 'go_cday' }], [{ method: 'go_raid' }]]
  };
  const written = text => [...(text || '').matchAll(/1\/(\d+)/g)].map(m => Number(m[1]));

  it('conseil de chaque jeu', () => {
    for (const g of GAMES) expect(written(g.tip), g.name).toEqual((TIPS[g.id] || []).map(([cfg, chain]) => Math.round(raw({ game: g.id, ...cfg }, chain))));
    expect(GAMES.find(g => g.id === 'usum').tip).toContain(`${Math.round(100 / raw({ game: 'usum', method: 'wormhole', opts: { ring: 4, distance: 5000 } }))}\u00a0%`);
  });
  it('notes des méthodes et tutos : aucun taux écrit à la main', () => {
    for (const m of METHODS) expect(written(m.note), m.name).toEqual([]);
    for (const g of GUIDES) expect(written(JSON.stringify(g)), g.title).toEqual([]);
  });
});

describe('probabilités cumulées', () => {
  it('au taux x, x rencontres donnent environ 63 %', () => {
    expect(cumulativeChance({ game: 'sv', method: 'sv_wild', opts: {} }, [4096])).toBeCloseTo(0.632, 2);
  });
  it('les phases s\'additionnent', () => {
    const cfg = { game: 'sv', method: 'sv_wild', opts: {} };
    expect(cumulativeChance(cfg, [2048, 2048])).toBeCloseTo(cumulativeChance(cfg, [4096]), 10);
  });
  it('chaîne : la première prise compte au taux de départ, chacune des suivantes au sien', () => {
    // Pêche à la chaîne : 1 tirage, puis 3, puis 5.
    expect(cumulativeChance({ game: 'xy', method: 'chain_fishing', opts: {} }, [3])).toBeCloseTo(1 - (1 - 1 / 4096) ** 9, 12);
  });
  it('rencontres nécessaires pour 50 % et 90 %', () => {
    const cfg = { game: 'sv', method: 'sv_wild', opts: {} };
    expect(encountersFor(cfg, 0.5)).toBe(2839);
    expect(encountersFor(cfg, 0.9)).toBe(9431);
  });
  it('ratio de chance : 1 au taux pile, qui s\'additionne d\'une phase à l\'autre ; rien à mesurer pour un shiny assuré', () => {
    const cfg = { game: 'sv', method: 'sv_wild', opts: {} };
    expect(luckRatio(cfg, [4096])).toBeCloseTo(1, 3);
    expect(luckRatio(cfg, [2048, 6144])).toBeCloseTo(2, 3);
    // Chance si forte qu'elle s'arrondit à 100 % : le ratio reste juste (18 fois le taux, pas l'infini).
    expect(luckRatio(cfg, [4096 * 40])).toBeCloseTo(40, 1);
    expect(luckRatio({ game: 'other', method: 'event', opts: {} }, [1])).toBeNull();
  });
});

describe('chaînes et libellés', () => {
  const cfg = (game, method, opts = {}) => ({ game, method, opts, charm: false, customOdds: null });

  it('nombre moyen de rencontres : l\'inverse du taux, plus la montée de la chaîne', () => {
    expect(averageEncounters(cfg('sv', 'sv_wild'))).toBeCloseTo(4096, 6);
    // Pêche à la chaîne : n² tirages en n prises (1 + 3 + 5…) jusqu'à 21, puis 41 par prise.
    const miss = rolls => (1 - 1 / 4096) ** rolls;
    const climb = Array.from({ length: 21 }, (_, n) => miss(n * n)).reduce((a, b) => a + b, 0);
    expect(averageEncounters(cfg('xy', 'chain_fishing'))).toBeCloseTo(climb + miss(21 * 21) / (1 - miss(41)), 6);
  });

  it('ce qu\'on compte, selon la méthode', () => {
    expect(unitOf(cfg('sv', 'sv_wild'))).toBe('rencontres');
    expect(unitOf(cfg('sv', 'sv_wild', { outbreak: true }))).toBe('KO');
    expect(unitOf(cfg('xy', 'masuda'))).toBe('œufs');
    expect(unitOf({ method: 'inconnue' })).toBe('rencontres');
    // Une unité se met au singulier en retirant son « s ».
    for (const m of METHODS) expect(m.unit, m.id).toMatch(/s$|^KO$/);
  });

  it('chaîne en cours et prochain palier', () => {
    expect(chainText(cfg('sv', 'sv_wild', { outbreak: true }), 12)).toBe('12 KO');
    expect(chainText(cfg('letsgo', 'catch_combo'), 12)).toBe('combo 12');
    expect(chainText(cfg('usum', 'sos'), 12)).toBe('chaîne 12');
    expect([0, 11, 25, 31].map(n => nextTier(cfg('usum', 'sos'), n))).toEqual([11, 21, 31, null]);
    expect([0, 30, 60].map(n => nextTier(cfg('sv', 'sv_wild', { outbreak: true }), n))).toEqual([30, 60, null]);
    expect(nextTier(cfg('xy', 'radar'), 12)).toBe(40);
    expect(nextTier(cfg('sv', 'sv_wild'), 12)).toBe(null);
    // Les paliers annoncés améliorent vraiment le taux, et rien ne bouge entre deux.
    for (const [game, method, opts] of [['usum', 'sos', {}], ['letsgo', 'catch_combo', {}], ['sv', 'sv_wild', { outbreak: true }]]) {
      const c = cfg(game, method, opts);
      const changes = Array.from({ length: 100 }, (_, i) => i + 1).filter(n => oddsAt(c, n) < oddsAt(c, n - 1));
      const tiers = [];
      for (let t = nextTier(c, 0); t; t = nextTier(c, t)) tiers.push(t);
      expect(changes, method).toEqual(tiers);
    }
  });

  it('options d\'une méthode, propres à certains jeux', () => {
    expect(methodOptions('letsgo', 'wild').map(o => o.id)).toEqual(['lure']);
    expect(methodOptions('sv', 'wild')).toEqual([]);
    expect(methodOptions('usum', 'reset').map(o => o.id)).toEqual(['gift']);
  });

  it('options actives et nom court', () => {
    expect(activeOptions(cfg('sv', 'sv_wild', { outbreak: true, sparkling: 3 }))).toEqual(expect.arrayContaining(['Apparition massive', 'Brillance Nv. 3']));
    expect(activeOptions(cfg('sv', 'sv_wild'))).toEqual([]);
    expect(shortMethodName('sv_wild')).not.toMatch(/\(ÉV\)/);
    // Réglages par défaut (motif vif, 5 000 années-lumière) : rien à préciser.
    expect(activeOptions(cfg('usum', 'wormhole', { ring: 4, distance: 5000 }))).toEqual([]);
    expect(activeOptions(cfg('usum', 'wormhole', { ring: 3, distance: 2500 }))).toEqual(['Brèche 2 anneaux', 'Distance 2 500']);
    expect(shortMethodName('inconnue')).toBeTruthy();
  });
});

describe('compatibilité', () => {
  it('anciennes méthodes migrées', () => {
    expect(migrateMethod('outbreak_sandwich')).toEqual({ method: 'sv_wild', opts: { outbreak: true, sparkling: 3 } });
    expect(migrateMethod('inconnue').method).toBe('wild');
  });
  it('chaque méthode d\'un jeu existe, sans doublon', () => {
    for (const g of GAMES) {
      expect(new Set(g.methods).size, g.id).toBe(g.methods.length);
      for (const m of g.methods) expect(METHOD_BY_ID[m], `${g.id} ${m}`).toBeTruthy();
    }
  });
  it('la reproduction avec parent shiny (1/64) n\'est plus proposée', () => {
    expect(gameMethods('gsc').map(m => m.id)).not.toContain('gsc_breed');
  });
});
