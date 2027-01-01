import { describe, it, expect } from 'vitest';
import data from '../../src/data/encounters.json';
import { formDraw } from '../../src/data/formDraws.js';
import { GAMES } from '../../src/data/games.js';
import { getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { bestOptions, huntOptions, optionRank } from '../../src/domain/bestOptions.js';
import { quickOptions } from '../../src/domain/newHunt.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';

// Forme tirée au hasard à la rencontre (lettre d'un Zarbi, couleur d'un Météno) : le taux reste celui du jeu, la part des individus
// qui conviennent compte dans le classement et se dit.

const all = key => huntOptions(getPokemon(key), data, {}, { all: true });
const inGame = (key, game) => all(key).filter(o => o.game === game);
const only = (key, game, method) => inGame(key, game).find(o => o.cfg.method === method);
const keys = start => POKEDEX.filter(p => p.key.startsWith(start)).map(p => p.key);
const letters = keys('v-unown-');
const colours = keys('v-minior-');
/** Lettres, par part annoncée dans ce jeu (`1` : elle est sûre). */
const byShare = game => {
  /** @type {Record<string, string>} */
  const found = {};
  for (const key of letters) for (const o of inGame(key, game)) found[o.share || 1] = (found[o.share || 1] || '') + key.slice('v-unown-'.length).replace('exclamation', '!').replace('question', '?');
  return Object.fromEntries(Object.entries(found).map(([share, list]) => [share, [...list].sort().join('')]));
};
const SINNOH = { 1: 'definr', 2: '!?', 20: 'bcghjklmopqstuvwxyz' };

describe('forme tirée au hasard à la rencontre', () => {
  it('Zarbi dans Légendes Arceus et à la Grotte Mirage : une lettre sur 28, dite une seule fois, au taux de l\'espèce', () => {
    for (const key of letters) {
      for (const o of [...inGame(key, 'pla'), ...inGame(key, 'oras')]) {
        expect(o.share, `${key} ${o.game} ${o.cfg.method}`).toBe(28);
        expect(o.note.match(/La lettre est tirée au hasard parmi les 28\./g), `${key} ${o.game}`).toHaveLength(1);
        expect(o.odds).toBe(only('201', o.game, o.cfg.method).odds);
      }
    }
    expect(inGame('v-unown-b', 'pla').map(o => o.cfg.method)).toEqual(['pla_mmo', 'pla_wild']);
    expect(inGame('v-unown-b', 'oras').map(o => o.cfg.method)).toContain('dexnav');
  });

  it('Zarbi dans les ruines de Sinnoh : une salle par lettre de FRIEND, une pour les deux signes, 20 lettres dans les autres', () => {
    for (const game of ['bdsp', 'dpp']) expect(byShare(game), game).toEqual(SINNOH);
    expect(only('v-unown-f', 'bdsp', 'wild').note).toBe('Une salle des ruines n\'a que cette lettre.');
    expect(only('v-unown-b', 'bdsp', 'wild').note).toBe('Dans les culs-de-sac des ruines, la lettre est tirée au hasard parmi 20.');
    expect(only('v-unown-question', 'bdsp', 'wild').note).toMatch(/que les deux signes, autant l'un que l'autre/);
  });

  it('Zarbi dans les ruines de Johto et de l\'Île 7 : parmi les lettres débloquées, ou selon la salle', () => {
    expect(byShare('hgss')).toEqual({ 2: '!?', 26: 'bcdefghijklmnopqrstuvwxyz' });
    expect(only('v-unown-c', 'frlg', 'wild')).toMatchObject({ share: 2, locations: ['Chambre Deulipe'], note: 'Dans sa salle, 50\u00a0% des Zarbi ont cette lettre.' });
    expect(only('v-unown-o', 'frlg', 'wild')).toMatchObject({ share: 100, locations: ['Chambre Deulipe'] });
    // 2G : les deux seules lettres qui peuvent être shiny ; la remarque de l'espèce le dit déjà.
    for (const key of ['v-unown-i', 'v-unown-v']) expect(only(key, 'gsc', 'wild')).toMatchObject({ share: 2, note: only('201', 'gsc', 'wild').note });
  });

  it('Météno : une couleur sur 7 à l\'état sauvage, une seule par apparition massive ; l\'œuf, lui, suit son parent', () => {
    expect(colours).toHaveLength(13);
    for (const key of colours) {
      for (const game of ['usum', 'sm']) {
        expect(only(key, game, 'wild'), `${key} ${game}`).toMatchObject({ share: 7, note: expect.stringMatching(/La couleur est tirée au hasard parmi les 7\.$/), odds: only('774', game, 'wild').odds });
      }
      for (const game of ['sv', 'usum', 'sm']) {
        expect(only(key, game, 'masuda').share, key).toBeUndefined();
        expect(only(key, game, 'masuda').note, key).toBe('Prends un parent de cette forme.');
      }
      // Écarlate / Violet : au même taux, une apparition massive de la bonne couleur va plus vite que les œufs, sûrs eux aussi.
      const { main } = bestOptions(getPokemon(key), data);
      expect(main[0], key).toMatchObject({
        game: 'sv', cfg: { method: 'sv_wild', opts: { outbreak: true } }, odds: only('774', 'sv', 'sv_wild').odds,
        note: 'Une apparition massive n\'a qu\'une couleur\u00a0: attends-en une de la bonne.'
      });
      expect(main[0].share, key).toBeUndefined();
      expect(main[0].more.map(o => o.cfg.method), key).toEqual(['masuda']);
      expect(main.slice(1).map(o => [o.game, o.cfg.method]), key).toEqual([['usum', 'masuda'], ['sm', 'masuda']]);
    }
    // Raids d'Écarlate / Violet : toujours le Noyau Rouge.
    expect(only('v-minior-red', 'sv', 'raid')).toBeTruthy();
    expect(only('v-minior-red', 'sv', 'raid').share).toBeUndefined();
  });

  it('classement : la lettre la plus vite obtenue, pas le taux le plus bas', () => {
    const games = key => bestOptions(getPokemon(key), data).main.map(o => o.game);
    expect(games('v-unown-f')[0]).toBe('bdsp'); // 1/4096 à coup sûr, plutôt que 1/216 pour une lettre sur 28
    expect(games('v-unown-b')).toEqual(['pla', 'oras', 'bdsp', 'dpp', 'hgss', 'frlg']);
    for (const key of [...letters, ...colours]) {
      const ranks = bestOptions(getPokemon(key), data).main.map(optionRank);
      expect(ranks, key).toEqual([...ranks].sort((a, b) => a - b));
    }
    // « Nouvelle chasse » : les mêmes options, avec leur part et leur remarque.
    const { options } = quickOptions(getPokemon('v-unown-b'), data, DEFAULT_SETTINGS);
    expect(options.map(o => [o.game, o.share])).toEqual([['pla', 28], ['oras', 28], ['bdsp', 20]]);
    for (const o of options) expect(o.note, o.game).toMatch(/la lettre est tirée au hasard/i);
  });

  it('les lettres ou les couleurs d\'un même tirage ne dépassent jamais le tout', () => {
    /** @type {Record<string, number>} */
    const totals = {};
    for (const key of [...letters, ...colours.filter(k => !k.endsWith('-meteor'))]) {
      for (const o of all(key).filter(x => x.share > 1)) {
        const id = [getPokemon(key).baseId, o.game, o.cfg.method, o.game === 'frlg' ? o.locations[0] : o.share].join(' ');
        totals[id] = (totals[id] || 0) + 1 / o.share;
      }
    }
    expect(Object.keys(totals).length).toBeGreaterThan(15);
    for (const [id, total] of Object.entries(totals)) expect(total, id).toBeLessThanOrEqual(1.0001);
  });

  it('rien pour la fiche de l\'espèce, ni pour les autres formes, ni pour une méthode qui ne tire pas la forme', () => {
    for (const key of ['201', '774']) expect(all(key).filter(o => o.share), key).toEqual([]);
    const drawn = POKEDEX.filter(p => GAMES.some(g => g.methods.some(method => formDraw(p, { game: g.id, method }))));
    expect(new Set(drawn.map(p => p.baseId))).toEqual(new Set([201, 774]));
    const blue = getPokemon('v-minior-blue');
    for (const method of ['masuda', 'egg', 'raid', 'reset', 'event', 'other']) expect(formDraw(blue, { game: 'sv', method }), method).toBeNull();
    expect(formDraw(blue, { game: 'sv', method: 'sv_wild', opts: { sparkling: 3 } })?.share).toBe(7);
    expect(formDraw(blue, { game: 'sv', method: 'sv_wild', opts: { outbreak: true } })?.share).toBe(1);
    expect(formDraw(null, { game: 'sv', method: 'sv_wild' })).toBeNull();
  });
});
