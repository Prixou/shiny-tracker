import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { defaultPlatforms, onPlatforms, rankTonight, sessionOdds, tonightCandidates, tonightPlan, tonightSessions } from '../../src/domain/tonight.js';
import { bestOptions } from '../../src/domain/bestOptions.js';
import { personalPace, paceFor } from '../../src/domain/pace.js';
import { placesOf, wildForm } from '../../src/domain/places.js';
import { DEFAULT_PACE } from '../../src/data/pace.js';
import { createHunt } from '../../src/domain/hunt.js';
import { averageEncounters } from '../../src/data/odds.js';
import { createCatch, latestByKey } from '../../src/domain/catch.js';
import { bestOptionsPrefs, DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { WORMHOLES } from '../../src/data/fixed.js';
import { GAME_BY_ID } from '../../src/data/games.js';
import { getPokemon, MAIN_DEX } from '../../src/data/pokedex.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const HOUR = 3600000;
const NOW = Date.parse('2026-10-08T20:00:00Z');
const prefsFor = myGames => bestOptionsPrefs({ ...DEFAULT_SETTINGS, myGames });
const hunt = (method, count, hours, extra = {}) => ({ ...createHunt({ targetId: '25', game: 'sv', method }), count, elapsedMs: hours * HOUR, ...extra });

describe('rythme de chasse', () => {
  it('ton rythme par méthode, à partir de 30 minutes de chasses chronométrées', () => {
    const pace = personalPace([hunt('sv_wild', 1000, 1), hunt('sv_wild', 500, 1), hunt('masuda', 50, 0.1), hunt('reset', 30, 0.25)], NOW);
    expect(pace.sv_wild).toEqual({ pace: 750, hours: 2 });
    expect(pace.masuda).toBeUndefined(); // moins de 10 minutes
    expect(pace.reset).toBeUndefined(); // moins de 30 minutes au total
    // Une chasse de 6 minutes, deux fois plus rapide : trop courte pour entrer dans la moyenne.
    expect(personalPace([hunt('reset', 90, 1), hunt('reset', 18, 0.1)], NOW).reset).toEqual({ pace: 90, hours: 1 });
  });

  it('ce qui a été compté sans chrono n\'entre pas dans le rythme', () => {
    // Chasse reprise à 5 000 : seules les 200 rencontres comptées depuis, en 1 h, font le rythme.
    const resumed = { ...createHunt({ targetId: '25', game: 'sv', method: 'sv_wild', count: 5000 }), count: 5200, elapsedMs: HOUR };
    expect(resumed.offTimer).toBe(5000);
    expect(personalPace([resumed], NOW).sv_wild.pace).toBe(200);
    // Chasse d'une ancienne version (départ non noté) : un rythme impossible est ignoré.
    expect(personalPace([hunt('masuda', 4000, 1)], NOW).masuda).toBeUndefined();
  });

  it('ton rythme d\'abord, sinon l\'estimation ; une distribution ne se chasse pas', () => {
    expect(paceFor('sv_wild', { sv_wild: { pace: 750 } })).toEqual({ pace: 750, mine: true });
    expect(paceFor('reset', {})).toEqual({ pace: DEFAULT_PACE.reset, mine: false });
    expect(paceFor('event', {})).toBeNull();
  });
});

describe('que chasser ce soir', () => {
  it('chance de trouver en un temps donné et consoles', () => {
    const reset = { game: 'usum', method: 'reset', opts: {}, charm: false, customOdds: null };
    expect(sessionOdds(reset, 4096, 1).chance).toBeCloseTo(1 - Math.exp(-1), 3);
    expect(sessionOdds(reset, 4096, 1).avgHours).toBeCloseTo(1, 6);
    expect(sessionOdds(reset, 400, 0).chance).toBe(0);
    expect(onPlatforms('gsc', ['3ds'])).toBe(true); // Console virtuelle
    expect(onPlatforms('sv', ['3ds', 'ds'])).toBe(false);
    expect(defaultPlatforms([])).toEqual(['switch', '3ds']);
    expect(defaultPlatforms(['sv', 'gsc', 'bw', 'pogo'])).toEqual(['switch', '3ds', 'ds']); // GO : pas de living dex
    expect(onPlatforms('frlg', ['switch'])).toBe(true); // Rouge Feu / Vert Feuille : cartouche GBA et version Switch
    expect(onPlatforms('frlg', ['gba'])).toBe(true);
  });

  it('méthode à chaîne : on part de 0, pas du taux maximal', () => {
    // Poké Radar de X / Y, 30 minutes à 120 rencontres par heure : 60 rencontres, dont 40 pour monter la chaîne.
    const radar = { game: 'xy', method: 'radar', opts: {}, charm: false, customOdds: null };
    const { chance, avgHours } = sessionOdds(radar, 120, 0.5);
    expect(1 - (1 - 1 / 100) ** 60).toBeCloseTo(0.453, 2); // ce qu'on annoncerait avec 1/100 dès le départ
    expect(chance).toBeGreaterThan(0.2);
    expect(chance).toBeLessThan(0.27);
    expect(avgHours).toBeGreaterThan(1); // 100 rencontres à plein taux feraient 50 minutes
  });

  it('seulement les manquants chassables dans tes jeux sur les consoles choisies, du plus probable au moins probable', () => {
    const shinies = latestByKey([createCatch('25', {}, DEFAULT_SETTINGS)]);
    const plan = tonightPlan(data, { shinies, prefs: prefsFor(['sv']), hours: 1, platforms: ['switch'], now: NOW });
    expect(plan.length).toBeGreaterThan(5);
    expect(plan.every(o => o.option.game === 'sv' && !o.p.isShinyLocked && o.p.key !== '25')).toBe(true);
    expect(plan.map(o => o.score)).toEqual([...plan.map(o => o.score)].sort((a, b) => b - a));
    expect(plan[0].chance).toBeGreaterThan(0.2);
    expect(plan[0].avgHours).toBeCloseTo(averageEncounters(plan[0].option.cfg) / plan[0].pace, 6);
    expect(tonightPlan(data, { shinies, prefs: prefsFor(['sv']), hours: 1, platforms: ['3ds'], now: NOW })).toEqual([]);
  });

  it('compte toutes les méthodes d\'un jeu : un taux un peu moins bon, mais bien plus rapide, peut gagner', () => {
    const prefs = prefsFor(['xy']);
    const plan = tonightPlan(data, { shinies: {}, prefs, hours: 1, platforms: ['3ds'], now: NOW });
    // Togepi en X / Y : la Masuda a le meilleur taux, le Safari des Amis va presque deux fois plus vite.
    expect(bestOptions(getPokemon('175'), data, prefs).main[0].cfg.method).toBe('masuda');
    expect(plan.find(o => o.p.key === '175').option.cfg.method).toBe('friend_safari');
    expect(new Set(plan.map(o => o.p.key)).size).toBe(plan.length); // chaque Pokémon une seule fois
  });

  it('plus de temps, plus de chances ; ton rythme change l\'estimation', () => {
    const base = { shinies: {}, prefs: prefsFor(['sv']), platforms: ['switch'], now: NOW, limit: 1 };
    const [short] = tonightPlan(data, { ...base, hours: 0.5 });
    const [long] = tonightPlan(data, { ...base, hours: 3 });
    expect(long.chance).toBeGreaterThan(short.chance);
    const method = short.option.cfg.method;
    const [fast] = tonightPlan(data, { ...base, hours: 0.5, personal: { [method]: { pace: DEFAULT_PACE[method] * 3 } } });
    expect(fast.mine).toBe(true);
    expect(fast.chance).toBeGreaterThan(short.chance);
  });

  it('bonus : objectifs, évènement shiny en cours, et DS / 3DS avant la fermeture de la Banque', () => {
    const base = { shinies: {}, prefs: prefsFor(['sv']), hours: 1, platforms: ['switch'], now: NOW, limit: 400 };
    const plan = tonightPlan(data, base);
    const later = plan.at(-1);
    const wished = tonightPlan(data, { ...base, wishlist: { [later.p.key]: true } });
    expect(wished.findIndex(o => o.p.key === later.p.key)).toBeLessThan(plan.length - 1);
    expect(wished.find(o => o.p.key === later.p.key).wished).toBe(true);

    // Apparitions massives boostées de Germéclat (Agenda), pendant l'évènement.
    const during = tonightPlan(data, { ...base, now: Date.parse('2026-08-10T12:00:00Z') });
    expect(during[0]).toMatchObject({ event: true });
    expect(['969', '970']).toContain(during[0].p.key);
    expect(tonightPlan(data, base).some(o => o.event)).toBe(false);

    const legacy = { shinies: {}, prefs: prefsFor(['xy', 'oras', 'sm', 'usum']), hours: 2, platforms: ['3ds'], limit: 400 };
    const before = tonightPlan(data, { ...legacy, now: NOW });
    expect(before.some(o => o.bank)).toBe(true);
    expect(before.every(o => GAME_BY_ID[o.option.game].platform === '3ds')).toBe(true);
    expect(tonightPlan(data, { ...legacy, now: Date.parse('2027-03-01T00:00:00Z') }).some(o => o.bank)).toBe(false);
  });

  it('bonus Banque : à chance voisine, un Pokémon introuvable sur Switch passe devant, tant qu\'elle est ouverte', () => {
    const candidate = (key, odds, noSwitch) => ({
      p: getPokemon(key), noSwitch, options: [{ game: 'usum', cfg: { game: 'usum', method: 'reset', opts: {}, customOdds: odds }, odds, label: '', locations: [] }]
    });
    const order = bankTime => rankTonight([candidate('25', 1000, false), candidate('133', 1200, true)], { hours: 1, platforms: ['3ds'], bankTime }).map(o => o.p.key);
    expect(order(true)).toEqual(['133', '25']);
    expect(order(false)).toEqual(['25', '133']);
  });

  it('espèce tirée par le jeu : la chance baisse quand tu en as déjà une partie', () => {
    const base = { prefs: prefsFor(['usum']), hours: 1, platforms: ['3ds'], now: NOW };
    const red = WORMHOLES.rouge;
    expect(red).toHaveLength(5);
    const find = shinies => tonightPlan(data, { ...base, shinies }).find(o => o.p.key === '561'); // Cryptéro
    const all = find({});
    expect(all.option.cfg.method).toBe('wormhole');
    expect(all.option.useful).toBe(1); // les cinq manquent : toutes les brèches rouges servent
    const others = red.filter(k => k !== '561').slice(0, 3);
    const some = find(latestByKey(others.map(k => createCatch(k, {}, DEFAULT_SETTINGS))));
    expect(some.option.useful).toBeCloseTo(0.4, 6);
    expect(some.chance).toBeLessThan(all.chance);
  });

  it('apparitions massives d\'Hisui : jamais « visées », donc pas de bonus d\'objectif', () => {
    const candidates = tonightCandidates(data, { shinies: {}, prefs: prefsFor(['pla']), now: NOW });
    const mass = candidates.flatMap(c => c.options).filter(o => ['pla_mo', 'pla_mmo'].includes(o.cfg.method));
    expect(mass.length).toBeGreaterThan(20);
    expect(mass.every(o => o.useful === 1)).toBe(true); // rien de capturé : tout sert
    const plan = tonightPlan(data, { shinies: {}, prefs: prefsFor(['pla']), hours: 1, platforms: ['switch'], now: NOW });
    const key = plan.find(o => o.option.useful != null).p.key;
    const wished = tonightPlan(data, { shinies: {}, prefs: prefsFor(['pla']), hours: 1, platforms: ['switch'], now: NOW, wishlist: { [key]: true } });
    expect(wished.find(o => o.p.key === key).wished).toBe(false);
  });

  it('apparitions massives d\'Hisui : la forme que le jeu a à la place de la sienne compte aussi', () => {
    const white = 'v-basculin-white-striped';
    const keys = mode => MAIN_DEX.map(p => wildForm(p, 'pla')).filter(p => !p.isShinyLocked && placesOf(data, p).pla?.some(x => x.mode === mode)).map(p => p.key);
    for (const [method, mode] of [['pla_mo', 'pla-mo'], ['pla_mmo', 'pla-mmo']]) {
      const all = keys(mode);
      expect(all, mode).toContain(white);
      // Il ne manque que Bargantua Blanc et un autre : deux apparitions de la liste servent.
      const other = all.find(key => key !== white);
      const shinies = latestByKey(all.filter(key => key !== white && key !== other).map(key => createCatch(key, {}, DEFAULT_SETTINGS)));
      const { options } = tonightCandidates(data, { shinies, prefs: prefsFor(['pla']), now: NOW }).find(c => c.p.key === other);
      expect(options.find(o => o.cfg.method === method)?.useful, method).toBeCloseTo(2 / all.length, 6);
    }
  });

  it('essais lents ou genre imposé : comptés dans la durée', () => {
    // Œuf Bizarre de Cristal : 1/50 pour Lippouti, mais 5 essais par heure seulement.
    const [baby] = tonightPlan(data, { shinies: {}, prefs: prefsFor(['gsc']), hours: 1, platforms: ['3ds'], now: NOW }).filter(o => o.p.key === '238');
    expect(baby.pace).toBe(5);
    expect(baby.avgHours).toBeCloseTo(10, 6);
    // Apireine : un Apitrini sur huit est une femelle, mais la chaîne du Poké Radar ne se monte qu'une fois (pas huit fois plus long).
    const prefs = prefsFor(['xy']);
    const plan = tonightPlan(data, { shinies: {}, prefs, hours: 1, platforms: ['3ds'], now: NOW });
    const [bee, queen] = ['415', '416'].map(k => plan.find(o => o.p.key === k));
    expect(queen.option).toMatchObject({ via: '415', share: 8 });
    expect(bee.avgHours).toBeCloseTo(1.1, 1);
    expect(queen.avgHours).toBeCloseTo(7, 1);
    expect(queen.chance).toBeCloseTo(1 - (1 - bee.chance) ** (1 / 8), 2);
    // Taux constant : exactement huit fois plus long.
    const masuda = { game: 'xy', method: 'masuda', opts: {}, charm: false, customOdds: null };
    expect(sessionOdds(masuda, 80, 1, 1 / 8).avgHours / sessionOdds(masuda, 80, 1).avgHours).toBeCloseTo(8, 6);
  });

  it('objet qui n\'est plus distribué : Darkrai et Shaymin ne sont pas suggérés, Arceus si', () => {
    const keys = tonightCandidates(data, { shinies: {}, prefs: prefsFor(['bdsp']), now: NOW }).map(c => c.p.key);
    expect(keys).toContain('493');
    expect(keys).not.toContain('491');
    expect(keys).not.toContain('492');
  });

  it('évènements shiny : seulement dans tes jeux, et sauf méthode masquée', () => {
    const base = { shinies: {}, hours: 1, platforms: ['switch'], now: Date.parse('2026-08-10T12:00:00Z') };
    expect(tonightPlan(data, { ...base, prefs: prefsFor(['sv']) }).some(o => o.event)).toBe(true);
    expect(tonightPlan(data, { ...base, prefs: prefsFor(['swsh']) }).some(o => o.event)).toBe(false);
    const hidden = bestOptionsPrefs({ ...DEFAULT_SETTINGS, myGames: ['sv'], hiddenMethods: ['sv_wild'] });
    expect(tonightPlan(data, { ...base, prefs: hidden }).some(o => o.event)).toBe(false);
  });

  it('regroupe par session de jeu (un jeu, une méthode), la plus intéressante d\'abord', () => {
    const plan = tonightPlan(data, { shinies: {}, prefs: prefsFor([]), hours: 1, platforms: ['switch', '3ds'], now: NOW });
    const sessions = tonightSessions(plan);
    expect(sessions.length).toBeGreaterThan(3);
    expect(new Set(sessions.map(s => s.id)).size).toBe(sessions.length);
    expect(sessions[0].best).toBe(plan[0]);
    expect(sessions.map(s => s.best.score)).toEqual([...sessions.map(s => s.best.score)].sort((a, b) => b - a));
    for (const s of sessions.slice(0, 5)) {
      expect(s.items.every(o => o.option.game === s.best.option.game && o.option.cfg.method === s.best.option.cfg.method)).toBe(true);
    }
    expect(sessions.reduce((n, s) => n + s.items.length, 0)).toBe(plan.length);
  });
});
