// Ce que l'app peut préciser sur une option (pré-évolution à chasser, autres méthodes du jeu, rencontre au hasard, shiny
// assuré…) : les outils le transmettent. Options écrites à la main, pour ne pas dépendre des données de lieux.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runTool } from '../../src/services/ai/tools/index.js';

const fake = vi.hoisted(() => ({ ranked: [], all: [], sure: [] }));
vi.mock('../../src/domain/bestOptions.js', async original => {
  const visible = (list, hidden) => list.filter(o => !hidden?.has(o.cfg.method));
  return {
    ...(/** @type {object} */ (await original())),
    huntOptions: p => (p.key === '65' ? fake.all : []),
    bestOptions: (p, data, { hidden, owns = () => true } = {}) => {
      // Une option par jeu, la première visible ; les suivantes dans `more`.
      const byGame = p.key === '65' ? [...new Set(fake.ranked.map(o => o.game))].map(g => visible(fake.ranked.filter(o => o.game === g), hidden)) : [];
      const ranked = byGame.filter(l => l.length).map(([best, ...more]) => ({ ...best, more }));
      return { main: ranked.filter(o => owns(o.game)), others: ranked.filter(o => !owns(o.game)), extra: [], sure: p.key === '65' ? fake.sure : [] };
    }
  };
});

const option = (game, method, odds, extra = {}) => ({ game, cfg: { game, method, opts: {}, charm: true }, odds, label: method, locations: ['Route 5'], ...extra });
const VIA = option('xy', 'radar', 95, { label: 'Kadabra : Poké Radar (chaîne 40), puis évolution', note: 'Il évolue par échange.', via: '64' });
const MASUDA = option('xy', 'masuda', 512, { label: 'Méthode Masuda', versions: ['Pokémon X'] });
const RANDOM = option('swsh', 'dynamax', 100, { label: 'Expédition Dynamax (rencontre en chemin)', aside: true });

const call = async (name, args, settings = {}) => {
  const actions = [];
  const s = {
    shinies: {}, catchesByKey: {}, wishlist: {}, catches: [], hunts: [], lists: [], ui: {},
    settings: { defaultGame: 'xy', charm: true, myGames: [], charmGames: {}, hiddenMethods: [], ...settings }
  };
  const out = /** @type {any} */ (await runTool(name, args, { s, onAction: a => actions.push(a) }));
  return { out, actions };
};

beforeEach(() => {
  Object.assign(fake, { ranked: [VIA, MASUDA], all: [RANDOM, MASUDA], sure: [] });
  // Avant la fermeture de la Banque, quelle que soit la date du jour.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T19:00:00') });
});
afterEach(() => { vi.useRealTimers(); });

describe('pré-évolution plus simple à chasser', () => {
  it('la carte la vise, et la réponse dit quoi en faire', async () => {
    const { out, actions } = await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy' });
    expect(actions[0]).toMatchObject({ key: '64', evolveTo: '65', cfg: { game: 'xy', method: 'radar' }, confirmed: true });
    expect(out).toMatchObject({ pokemon_a_chasser: 'Kadabra', remarque: 'Il évolue par échange.' });
    expect(out.carte).toContain('Chasser Kadabra');
    expect(out.a_savoir).toMatch(/Kadabra.*évoluer en Alakazam/);
  });

  it('Méga-Évolution : la pré-évolution devient l\'espèce, qu\'on transforme ensuite', async () => {
    const { out, actions } = await call('proposer_chasse', { pokemon: 'Méga-Alakazam', jeu: 'xy' });
    expect(actions[0]).toMatchObject({ key: '64', evolveTo: '65' });
    expect(out.a_savoir).toMatch(/Kadabra.*évoluer en Alakazam.*un Alakazam shiny/);
  });

  it('une autre méthode du même jeu, demandée par son nom : le Pokémon lui-même', async () => {
    const { out, actions } = await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy', methode: 'masuda' });
    expect(actions[0]).toMatchObject({ key: '65', cfg: { method: 'masuda' } });
    expect(actions[0]).not.toHaveProperty('evolveTo');
    expect(out.pokemon_a_chasser).toBeUndefined();
  });

  it('méthode masquée : retrouvée si l\'utilisateur la demande', async () => {
    const settings = { hiddenMethods: ['radar'] };
    expect((await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy' }, settings)).actions[0].cfg.method).toBe('masuda');
    await expect(call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy', methode: 'radar' }, settings)).rejects.toThrow(/masqué/);
    const asked = await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy', methode: 'radar', demande_explicite: true }, settings);
    expect(asked.actions[0]).toMatchObject({ key: '64', evolveTo: '65' });
  });

  it('meilleures_options, ce_soir et priorites_banque la donnent aussi', async () => {
    const best = await call('meilleures_options', { pokemon: 'Alakazam' });
    expect(best.out.options[0]).toMatchObject({ jeu_id: 'xy', pokemon_a_chasser: 'Kadabra', autres_methodes: ['Méthode Masuda, Pokémon X seulement (1/512)'] });
    const tonight = await call('ce_soir', { minutes: 60, consoles: ['3ds'] });
    expect(tonight.out.sessions[0].pokemon).toEqual([{ cle: '65', nom: 'Alakazam', a_chasser: 'Kadabra' }]);
    const bank = await call('priorites_banque', {});
    expect(bank.out.seulement_ds_3ds.pokemon[0]).toMatchObject({ cle: '65', a_chasser: 'Kadabra', methode_id: 'radar' });
  });
});

describe('rencontre au hasard, impossible à viser', () => {
  it('jamais proposée d\'elle-même, acceptée si elle est demandée', async () => {
    await expect(call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'swsh' })).rejects.toThrow(/au hasard.*Expédition Dynamax.*Possible : xy/);
    const { out, actions } = await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'swsh', methode: 'dynamax' });
    expect(actions[0]).toMatchObject({ key: '65', confirmed: true });
    expect(out.reglages).toMatch(/rencontre en chemin/);
  });
});

it('shiny assuré et versions : transmis tels quels', async () => {
  fake.sure = [option('hgss', 'event', 1, { locations: ['Lac Colère'], note: 'Rencontre obligatoire.', guaranteed: true })];
  fake.ranked = [MASUDA];
  const { out } = await call('meilleures_options', { pokemon: 'Alakazam' });
  expect(out.shiny_assure).toEqual([{ jeu: 'HeartGold / SoulSilver', jeu_id: 'hgss', lieux: ['Lac Colère'], comment: 'Rencontre obligatoire.' }]);
  expect(out.options[0].versions).toEqual(['Pokémon X']);
  fake.sure = [];
  expect((await call('meilleures_options', { pokemon: 'Alakazam' })).out.shiny_assure).toBeUndefined();
});

describe('horde : cinq Pokémon à la fois', () => {
  const HORDE = option('xy', 'horde', 1366, { label: 'Hordes' });

  it('le taux de chacun, et celui de la horde affiché par les écrans', async () => {
    fake.ranked = [HORDE];
    const rates = { taux: '1/1366', pokemon_par_rencontre: 5, taux_par_rencontre: '1/274' };
    expect((await call('meilleures_options', { pokemon: 'Alakazam' })).out.options[0]).toMatchObject(rates);
    expect((await call('proposer_chasse', { pokemon: 'Alakazam', jeu: 'xy' })).out).toMatchObject(rates);
    expect((await call('ce_soir', { minutes: 60, consoles: ['3ds'] })).out.sessions[0]).toMatchObject(rates);
  });

  it('en une ligne : le taux par horde', async () => {
    fake.ranked = [HORDE];
    expect((await call('priorites_banque', {})).out.seulement_ds_3ds.pokemon[0].meilleur_ds_3ds).toMatch(/Hordes · 1\/274 par horde$/);
    fake.ranked = [VIA, HORDE];
    expect((await call('meilleures_options', { pokemon: 'Alakazam' })).out.options[0].autres_methodes).toEqual(['Hordes (1/274 par horde)']);
  });

  it('ailleurs, rien de plus', async () => {
    expect((await call('meilleures_options', { pokemon: 'Alakazam' })).out.options[0]).not.toHaveProperty('taux_par_rencontre');
  });
});
