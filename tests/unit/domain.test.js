import { describe, it, expect } from 'vitest';
import { filterPokedex, DEFAULT_FILTERS, countActive, singleGame, usableFilters } from '../../src/domain/dexFilter.js';
import { computeStats, monthlyCatches, totalEncounters } from '../../src/domain/stats.js';
import { journalCsv } from '../../src/domain/journal.js';
import { getLuckTier, catchRatio, LUCK_TIERS, NO_LUCK } from '../../src/domain/luck.js';
import { createCatch, latestByKey, groupByKey, normalizeCatch } from '../../src/domain/catch.js';
import { changesOdds, createHunt, huntTotal, huntElapsed, pauseHunt, defaultMethodFor } from '../../src/domain/hunt.js';
import { createList, normalizeLists, setKeys, withoutKey } from '../../src/domain/lists.js';
import { homeTransfer, BANK_DEADLINE } from '../../src/domain/bank.js';
import { isoFromTimestamp, timestampFromIso, fmtOdds, fmtPercent, formatDuration } from '../../src/lib/format.js';
import { normalize } from '../../src/lib/text.js';
import { getPokemon, MAIN_DEX } from '../../src/data/pokedex.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';

const ctx = (extra = {}) => ({
  filters: { ...DEFAULT_FILTERS, ...(extra.filters || {}) },
  query: extra.query || '',
  shinies: extra.shinies || {},
  catchesByKey: extra.catchesByKey || {},
  wishlist: extra.wishlist || {},
  lists: extra.lists || [],
  hideLocked: !!extra.hideLocked,
  showVariants: !!extra.showVariants,
  myGames: extra.myGames || []
});

describe('filtres du Pokédex', () => {
  it('recherche par nom (sans accents), nom anglais ou numéro', () => {
    expect(filterPokedex(ctx({ query: 'evoli' })).map(p => p.key)).toContain('133');
    expect(filterPokedex(ctx({ query: 'Eevee' })).map(p => p.key)).toContain('133');
    expect(filterPokedex(ctx({ query: '#0133' })).map(p => p.key)).toEqual(['133']);
  });

  it('statuts capturés, manquants et objectifs', () => {
    const shinies = { 25: { key: '25', timestamp: 1 } };
    expect(filterPokedex(ctx({ shinies, filters: { status: 'caught' } })).map(p => p.key)).toEqual(['25']);
    expect(filterPokedex(ctx({ shinies, filters: { status: 'missing' } })).some(p => p.key === '25')).toBe(false);
    expect(filterPokedex(ctx({ wishlist: { 4: true }, filters: { status: 'wish' } })).map(p => p.key)).toEqual(['4']);
  });

  it('région, double type et jeu', () => {
    const johto = filterPokedex(ctx({ filters: { regions: ['johto'] } }));
    expect(johto).toHaveLength(100);
    const fireFlying = filterPokedex(ctx({ filters: { types: ['fire', 'flying'] } }));
    expect(fireFlying.map(p => p.key)).toContain('6');
    expect(fireFlying.every(p => p.types.includes('fire') && p.types.includes('flying'))).toBe(true);
    const pla = filterPokedex(ctx({ filters: { game: 'pla' } }));
    expect(pla.map(p => p.key)).toContain('570-hisui');
    expect(pla.some(p => p.key === '1')).toBe(false); // Bulbizarre absent de Hisui
  });

  it('« Dans mes jeux » et Shiny Lock masqués', () => {
    const mine = filterPokedex(ctx({ filters: { game: 'mine' }, myGames: ['pla'] }));
    expect(mine.length).toBeLessThan(MAIN_DEX.length);
    expect(mine.map(p => p.key)).toContain('570-hisui');
    const hidden = filterPokedex(ctx({ hideLocked: true }));
    expect(hidden.some(p => p.isShinyLocked)).toBe(false);
  });

  it('tri par nom et compteur de filtres actifs', () => {
    const byName = filterPokedex(ctx({ filters: { sort: 'name', regions: ['kanto'] } }));
    expect(byName[0].name.localeCompare(byName[1].name, 'fr')).toBeLessThanOrEqual(0);
    expect(countActive({ ...DEFAULT_FILTERS, regions: ['kanto'], game: 'sv' })).toBe(2);
    expect(singleGame('sv')).toBe('sv');
    expect(singleGame('mine')).toBe(null);
    expect(singleGame('platform:3ds')).toBe(null);
  });
});

describe('statistiques', () => {
  const catches = [
    createCatch('25', { count: 100, odds: 512, ball: 'loveball', date: '2026-09-10', timestamp: Date.parse('2026-09-10T12:00:00') }, DEFAULT_SETTINGS),
    createCatch('133', { count: 2000, odds: 512, date: '2026-10-01', timestamp: Date.parse('2026-10-01T12:00:00') }, DEFAULT_SETTINGS)
  ];
  const stats = computeStats({ shinies: latestByKey(catches), catches, hunts: [], now: new Date('2026-10-08T12:00:00') });

  it('progression, rencontres et moyenne', () => {
    expect(stats.caught).toBe(2);
    expect(stats.total).toBe(MAIN_DEX.length);
    expect(stats.encounters).toBe(2100);
    expect(stats.avg).toBe(1050);
    expect(stats.byRegion.find(r => r.id === 'kanto')).toMatchObject({ value: 2, total: 151 });
  });

  it('un shiny apparu pendant une autre chasse n\'est pas compté deux fois', () => {
    // Chasse d'Évoli : un Pikachu shiny à 300 (phase), puis Évoli 200 plus tard. 500 rencontres en tout.
    const phase = createCatch('25', { count: 300, phaseOf: 'h1' });
    const final = createCatch('133', { count: 500, huntId: 'h1' });
    expect(totalEncounters([phase, final])).toBe(500);
    // Chasse pas encore finie (ou filtrée) : seule la phase est connue.
    expect(totalEncounters([phase])).toBe(300);
    // Phase enregistrée par une ancienne version, sans lien : reconnue par la chasse.
    const old = createCatch('25', { count: 300 });
    const hunts = [{ id: 'h1', phases: [{ key: '25', count: 300, at: 1, note: '' }] }];
    expect(totalEncounters([old, final], hunts)).toBe(500);
    expect(totalEncounters([old, createCatch('25', { count: 40 }), final], hunts)).toBe(540);
  });

  it('chance : le plus chanceux d\'abord, répartition par palier', () => {
    expect(stats.luckiest[0].p.key).toBe('25');
    expect(stats.luck.reduce((n, l) => n + l.value, 0)).toBe(2);
    expect(stats.byBall.map(b => b.id).sort()).toEqual(['loveball', 'pokeball']);
  });

  it('par jeu : les shiny sans jeu noté sont comptés à part, aucun ne disparaît', () => {
    const list = [...catches, createCatch('7', { game: '' }), createCatch('4', { game: '' })];
    const { byGame, noGame, copies } = computeStats({ shinies: latestByKey(list), catches: list, hunts: [] });
    expect(byGame.map(g => [g.id, g.value])).toEqual([[DEFAULT_SETTINGS.defaultGame, 2]]);
    expect(noGame).toBe(2);
    expect(copies).toBe(4);
    expect(stats.noGame).toBe(0);
  });

  it('les plus chanceux, les plus douloureux : jamais le même shiny des deux côtés', () => {
    const sides = n => {
      const list = Array.from({ length: n }, (_, i) => createCatch(String(i + 1), { count: 100 * (i + 1), odds: 512 }));
      const { luckiest, unluckiest } = computeStats({ shinies: latestByKey(list), catches: list, hunts: [] });
      return [luckiest, unluckiest].map(side => side.map(r => r.p.key).join(' '));
    };
    expect(sides(3)).toEqual(['1 2 3', '']);
    expect(sides(4)).toEqual(['1 2 3', '4']);
    expect(sides(7)).toEqual(['1 2 3', '7 6 5']);
  });

  it('12 mois, le mois en cours en dernier', () => {
    const months = monthlyCatches(catches, new Date('2026-10-08T12:00:00'));
    expect(months).toHaveLength(12);
    expect(months.at(-1)).toMatchObject({ key: '2026-10', value: 1 });
    expect(months.at(-2)).toMatchObject({ key: '2026-09', value: 1 });
  });
});

describe('journal CSV', () => {
  it('en-tête, séparateur « ; », guillemets échappés et BOM UTF-8', () => {
    const rec = createCatch('25', { nickname: 'Pika "Pikachu"', game: 'sv', method: 'masuda', count: 300, odds: 512, gender: 'f' }, DEFAULT_SETTINGS);
    const csv = journalCsv([{ p: getPokemon('25'), rec }]);
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    const [head, row] = csv.slice(1).split('\n');
    expect(head.split(';')[1]).toBe('"Pokémon"');
    expect(row).toContain('"Pika ""Pikachu"""');
    expect(row).toContain('"Écarlate / Violet"');
    // Taux en nombre : « 1/4096 » deviendrait une date (janvier 4096) dans un tableur.
    expect(head).toContain('"Taux (1/x)"');
    expect(row).toContain('"300";"512"');
    expect(row).toContain('"♀"');
  });
});

describe('journal CSV dans un tableur', () => {
  it('un surnom ou une note qui ressemble à une formule reste du texte', () => {
    const rec = createCatch('25', { nickname: '=)', notes: '- capturé en Luxe Ball' });
    const row = journalCsv([{ p: getPokemon('25'), rec }]).split('\n')[1];
    expect(row).toContain('"\'=)"');
    expect(row).toContain('"\'- capturé en Luxe Ball"');
  });
});

describe('recherche sans ponctuation', () => {
  const find = query => filterPokedex(ctx({ query })).map(p => p.name);
  it.each([
    ['type 0', 'Type:0'], ['ho oh', 'Ho-Oh'], ['hooh', 'Ho-Oh'], ['porygon z', 'Porygon-Z'], ['porygonz', 'Porygon-Z'],
    ['mr mime', 'M. Mime'], ['m mime', 'M. Mime'], ['farfetchd', 'Canarticho'], ['jangmo o', 'Bébécaille'], ['#25', 'Pikachu'], ['0025', 'Pikachu']
  ])('« %s » trouve %s', (query, name) => {
    expect(find(query)).toContain(name);
  });
});

describe('filtres du Pokédex devenus sans objet', () => {
  it('liste supprimée et « mes jeux » vidé : le filtre disparaît au lieu de vider le Pokédex', () => {
    const filters = { ...DEFAULT_FILTERS, lists: ['supprimee', 'l1'], game: 'mine', regions: ['kanto'] };
    const lists = [createList({ name: 'Une liste' })];
    lists[0].id = 'l1';
    expect(usableFilters(filters, { lists, myGames: [] })).toEqual({ ...filters, lists: ['l1'], game: 'all' });
    const ok = { ...filters, lists: ['l1'] };
    expect(usableFilters(ok, { lists, myGames: ['sv'] })).toBe(ok); // rien à changer : même objet (pas de nouveau rendu)
  });
});

describe('chance, captures, chasses et listes', () => {
  it('paliers de chance', () => {
    expect(getLuckTier(null)).toBe(NO_LUCK);
    expect(getLuckTier(0.2).id).toBe('king');
    expect(getLuckTier(1).id).toBe('fair');
    expect(getLuckTier(10).id).toBe('forgotten');
    expect(LUCK_TIERS.at(-1).max).toBe(Infinity);
    expect(catchRatio({ count: 1024, odds: 512 })).toBe(2);
    expect(catchRatio({ luck: 0.5, count: 1, odds: 1 })).toBe(0.5);
    expect(catchRatio({ count: 0, odds: 512 })).toBe(null);
  });

  it('nouvelle capture : jeu par défaut, méthode du jeu, Charme selon Mes jeux', () => {
    const c = createCatch('25', {}, { ...DEFAULT_SETTINGS, defaultGame: 'xy', charmGames: { xy: true } });
    expect(c).toMatchObject({ key: '25', game: 'xy', method: defaultMethodFor('xy'), ball: 'pokeball' });
    expect(c.odds).toBeLessThan(4096); // Charme compté
    const grouped = groupByKey([c, { ...c, id: 'b', timestamp: c.timestamp + 1 }]);
    expect(grouped['25'][0].id).toBe('b');
  });

  it('chasse : total, chrono et pause', () => {
    const h = { ...createHunt({ targetId: '133', count: 5 }, { now: 1000 }), phases: [{ count: 10 }], startedAt: 1000, elapsedMs: 500 };
    expect(huntTotal(h)).toBe(15);
    expect(huntElapsed(h, 3000)).toBe(2500);
    expect(pauseHunt(h, 3000)).toMatchObject({ startedAt: null, elapsedMs: 2500 });
  });

  it('réglages d\'une chasse commencée : le taux de ce qui est déjà compté change-t-il ?', () => {
    const h = createHunt({ targetId: '133', game: 'sv', method: 'sv_wild', charm: false, count: 5 });
    expect(changesOdds(h, { ...h, count: 40 })).toBe(false);
    expect(changesOdds(h, { ...h, charm: true })).toBe(true);
    expect(changesOdds(h, { ...h, customOdds: 99 })).toBe(true);
    expect(changesOdds(h, { ...h, opts: { outbreak: true } })).toBe(true); // même taux au départ, meilleur ensuite
    expect(changesOdds({ ...h, count: 0 }, { ...h, charm: true })).toBe(false);
    expect(changesOdds({ ...h, count: 0, phases: [{ count: 12, at: 1, key: '', note: '' }] }, { ...h, charm: true })).toBe(true);
  });

  it('listes : nom nettoyé, clés ajoutées et retirées', () => {
    expect(createList({ name: '   ' }).name).toBe('Nouvelle liste');
    expect(createList({ name: 'x'.repeat(60) }).name).toHaveLength(40);
    expect(setKeys({ a: true }, ['b'], true)).toEqual({ a: true, b: true });
    expect(setKeys({ a: true, b: true }, ['a'], false)).toEqual({ b: true });
    // Rien à retirer : le même objet, pour que l'annulation et la synchro ne voient pas de changement.
    const keys = { a: true };
    expect(withoutKey(keys, 'b')).toBe(keys);
    expect(withoutKey(keys, 'a')).toEqual({});
  });
});

describe('textes que la base du cloud accepte', () => {
  // Un seul demi-emoji ou caractère nul, et elle refuserait toute la sauvegarde.
  const isSound = text => !/\p{Cs}|\0/u.test(text);

  it('nom de liste trop long : coupé, jamais au milieu d\'un emoji', () => {
    const name = `${'a'.repeat(39)}🔥`; // l'emoji tient sur les caractères 40 et 41
    const typed = createList({ name });
    const [read] = normalizeLists([{ id: 'l1', name, keys: {} }]);
    for (const list of [typed, read]) expect(list.name).toBe('a'.repeat(39));
    expect(createList({ name: '🔥'.repeat(20) }).name).toBe('🔥'.repeat(20)); // 40 caractères tout juste
  });

  it('sauvegarde lue avec des textes abîmés : ils sont réparés, les emojis entiers restent', () => {
    const c = normalizeCatch({ id: 'c1', key: '25', nickname: 'Pika \ud83d', notes: 'Vu \0avec 🔥 et \udd25 !' });
    expect(c).toMatchObject({ nickname: 'Pika ', notes: 'Vu avec 🔥 et  !' });
    for (const text of [c.nickname, c.notes]) expect(isSound(text)).toBe(true);
  });
});

describe('transfert vers Pokémon HOME', () => {
  const before = BANK_DEADLINE - 86400000;
  const after = BANK_DEADLINE + 86400000;
  it('Switch : oui ; 3DS/DS : via la Banque jusqu\'à la fermeture', () => {
    expect(homeTransfer('sv', before)).toBe('oui');
    expect(homeTransfer('xy', before)).toMatch(/^oui, via la Banque Pokémon jusqu'au 25 février 2027/);
    expect(homeTransfer('xy', after)).toMatch(/^non/);
    expect(homeTransfer('gsc', before)).toMatch(/Banque/);
    expect(homeTransfer('frlg', after)).toMatch(/version Switch.*plus possible/);
    expect(homeTransfer('inconnu')).toBe('inconnu');
  });
});

describe('mise en forme', () => {
  it('dates locales (et non UTC) aller-retour', () => {
    const ts = timestampFromIso('2026-10-08');
    expect(isoFromTimestamp(ts)).toBe('2026-10-08');
    // Juste après minuit (heure locale) : toujours le bon jour.
    expect(isoFromTimestamp(new Date(2026, 9, 9, 0, 30).getTime())).toBe('2026-10-09');
  });

  it('taux, pourcentages, durées et recherche', () => {
    expect(fmtOdds(511.6)).toBe('1/512');
    // Taux très élevés (Ultra-Brèches) : une décimale, sinon 1/2,8 et 1/3,4 seraient tous deux « 1/3 ».
    expect(fmtOdds(2.78)).toBe('1/2,8');
    expect(fmtOdds(1)).toBe('1/1');
    expect(fmtOdds(12.4)).toBe('1/12');
    expect(fmtPercent(0.0004)).toBe('<\u00a00,1\u00a0%');
    expect(formatDuration(3_725_000)).toBe('1:02:05');
    expect(formatDuration(3_725_000, { short: true })).toBe('1 h 02');
    expect(normalize('  Électhor’s ')).toBe('electhor s');
  });
});
