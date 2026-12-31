import { describe, it, expect } from 'vitest';
import { GUIDES, guideForMethod } from '../../src/data/guides.js';
import { GAMES, GAME_BY_ID } from '../../src/data/games.js';
import { METHOD_BY_ID } from '../../src/data/methods.js';
import { oddsAt } from '../../src/data/odds.js';
import { guideGames, guideHunt } from '../../src/domain/guides.js';

const guide = id => GUIDES.find(g => g.id === id);
const odds = (id, label) => {
  const o = guide(id).odds.find(x => x.label === label);
  return Math.round(oddsAt(o.cfg, o.chain || 0));
};

describe('tutos des méthodes', () => {
  it('jeux, méthodes et réglages existent ; chaque exemple de taux est une méthode du jeu', () => {
    for (const g of GUIDES) {
      expect(g.steps.length, g.id).toBeGreaterThan(0);
      for (const id of g.games) expect(GAME_BY_ID[id], `${g.id} ${id}`).toBeTruthy();
      for (const m of g.methods) expect(METHOD_BY_ID[m], `${g.id} ${m}`).toBeTruthy();
      for (const o of g.odds) {
        expect(GAME_BY_ID[o.cfg.game].methods, `${g.id} ${o.label}`).toContain(o.cfg.method);
        expect(oddsAt(o.cfg, o.chain || 0)).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('chaque méthode proposée par un jeu (hors distributions) a son tuto', () => {
    const methods = new Set(GAMES.flatMap(g => g.methods).filter(m => m !== 'event' && m !== 'other'));
    for (const m of methods) expect(guideForMethod(m), m).toBeTruthy();
  });

  it('taux calculés par le moteur : valeurs connues', () => {
    expect(odds('masuda', 'Masuda + Charme Chroma')).toBe(512);
    expect(odds('masuda', 'Masuda (Gen 6 et +)')).toBe(683);
    expect(odds('sv-outbreak', '60 KO + Charme + sandwich Brillance Nv. 3')).toBe(512);
    expect(odds('sv-outbreak', '60 KO + Charme Chroma')).toBe(820);
    expect(odds('pla', 'Apparition massive, recherche parfaite + Charme')).toBe(128);
    expect(odds('dynamax', 'Avec le Charme Chroma')).toBe(100);
    expect(odds('reset', 'Gen 2 à 5')).toBe(8192);
    expect(odds('radar', 'DEPS, chaîne de 40')).toBe(100);
  });

  it('typographie : espaces insécables, aucun nom anglais', () => {
    for (const g of GUIDES) {
      for (const text of [g.title, g.intro, ...g.needs, ...g.steps, ...g.tips, ...g.odds.map(o => o.label)]) {
        expect(text, g.id).not.toMatch(/ [:;!?%»]|« /);
        expect(text, g.id).not.toMatch(/Adrenaline|Max Repousse|Super Canne|Marque du Puissant|Community|Hyperespace|undefined/);
      }
    }
  });
});

describe('« Chasser avec cette méthode »', () => {
  const settings = patch => ({ charm: false, myGames: [], charmGames: {}, ...patch });

  it('dans tes jeux, au meilleur taux, avec le Charme que tu as', () => {
    // Le dernier exemple du tuto Masuda est en Gen 4 : ce n'est pas ce qu'il faut proposer.
    expect(guideHunt(guide('masuda'), settings()).cfg).toEqual({ game: 'sv', method: 'masuda', opts: {}, charm: false });
    const old = guideHunt(guide('masuda'), settings({ myGames: ['dpp', 'b2w2'], charmGames: { b2w2: true } }));
    expect(old).toMatchObject({ owned: true, cfg: { game: 'b2w2', charm: true } });
    expect(Math.round(old.odds)).toBe(1024);
    expect(guideHunt(guide('radar'), settings({ myGames: ['dpp', 'xy'] })).cfg.game).toBe('xy');
  });

  it('aucun de ces jeux chez toi : proposé quand même, et signalé', () => {
    expect(guideHunt(guide('dexnav'), settings({ myGames: ['sv'] }))).toMatchObject({ owned: false, cfg: { game: 'oras', opts: { level: 100 } } });
  });

  it('réglages de départ réalistes, et méthode qui existe dans le jeu', () => {
    expect(guideHunt(guide('sv-outbreak'), settings()).cfg.opts).toEqual({ outbreak: true, sparkling: 3 });
    expect(guideHunt(guide('za'), settings()).cfg).toMatchObject({ game: 'za', method: 'za_fasttravel', opts: {} });
    expect(guideHunt(guide('reset'), settings()).cfg.method).toBe('reset');
    for (const g of GUIDES) {
      for (const myGames of [[], g.games, ...g.games.map(x => [x])]) {
        const { cfg, odds: best } = guideHunt(g, settings({ myGames, charm: true }));
        expect(GAME_BY_ID[cfg.game].methods, `${g.id} ${cfg.game}`).toContain(cfg.method);
        expect(best).toBeGreaterThan(1);
      }
    }
  });

  it('jeux du plus récent au plus ancien', () => {
    expect(guideGames(guide('radar'))).toBe('DEPS · XY · DPPt');
  });
});
