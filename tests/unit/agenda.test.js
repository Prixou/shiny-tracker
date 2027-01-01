import { describe, it, expect } from 'vitest';
import { EVENTS, EVENTS_UPDATED, EVENT_TYPES, eventStatus } from '../../src/data/events.js';
import { BALL_BY_ID } from '../../src/data/constants.js';
import { getPokemon } from '../../src/data/pokedex.js';
import {
  agendaGroups, agendaIsOld, eventBadge, eventCountdown, eventHunt, eventPeriod, eventPokemon, giftCatch, isReceived
} from '../../src/domain/agenda.js';
import { createCatch } from '../../src/domain/catch.js';

const event = id => EVENTS.find(e => e.id === id);
const at = iso => Date.parse(iso);
const TODAY = at('2026-12-31T12:00:00Z');

describe('agenda : données', () => {
  it('à jour au 31 décembre 2026, avec des Pokémon, des sources et des codes valides', () => {
    expect(EVENTS_UPDATED >= '2026-12-31').toBe(true);
    for (const e of EVENTS) {
      expect(EVENT_TYPES[e.type], e.id).toBeTruthy();
      expect(e.url, e.id).toMatch(/^https:\/\//);
      for (const { p, gift } of eventPokemon(e)) {
        expect(p, e.id).toBeTruthy();
        if (gift?.ball) expect(BALL_BY_ID[gift.ball]).toBeTruthy();
      }
      for (const code of e.codes || []) expect(code).toMatch(/^[A-Z0-9]+$/);
    }
  });

  it('shiny offerts en ce moment : Xerneas, Yveltal et les six cadeaux de Pokémon HOME', () => {
    const { shiny } = agendaGroups(EVENTS, TODAY);
    expect(shiny.map(e => e.id)).toEqual(['za-shiny-xerneas', 'za-shiny-yveltal', 'home-shiny-gifts']);
    expect(event('za-shiny-xerneas')).toMatchObject({ codes: ['CELEBRATE30TH'], end: '2027-01-07' });
    expect(event('za-shiny-yveltal')).toMatchObject({ codes: ['ENJ0YH0L1DAYS'], end: '2027-02-04' });
    const names = eventPokemon(event('home-shiny-gifts')).map(x => x.p.name);
    expect(names.sort()).toEqual(['Amovénus', 'Keldeo', 'Manaphy', 'Meloetta', 'Meltan', 'Volcanion']);
  });

  it('évènements du moment, et raids 7★ terminés le 3 décembre', () => {
    const live = EVENTS.filter(e => eventStatus(e, TODAY) === 'live').map(e => e.id);
    expect(live).toEqual(expect.arrayContaining(['sv-raids-paradox', 'za-vivillon-pokeball', 'za-code-prepar1ng', 'champions-reg-md', 'bank-closing']));
    const reruns = event('sv-powerhouse-reruns');
    expect(reruns.approx).toBeFalsy();
    expect(eventStatus(reruns, at('2026-12-03T20:00:00Z'))).toBe('live');
    expect(eventStatus(reruns, at('2026-12-04T00:00:00Z'))).toBe('past');
    expect(event('za-switch2-edition').desc).toContain('100 Hyper Balls');
    expect(event('za-switch2-edition').desc).not.toMatch(/confirmer|serait/);
  });
});

describe('agenda : dates', () => {
  it('une date sans heure compte toute la journée', () => {
    const e = { start: '2026-11-12', end: '2027-01-07' };
    expect(eventStatus(e, at('2026-11-11T23:59:00Z'))).toBe('soon');
    expect(eventStatus(e, at('2027-01-07T22:00:00Z'))).toBe('live');
    expect(eventStatus(e, at('2027-01-08T00:00:00Z'))).toBe('past');
  });

  it('période en français : fin pour un évènement en cours, début et fin sinon', () => {
    const xerneas = { type: 'distribution', start: '2026-11-12', end: '2027-01-07' };
    expect(eventPeriod(xerneas, 'live')).toBe('Jusqu\'au 7 janv. 2027');
    expect(eventPeriod(xerneas, 'past')).toBe('Du 12 nov. 2026 au 7 janv. 2027');
    expect(eventPeriod({ start: '2026-10-23', end: '2026-12-03' }, 'past')).toBe('Du 23 oct. au 3 déc. 2026');
    expect(eventPeriod({ start: '2027-01-29', end: '2027-02-01' }, 'soon')).toBe('Du 29 janv. au 1er févr. 2027');
    expect(eventPeriod({ start: '2026-10-29T10:00:00', end: '2026-10-29T18:00:00' }, 'past')).toBe('Le 29 oct. 2026');
    expect(eventPeriod({ start: '2026-01-01', end: null }, 'live')).toBe('Sans date de fin connue');
    expect(eventPeriod({ start: '2027-03-01', end: null }, 'soon')).toBe('À partir du 1er mars 2027');
    expect(eventPeriod(event('za-switch2-edition'), 'past')).toBe('Le 29 oct. 2026');
  });

  it('heure de fin exacte affichée à l\'heure du téléphone', () => {
    const end = new Date(2027, 1, 26, 4, 0).toISOString();
    expect(eventPeriod({ start: '2026-08-13', end }, 'live')).toBe('Jusqu\'au 26 févr. 2027 à 4\u00a0h');
    expect(eventPeriod({ start: '2026-08-13', end: new Date(2027, 1, 26, 2, 5).toISOString() }, 'live')).toBe('Jusqu\'au 26 févr. 2027 à 2\u00a0h\u00a005');
  });

  it('compte à rebours : jours, demain, dernier jour, heures', () => {
    const noon = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
    const xerneas = { type: 'distribution', start: '2026-11-12', end: '2027-01-07' };
    expect(eventCountdown(xerneas, 'live', noon(2026, 12, 31))).toBe('Se termine dans 7\u00a0j');
    expect(eventCountdown(xerneas, 'live', noon(2027, 1, 6))).toBe('Se termine demain');
    // Heure de fin non annoncée : pas d'heures inventées.
    expect(eventCountdown(xerneas, 'live', noon(2027, 1, 7))).toBe('Dernier jour');
    expect(eventCountdown(xerneas, 'soon', noon(2026, 11, 11))).toBe('Commence demain');
    expect(eventCountdown(xerneas, 'soon', noon(2026, 11, 2))).toBe('Commence dans 10\u00a0j');
    // Déjà le jour dit en France, pas encore en UTC.
    expect(eventCountdown(xerneas, 'soon', noon(2026, 11, 12, 0))).toBe('Commence aujourd\'hui');
    expect(eventCountdown(xerneas, 'live', noon(2027, 1, 8, 0))).toBe('Dernier jour');
    const exact = { type: 'tournament', start: '2026-11-12', end: new Date(2027, 0, 7, 17).toISOString() };
    expect(eventCountdown(exact, 'live', noon(2027, 1, 7))).toBe('Se termine dans 5\u00a0h');
    expect(eventCountdown({ ...exact, type: 'deadline' }, 'live', noon(2026, 12, 31))).toBe('Plus que 7\u00a0j');
    expect(eventCountdown({ ...exact, type: 'deadline' }, 'live', noon(2027, 1, 6))).toBe('Plus qu\'un jour');
    expect(eventCountdown({ ...exact, type: 'deadline' }, 'live', noon(2027, 1, 7))).toBe('Plus que 5\u00a0h');
    expect(eventCountdown({ ...exact, type: 'deadline' }, 'live', new Date(2027, 0, 7, 16, 30).getTime())).toBe('Moins d\'une heure');
    const soonExact = { type: 'tournament', start: new Date(2027, 0, 29, 3).toISOString(), end: '2027-02-01T01:59:00Z' };
    expect(eventCountdown(soonExact, 'soon', noon(2027, 1, 29, 1))).toBe('Commence dans 2\u00a0h');
    expect(eventCountdown(soonExact, 'soon', new Date(2027, 0, 29, 2, 30).getTime())).toBe('Commence dans moins d\'une heure');
    expect(eventCountdown({ type: 'code', start: '2026-01-01', end: null }, 'live', noon(2026, 12, 31))).toBe(null);
    expect(eventCountdown(xerneas, 'past', noon(2027, 1, 9))).toBe(null);
  });

  it('ordre : ce qui se termine en premier d\'abord, sans date de fin à la fin, passés du plus récent au plus ancien', () => {
    const list = [
      { id: 'sans-fin', type: 'code', start: '2026-01-01', end: null },
      { id: 'tard', type: 'code', start: '2026-01-01', end: '2027-03-01' },
      { id: 'tot', type: 'code', start: '2026-01-01', end: '2027-01-02' },
      { id: 'bientot2', type: 'raid', start: '2027-02-01', end: '2027-02-02' },
      { id: 'bientot1', type: 'raid', start: '2027-01-15', end: '2027-02-20' },
      { id: 'vieux', type: 'raid', start: '2026-02-01', end: '2026-02-02' },
      { id: 'recent', type: 'raid', start: '2026-12-01', end: '2026-12-02' },
      { id: 'cadeau', type: 'distribution', shiny: 'gift', start: '2026-01-01', end: null }
    ];
    const ids = Object.fromEntries(Object.entries(agendaGroups(list, TODAY)).map(([k, v]) => [k, v.map(e => e.id)]));
    expect(ids).toEqual({ shiny: ['cadeau'], live: ['tot', 'tard', 'sans-fin'], soon: ['bientot1', 'bientot2'], past: ['recent', 'vieux'] });
  });

  it('prévient quand l\'agenda n\'a pas été mis à jour depuis longtemps', () => {
    expect(agendaIsOld('2026-12-31', at('2027-01-20T12:00:00Z'))).toBe(false);
    expect(agendaIsOld('2026-12-31', at('2027-03-01T12:00:00Z'))).toBe(true);
  });
});

describe('agenda : badge selon l\'évènement', () => {
  it.each([
    ['za-shiny-xerneas', 'Shiny offert', true],
    ['home-shiny-gifts', 'Shiny offert', true],
    ['home-frlg-celebi', 'Cadeau HOME', false],
    ['sv-glimmet-outbreak', 'Shiny boosté', true],
    ['sv-tyranitar-7', 'Raid 7★', false],
    ['sv-raids-paradox', 'Raid 5★', false],
    ['za-code-prepar1ng', 'Code', false]
  ])('%s : « %s »', (id, label, shiny) => {
    expect(eventBadge(event(id))).toEqual({ label, shiny });
  });
});

describe('agenda : cadeau reçu', () => {
  const xerneas = event('za-shiny-xerneas').gifts[0];
  const keldeo = event('home-shiny-gifts').gifts.find(g => g.key === '647');

  it('capture pré-remplie : jeu, méthode évènement, date du jour, provisoire si le Pokémon est normalement bloqué', () => {
    const c = createCatch(xerneas.key, giftCatch(xerneas));
    expect(c).toMatchObject({ key: '716', game: 'za', method: 'event', provisional: true, ball: 'memoireball', level: 100, odds: 1, count: 0 });
    expect(c.date).toBe(createCatch('716').date);
    expect(giftCatch(keldeo)).toMatchObject({ game: 'other', method: 'event', provisional: true, ball: 'pokeball' });
    for (const e of EVENTS) for (const g of e.gifts || []) expect(giftCatch(g).provisional, g.key).toBe(true);
    // Pokémon chassable dans ce jeu (Heatran de Rubis Oméga / Saphir Alpha) : exemplaire définitif. Rayquaza, lui, y est bloqué.
    expect(giftCatch({ key: '485', game: 'oras' }).provisional).toBe(false);
    expect(giftCatch({ key: '384', game: 'oras' }).provisional).toBe(true);
  });

  it('« Reçu » : seulement pour un exemplaire qui vient de cette distribution', () => {
    const copy = (key, extra) => [createCatch(key, extra)];
    expect(isReceived(xerneas, [])).toBe(false);
    expect(isReceived(xerneas, undefined)).toBe(false);
    expect(isReceived(xerneas, copy('716', giftCatch(xerneas)))).toBe(true);
    // Noté à la main dans Z-A : il y est bloqué, il vient forcément du cadeau.
    expect(isReceived(xerneas, copy('716', { game: 'za', method: 'za_wild' }))).toBe(true);
    // Chassé en Expédition Dynamax : le cadeau reste à prendre.
    expect(isReceived(xerneas, copy('716', { game: 'swsh', method: 'dynamax' }))).toBe(false);
    expect(isReceived(keldeo, copy('647', giftCatch(keldeo)))).toBe(true);
    expect(isReceived(keldeo, copy('647', { game: 'swsh', method: 'other', provisional: true }))).toBe(true);
    // Noté « Autre / Évènement » depuis le début de la distribution : c'est ce cadeau. Avant : un autre.
    const elsewhere = date => copy('716', { game: 'other', method: 'event', date });
    expect(isReceived(xerneas, elsewhere('2026-11-20'), '2026-11-12')).toBe(true);
    expect(isReceived(xerneas, elsewhere('2021-05-01'), '2026-11-12')).toBe(false);
    expect(isReceived(xerneas, elsewhere('2026-11-20'))).toBe(false);
    // Meltan de Pokémon GO : ce n'est pas le cadeau de HOME.
    expect(isReceived({ key: '808', game: 'other' }, copy('808', { game: 'pogo', method: 'go_boosted' }))).toBe(false);
    // Pokémon chassable dans ce jeu : il faut la méthode « évènement ».
    const heatran = { key: '485', game: 'oras' };
    expect(isReceived(heatran, copy('485', { game: 'oras', method: 'reset' }))).toBe(false);
    expect(isReceived(heatran, copy('485', { game: 'oras', method: 'event' }))).toBe(true);
  });
});

describe('agenda : chasse d\'un évènement boosté', () => {
  it('taux avec ou sans le Charme de l\'utilisateur', () => {
    const e = event('sv-glimmet-outbreak');
    expect(Math.round(eventHunt(e, {}).odds)).toBe(155);
    expect(eventHunt(e, {}).cfg).toMatchObject({ game: 'sv', method: 'sv_wild', charm: false });
    expect(Math.round(eventHunt(e, { charmGames: { sv: true } }).odds)).toBe(144);
    expect(eventHunt(event('za-shiny-xerneas'), {})).toBe(null);
  });
  it('Pokémon concernés, chacun une seule fois', () => {
    expect(eventPokemon(event('sv-glimmet-outbreak')).map(x => x.p.name)).toEqual(['Germéclat', 'Floréclat']);
    expect(eventPokemon(event('za-vivillon-pokeball'))[0].p).toBe(getPokemon('v-vivillon-poke-ball'));
    expect(eventPokemon(event('champions-reg-md'))).toEqual([]);
  });
});
