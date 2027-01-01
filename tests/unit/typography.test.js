import { describe, it, expect } from 'vitest';
import { EVENTS } from '../../src/data/events.js';
import { METHODS, unitOf } from '../../src/data/methods.js';
import { GAMES } from '../../src/data/games.js';
import { dateText, fmtPercent, formatDate, formatTime, frSpaces, joinNames, ofUnit, plural, withPoint } from '../../src/lib/format.js';

// Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne.
const BREAKABLE = /( [:;!?%»](?=[\s.,)…]|$))|(« )/;

describe('typographie française', () => {
  it('pluriel : 0 et 1 au singulier', () => {
    expect([0, 1, 2, 30].map(n => `${n} ${plural(n, 'possible', 'possibles')}`)).toEqual(['0 possible', '1 possible', '2 possibles', '30 possibles']);
  });

  it('énumération : une virgule entre les noms, « et » avant le dernier', () => {
    expect([[], ['a'], ['a', 'b'], ['a', 'b', 'c']].map(joinNames)).toEqual(['', 'a', 'a et b', 'a, b et c']);
  });

  it('« de » élidé devant une voyelle, pour toutes les unités comptées', () => {
    const units = new Set(METHODS.map(m => ofUnit(unitOf({ method: m.id }))));
    expect(units).toEqual(new Set(['de rencontres', 'd\'œufs', 'de resets', 'd\'appels', 'de prises', 'd\'expéditions', 'de captures', 'de raids',
      'de téléportations', 'de bancs', 'de passages', 'de fossiles', 'de tentatives']));
  });

  it('point final : un seul, même après un jeu abrégé (« Champ. »)', () => {
    expect(GAMES.map(g => withPoint(`Dans ${g.short}`)).filter(text => !/[^.]\.$/.test(text))).toEqual([]);
    expect([withPoint('Dans ÉV'), withPoint('Dans Champ.')]).toEqual(['Dans ÉV.', 'Dans Champ.']);
  });

  it('espaces insécables : pourcentages et textes', () => {
    expect(fmtPercent(0.5)).toBe('50\u00a0%');
    expect(fmtPercent(0.0004)).toBe('<\u00a00,1\u00a0%');
    expect(fmtPercent(0.9995)).toBe('>\u00a099,9\u00a0%');
    expect(frSpaces('Bravo ! « Shiny » : 50 %, vraiment ? oui ; https://a.fr/?b=1')).toBe('Bravo\u00a0! «\u00a0Shiny\u00a0»\u00a0: 50\u00a0%, vraiment\u00a0? oui\u00a0; https://a.fr/?b=1');
  });

  it('date : « 1er » pour le premier du mois, et lui seul', () => {
    expect(['2027-01-01', '2026-10-01', '2026-10-11', '2026-12-21', '2026-12-31'].map(formatDate)).toEqual(['1er janv. 2027', '1er oct. 2026', '11 oct. 2026', '21 déc. 2026', '31 déc. 2026']);
    expect(dateText(new Date(2027, 0, 1), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })).toBe('vendredi 1er janvier 2027');
    expect(dateText(new Date(2027, 0, 1), { month: 'long', year: 'numeric' })).toBe('janvier 2027');
  });

  it('heure : « 4 h », « 2 h 59 », « 16 h 41 »', () => {
    expect([[4, 0], [2, 59], [16, 41], [0, 5]].map(([h, m]) => formatTime(new Date(2027, 1, 26, h, m)))).toEqual(['4\u00a0h', '2\u00a0h\u00a059', '16\u00a0h\u00a041', '0\u00a0h\u00a005']);
  });

  it('textes de l\'Agenda', () => {
    for (const e of EVENTS) for (const text of [e.title, e.desc, ...(e.gifts || []).map(g => g.note || '')]) expect(text, e.id).not.toMatch(BREAKABLE);
  });
});
