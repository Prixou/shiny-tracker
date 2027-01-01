import { describe, it, expect } from 'vitest';
import { createCatch, hasDetails, normalizeCatch, quickAddFields } from '../../src/domain/catch.js';
import { captureMethods, changeOrigin, detailsPatch, methodFor, suggestedOdds } from '../../src/domain/catchOrigin.js';
import { editCatch, needsReview } from '../../src/domain/bulkEdit.js';
import { createHunt, huntLuck, huntOdds } from '../../src/domain/hunt.js';
import { catchRatio, getLuckTier } from '../../src/domain/luck.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { GAMES } from '../../src/data/games.js';

const MASUDA_4G = 1639; // 5 tirages à 1/8192

const quick = (extra = {}, settings = DEFAULT_SETTINGS) => createCatch('1', { ...quickAddFields(settings), ...extra }, settings);
/** Capture modifiée depuis la fiche. */
const edit = (c, patch, settings = DEFAULT_SETTINGS) => ({ ...c, ...detailsPatch(c, patch, settings) });

describe('une capture porte-t-elle des détails ?', () => {
  it('non pour un ajout d\'un geste, daté ou non', () => {
    expect(hasDetails(quick())).toBe(false);
    expect(hasDetails(quick({}, { ...DEFAULT_SETTINGS, quickAddDate: 'unknown' }))).toBe(false);
    expect(hasDetails(quick({}, { ...DEFAULT_SETTINGS, defaultGame: 'xy' }))).toBe(false);
    expect(hasDetails(normalizeCatch(quick()))).toBe(false);
  });

  it.each([
    ['chasse d\'origine', { huntId: 'h1' }], ['phase d\'une chasse', { phaseOf: 'h1' }], ['rencontres', { count: 5 }], ['temps de chasse', { elapsedMs: 43_200_000 }],
    ['Ball', { ball: 'luxeball' }], ['surnom', { nickname: 'Bulbi' }], ['notes', { notes: 'Route 1' }], ['sexe', { gender: 'f' }], ['nature', { nature: 'Timide' }],
    ['talent', { ability: 'Engrais' }], ['niveau', { level: 100 }], ['marque', { mark: 'Marque de l\'Aube' }], ['Baron', { alpha: true }], ['Téracristal', { teraType: 'fire' }],
    ['transféré dans HOME', { inHome: true }], ['rangé dans sa boîte', { boxed: true }], ['provisoire', { provisional: true }], ['détails confirmés', { verified: true }],
    ['options de la méthode', { opts: { sparkling: 3 } }], ['taux saisi à la main', { customOdds: 512 }]
  ])('oui : %s', (_, extra) => {
    expect(hasDetails(quick(extra))).toBe(true);
  });

  it('« à vérifier » suit la même règle, mais ranger un shiny ne confirme pas ses détails', () => {
    expect(needsReview(quick())).toBe(true);
    expect(needsReview(quick({ boxed: true }))).toBe(true);
    expect(needsReview(quick({ boxed: true, nature: 'Timide' }))).toBe(false);
  });
});

describe('jeu ou méthode corrigés dans la fiche', () => {
  it('le taux et la chance sont recalculés', () => {
    const c = quick({ count: 1638 });
    expect(c.odds).toBe(4096);
    const dpp = edit(c, { game: 'dpp' });
    expect(dpp).toMatchObject({ game: 'dpp', method: 'radar', verified: true });
    const masuda = edit(dpp, { method: 'masuda' });
    expect(masuda).toMatchObject({ game: 'dpp', method: 'masuda', odds: MASUDA_4G });
    expect(getLuckTier(catchRatio(masuda)).id).toBe('fair');
    expect(edit(quick(), { game: 'pogo', method: 'go_cday' }).odds).toBe(25);
  });

  it('Charme Chroma selon « Mes jeux », options d\'une autre méthode oubliées, chance de la chasse déduite à nouveau', () => {
    const settings = { ...DEFAULT_SETTINGS, charmGames: { xy: true } };
    const hunted = quick({ game: 'sv', method: 'sv_wild', opts: { sparkling: 3 }, count: 300, odds: 683, luck: 0.44, huntId: 'h1' });
    const out = edit(hunted, { game: 'xy', method: 'masuda' }, settings);
    expect(out).toMatchObject({ opts: {}, odds: 512, luck: null, huntId: 'h1' });
    expect(changeOrigin(hunted, { game: 'sv', method: 'sv_wild' }, settings)).toEqual({}); // rien n'a changé : taux de la chasse gardé
    expect(edit(hunted, { nickname: 'Flash' }, settings)).toMatchObject({ odds: 683, luck: 0.44, opts: { sparkling: 3 } });
  });

  it('un taux saisi à la main est gardé quand le jeu ou la méthode changent', () => {
    const typed = edit(quick(), { odds: 700 });
    expect(typed).toMatchObject({ odds: 700, customOdds: 700, luck: null });
    expect(edit(typed, { game: 'dpp', method: 'masuda' }).odds).toBe(700);
    expect(editCatch(typed, { game: 'dpp', method: 'masuda' }, DEFAULT_SETTINGS).odds).toBe(700);
    expect(normalizeCatch(typed).customOdds).toBe(700); // conservé par la sauvegarde
  });

  it('champ du taux vidé, ou taux calculé saisi : le calcul reprend la main', () => {
    const typed = edit(quick({ game: 'dpp', method: 'masuda' }), { odds: 700 });
    const emptied = edit(typed, { odds: 0 });
    expect(emptied.odds).toBe(MASUDA_4G);
    expect(edit(emptied, { method: 'wild' }).odds).toBe(8192);
    for (const rounded of [1638, 1639]) expect(edit(edit(typed, { odds: rounded }), { method: 'wild' }).odds).toBe(8192);
  });

  it('la modification groupée du Journal donne le même résultat que la fiche', () => {
    const settings = { ...DEFAULT_SETTINGS, charm: true };
    for (const patch of [{ game: 'xy' }, { game: 'dpp', method: 'masuda' }, { game: 'pogo', method: 'go_cday' }, { method: 'masuda' }, { game: '' }]) {
      const c = quick({ count: 40 }, settings);
      expect(edit(c, patch, settings)).toEqual(editCatch(c, patch, settings));
    }
  });

  /** Taux et chance d'une chasse menée ainsi. */
  const measured = fields => {
    const hunt = createHunt({ targetId: '1', ...fields });
    return { odds: Math.round(huntOdds(hunt)), luck: huntLuck(hunt) };
  };

  it.each([['xy', 'radar', 300], ['bdsp', 'radar', 150], ['usum', 'sos', 200], ['letsgo', 'catch_combo', 200]])('chaîne (%s, %s) : le taux et la chance d\'une chasse au même compteur', (game, method, count) => {
    const same = measured({ game, method, count });
    // Méthode puis rencontres, rencontres puis méthode, modification groupée, taux vidé.
    expect(edit(edit(quick(), { game, method }), { count, luck: null })).toMatchObject(same);
    expect(edit(quick({ count }), { game, method })).toMatchObject(same);
    expect(editCatch(quick({ count }), { game, method }, DEFAULT_SETTINGS)).toMatchObject(same);
    expect(edit(quick({ game, method, count, odds: 4096 }), { odds: 0, luck: null })).toMatchObject({ ...same, customOdds: null });
    // Compteur effacé : retour au taux de départ.
    expect(edit({ ...quick({ game, method, count }), ...same }, { count: 0, luck: null })).toMatchObject({ odds: quick({ game, method }).odds, luck: null });
  });

  it('chaîne : compteur corrigé, un taux qui ne vient pas de ce calcul est gardé', () => {
    const chain = { game: 'sv', method: 'sv_wild', opts: { outbreak: true }, count: 75 };
    const before = quick({ ...chain, odds: 1366, huntId: 'h1' }); // chasse d'avant le Charme Chroma
    const charm = { ...DEFAULT_SETTINGS, charm: true };
    const { luck } = measured({ ...chain, count: 76 });
    for (const settings of [DEFAULT_SETTINGS, charm]) expect(edit(before, { count: 76, luck: null }, settings)).toMatchObject({ count: 76, odds: 1366, luck });
    // Shiny noté avant de déclarer le Charme : ses rencontres, saisies après, comptent toujours sans lui.
    const radar = { game: 'xy', method: 'radar' };
    expect(edit(quick(radar), { count: 150, luck: null }, charm)).toMatchObject(measured({ ...radar, count: 150 }));
    // Taux venu d'ailleurs (ancienne saisie) ou saisi à la main.
    expect(edit(quick({ ...radar, odds: 250 }), { count: 150, luck: null })).toMatchObject({ odds: 250, luck: null });
    const typed = quick({ game: 'xy', method: 'radar', odds: 700, customOdds: 700 });
    expect(edit(typed, { count: 150, luck: null })).toMatchObject({ odds: 700, customOdds: 700, luck: null });
  });

  it('propose le taux calculé quand celui d\'une ancienne capture ne correspond à rien', () => {
    const stale = quick({ game: 'dpp', method: 'masuda', odds: 4096 }); // corrigé avec une ancienne version : taux resté à 1/4096
    expect(suggestedOdds(stale, DEFAULT_SETTINGS)).toBe(MASUDA_4G);
    expect(suggestedOdds(edit(stale, { odds: 1638 }), DEFAULT_SETTINGS)).toBe(null);
    // Capturé avant d'avoir le Charme : le taux enregistré est juste.
    expect(suggestedOdds(quick({ game: 'xy', method: 'masuda' }), { ...DEFAULT_SETTINGS, charm: true })).toBe(null);
    // Taux de la chasse, ou qui dépend de la chaîne : rien à proposer.
    expect(suggestedOdds({ ...stale, huntId: 'h1' }, DEFAULT_SETTINGS)).toBe(null);
    expect(suggestedOdds(quick({ game: 'xy', method: 'radar', odds: 99 }), DEFAULT_SETTINGS)).toBe(null);
    expect(suggestedOdds(quick({ game: 'xy', method: 'other', odds: 99 }), DEFAULT_SETTINGS)).toBe(null);
  });

  it('chaîne saisie avec une ancienne version, restée à 1/4096 : propose le taux de ses rencontres', () => {
    const radar = { game: 'xy', method: 'radar', count: 300 };
    const stale = quick({ ...radar, odds: 4096 });
    expect(suggestedOdds(stale, DEFAULT_SETTINGS)).toBe(100);
    const fixed = edit(stale, { odds: 100, luck: null });
    expect(fixed).toMatchObject({ ...measured(radar), customOdds: null });
    for (const c of [fixed, quick({ ...radar, count: 0 }), quick({ ...radar, odds: 250 }), { ...stale, huntId: 'h1' }, { ...stale, phaseOf: 'h1' }]) expect(suggestedOdds(c, DEFAULT_SETTINGS)).toBe(null);
    // Le Charme obtenu depuis ne remet pas en cause un taux juste.
    expect(suggestedOdds(fixed, { ...DEFAULT_SETTINGS, charm: true })).toBe(null);
    // DEPS : le Poké Radar partait de 1/4100 dans la version d'avant.
    expect(suggestedOdds(quick({ game: 'bdsp', method: 'radar', count: 40, odds: 4100 }), DEFAULT_SETTINGS)).toBe(99);
  });
});

describe('distribution', () => {
  it('se note dans tous les jeux, sans devenir une méthode de chasse', () => {
    for (const g of GAMES) expect(captureMethods(g.id).map(m => m.id), g.id).toContain('event');
    expect(captureMethods('za').at(-1).id).toBe('event');
    expect(captureMethods('other').filter(m => m.id === 'event')).toHaveLength(1);
    expect(GAMES.filter(g => g.methods.includes('event')).map(g => g.id)).toEqual(['other']);
  });

  it('garde son jeu, et le reste quand on corrige ce jeu', () => {
    const yveltal = createCatch('717', { game: 'za', method: 'event' }, DEFAULT_SETTINGS);
    expect(edit(yveltal, { game: 'xy' })).toMatchObject({ game: 'xy', method: 'event' });
    expect(editCatch(yveltal, { game: 'xy' }, DEFAULT_SETTINGS)).toMatchObject({ game: 'xy', method: 'event' });
    expect(methodFor('xy', 'za_wild')).toBe('chain_fishing');
  });

  it('jeu non précisé : toutes les méthodes restent possibles', () => {
    expect(captureMethods('').map(m => m.id)).toEqual(expect.arrayContaining(['masuda', 'radar', 'event', 'other']));
    expect(methodFor('', 'masuda')).toBe('masuda');
  });
});
