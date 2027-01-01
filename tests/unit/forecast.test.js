import { describe, it, expect } from 'vitest';
import { forecast } from '../../src/domain/forecast.js';
import { MAIN_DEX } from '../../src/data/pokedex.js';

const DAY = 86400000;
const NOW = Date.parse('2026-10-08T12:00:00Z');
const inRegion = id => MAIN_DEX.filter(p => p.region === id && !p.isShinyLocked && !p.isForm);
/** Une capture par nombre de jours écoulés, chacune d'une espèce différente de la région. */
const caught = (region, ...daysAgo) => daysAgo.map((d, i) => ({ key: inRegion(region)[i].key, timestamp: d === null ? 0 : NOW - d * DAY }));
const region = (f, id) => f.regions.find(r => r.id === id);

describe('assez de captures pour une date de fin ?', () => {
  it('des shiny saisis le même jour, ou en moins de 14 jours, ne donnent pas un rythme', () => {
    expect(forecast(caught('kanto', 0, 0, 0, 0, 0), NOW)).toMatchObject({ window: null, eta: null });
    expect(forecast(caught('kanto', 0, 3, 13), NOW)).toMatchObject({ window: null, eta: null });
    expect(forecast(caught('kanto', 0, 14), NOW)).toMatchObject({ window: null, eta: null });
    expect(forecast(caught('kanto', 0, 3, 14), NOW)).toMatchObject({ window: 90, recent: 3 });
  });

  it('14 jours du calendrier, quelle que soit l\'heure des captures', () => {
    const [a, b, c] = inRegion('kanto');
    const at = (p, iso) => ({ key: p.key, timestamp: new Date(iso).getTime() });
    expect(forecast([at(a, '2026-09-24T18:00'), at(b, '2026-10-01T12:00'), at(c, '2026-10-08T08:00')], NOW).window).toBe(90);
  });

  it('trop groupées sur 3 mois : la fenêtre de 12 mois prend le relais', () => {
    const f = forecast(caught('kanto', 1, 2, 3, 200), NOW);
    expect(f).toMatchObject({ window: 365, recent: 4 });
    expect(f.eta).toBeCloseTo(NOW + (f.remaining / (4 / 365)) * DAY, -3);
  });

  it('les shiny sans date ne comptent pas', () => {
    expect(forecast(caught('kanto', 0, 20, null, null), NOW).eta).toBe(null);
    expect(forecast(caught('kanto', 0, 20, 30, null), NOW).recent).toBe(3);
  });
});

describe('date de fin par région', () => {
  it('même règle que pour le total : rien sur une ou deux captures', () => {
    const f = forecast([...caught('kanto', 5, 30, 60), ...caught('johto', 10), ...caught('unova', 10, 40)], NOW);
    expect(f.recent).toBe(6);
    expect(region(f, 'kanto').eta).toBeGreaterThan(NOW);
    expect(region(f, 'johto').eta).toBe(null);
    expect(region(f, 'unova').eta).toBe(null);
  });

  it('une région peu chassée est estimée sur 12 mois', () => {
    const f = forecast([...caught('kanto', 5, 30, 60), ...caught('johto', 10, 120, 300)], NOW);
    const johto = region(f, 'johto');
    expect(f.window).toBe(90);
    expect(johto.eta).toBeCloseTo(NOW + (johto.left / (3 / 365)) * DAY, -3);
  });

  it('région terminée', () => {
    const all = inRegion('hisui').concat(MAIN_DEX.filter(p => p.region === 'hisui' && p.isForm)).map(p => ({ key: p.key, timestamp: 0 }));
    expect(region(forecast([...all, ...caught('kanto', 5, 30, 60)], NOW), 'hisui')).toMatchObject({ left: 0, eta: 0 });
  });
});
