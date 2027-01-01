import { describe, it, expect } from 'vitest';
import data from '../../src/data/encounters.json';
import { GAMES, GAME_BY_ID, isLockedIn } from '../../src/data/games.js';
import { METHOD_BY_ID } from '../../src/data/methods.js';
import { MAIN_DEX, getPokemon, isAvailableIn } from '../../src/data/pokedex.js';
import { bestOptions } from '../../src/domain/bestOptions.js';
import { huntMethodId, huntMethodIndex } from '../../src/domain/huntIndex.js';
import { placesOf } from '../../src/domain/places.js';
import { bestOptionsPrefs, DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { canHuntWith, huntMethodIn, huntWarning, newHuntConfig, quickOptions, sameHuntConfig } from '../../src/domain/newHunt.js';

const p = getPokemon;
const settings = extra => ({ ...DEFAULT_SETTINGS, ...extra });
const context = (extra, more) => ({ data, settings: settings(extra), ...more });

describe('nouvelle chasse : méthode proposée', () => {
  it('Évoli en X / Y : Poké Radar, pas la pêche à la chaîne', () => {
    expect(GAME_BY_ID.xy.methods[0]).toBe('chain_fishing');
    expect(newHuntConfig(p('133'), context({ defaultGame: 'xy' }))).toMatchObject({ game: 'xy', method: 'radar', opts: {} });
    // Kangourex, dans une grotte : pas de Poké Radar.
    expect(newHuntConfig(p('115'), context({ defaultGame: 'xy' })).method).toBe('masuda');
    // Magicarpe, lui, se pêche.
    expect(newHuntConfig(p('129'), context({ defaultGame: 'xy' })).method).toBe('chain_fishing');
  });

  it.each(GAMES.map(g => g.id))('jamais une méthode dont on sait qu\'elle est impossible, pour tous les Pokémon (jeu principal : %s)', id => {
    const ctx = context({ defaultGame: id });
    const wrong = MAIN_DEX.map(mon => ({ mon, cfg: newHuntConfig(mon, ctx) }))
      .filter(({ mon, cfg }) => cfg.method !== 'other' && canHuntWith(mon, cfg, data) === false)
      .map(({ mon, cfg }) => `${mon.name} ${cfg.game}/${cfg.method}`);
    expect(wrong).toEqual([]);
  });

  it('lieux pas encore chargés (ou hors ligne) : jamais une méthode à chaîne prise au hasard', () => {
    const offline = { data: null, settings: settings({ defaultGame: 'xy' }) };
    expect(newHuntConfig(p('115'), offline).method).toBe('masuda');
    expect(newHuntConfig(p('243'), { data: null, settings: settings({ defaultGame: 'oras' }) }).method).toBe('reset');
    expect(newHuntConfig(p('150'), offline).method).toBe('other'); // Mewtwo : Shiny Lock en X / Y
    expect(newHuntConfig(p('1007'), { data: null, settings: settings({ defaultGame: 'sv' }) }).method).toBe('other'); // Koraidon : Shiny Lock
    // Dans Écarlate / Violet, la rencontre sauvage reste proposée.
    expect(newHuntConfig(p('984'), { data: null, settings: settings() }).method).toBe('sv_wild');
  });

  it('absent du jeu principal : la meilleure option, d\'abord dans ses jeux', () => {
    const ponchiot = p('506');
    const best = bestOptions(ponchiot, data, {}).main[0];
    expect(newHuntConfig(ponchiot, context({}))).toMatchObject({ game: best.game, method: best.cfg.method });
    const cfg = newHuntConfig(ponchiot, context({ myGames: ['sv', 'bw'] }));
    expect(cfg.game).toBe('bw');
    expect(canHuntWith(ponchiot, cfg, data)).toBe(true);
    // Dans aucun de ses jeux : ailleurs, plutôt qu'une chasse impossible.
    expect(newHuntConfig(ponchiot, context({ myGames: ['sv'] })).game).toBe(best.game);
  });

  it('Pokémon GO n\'est préréglé qu\'à défaut d\'un autre de ses jeux, comme sur la fiche', () => {
    expect(newHuntConfig(p('138'), context({}))).toMatchObject({ game: 'bdsp', method: 'masuda' }); // Amonita, absent d'ÉV
    const elsewhere = mon => bestOptions(mon, data, {}).main.some(o => [o, ...o.more].some(x => !x.via));
    expect(MAIN_DEX.filter(mon => newHuntConfig(mon, context({})).game === 'pogo' && elsewhere(mon)).map(mon => mon.name)).toEqual([]);
    expect(newHuntConfig(p('138'), context({ myGames: ['sv', 'pogo'] })).game).toBe('pogo');
  });

  it('laisse de côté les méthodes masquées dans les Réglages', () => {
    expect(newHuntConfig(p('133'), context({ defaultGame: 'xy', hiddenMethods: ['radar'] })).method).toBe('friend_safari');
    expect(quickOptions(p('133'), data, settings({ hiddenMethods: ['radar'] })).options.some(o => o.cfg.method === 'radar')).toBe(false);
  });

  it('changer de jeu garde la méthode quand elle y convient, sinon en propose une possible', () => {
    const at = (key, game, current) => huntMethodIn(p(key), game, context({}, { current }));
    expect(at('115', 'bdsp', 'masuda')).toBe('masuda');
    expect(at('133', 'xy', 'sv_wild')).toBe('radar');
    expect(at('133', 'xy', 'chain_fishing')).toBe('radar');
    // Dialga : reçu ou rencontré une fois, le Soft Reset reste possible même sans lieu connu.
    expect(at('483', 'bdsp', undefined)).toBe('reset');
  });
});

describe('nouvelle chasse : règles vérifiées sur toutes les données', () => {
  it('une méthode sans lieu connu est « inconnue », jamais « impossible » (et l\'inverse)', () => {
    const index = huntMethodIndex(data);
    for (const g of GAMES) for (const method of g.methods) {
      if (METHOD_BY_ID[method].eggs || g.id === 'rbj') continue;
      const known = index.byId.has(huntMethodId(g.id, method));
      // Un Pokémon de ce jeu, sans Shiny Lock ni cadeau jamais shiny, qui n'est pas dans la liste de cette méthode.
      const isOffered = x => (placesOf(data, x)[g.id] || []).some(r => r.mode === 'static' || r.mode.startsWith('gift'));
      const absent = MAIN_DEX.find(x => isAvailableIn(x, g.id) && !isLockedIn(x, g.id) && !isOffered(x) && !index.byId.get(huntMethodId(g.id, method))?.keys.has(x.key));
      if (absent) expect(canHuntWith(absent, { game: g.id, method }, data), `${g.id} ${method} ${absent.name}`).toBe(known && method !== 'reset' ? false : null);
    }
  });

  it('Soft Reset : impossible, et dit, quand l\'app sait que tous les cadeaux et rencontres fixes du jeu ne seront jamais shiny', () => {
    const reset = (key, game) => [canHuntWith(p(key), { game, method: 'reset' }, data), huntWarning(p(key), { game, method: 'reset' }, data)];
    const why = text => [false, `«\u00a0Soft Reset\u00a0»\u00a0: ${text}`];
    for (const key of ['151', '249', '250', '386', 'v-deoxys-speed']) expect(reset(key, 'rse'), key).toEqual(why(`dans RSE, ${p(key).name} demande un ticket qui n'est plus distribué.`));
    for (const key of ['483', '484', '487']) expect(reset(key, 'hgss'), key).toEqual(why(`dans HGSS, ${p(key).name} demande un Arceus d'évènement qui n'est plus distribué.`));
    for (const key of ['491', '492']) expect(reset(key, 'dpp'), key).toEqual(why(`dans DPPt, ${p(key).name} demande un objet qui n'est plus distribué.`));
    expect(reset('143', 'xy')).toEqual(why('dans XY, Ronflex n\'est jamais shiny en cadeau ou en rencontre unique.'));
    expect(reset('1', 'swsh')).toEqual(why('dans EB, Bulbizarre n\'est jamais shiny en cadeau ou en rencontre unique.'));
    // Piafabec et Caratroc offerts : au hasard en 2G, mais à un autre Dresseur ; déterminés d'avance dans HeartGold / SoulSilver.
    for (const key of ['21', '213']) {
      expect(reset(key, 'gsc'), key).toEqual(why(`dans OAC, ${p(key).name} est offert par un autre Dresseur\u00a0: même shiny, il porterait son ID, pas le tien.`));
      expect(reset(key, 'hgss'), key).toEqual(why(`dans HGSS, ${p(key).name} n'est jamais shiny en cadeau ou en rencontre unique.`));
    }
    // Un autre lieu convient (Latias errante), le ticket est donné (RFVF), ou l'app ne connaît aucun cadeau : rien à redire.
    expect([reset('380', 'rse'), reset('386', 'frlg'), reset('491', 'bdsp'), reset('147', 'sv')]).toEqual([[true, ''], [true, ''], [true, ''], [null, '']]);
    // La chasse préparée repart sur la vraie : Deoxys dans Rouge Feu / Vert Feuille.
    expect(newHuntConfig(p('386'), context({ defaultGame: 'rse' }))).toMatchObject({ game: 'frlg', method: 'reset' });
    for (const [key, game] of [['249', 'rse'], ['250', 'rse'], ['483', 'hgss'], ['487', 'hgss'], ['491', 'dpp']]) {
      const cfg = newHuntConfig(p(key), context({ defaultGame: game }));
      expect([cfg.game, canHuntWith(p(key), cfg, data)], `${key} ${game}`).toEqual([expect.not.stringMatching(new RegExp(`^${game}$`)), true]);
    }
    expect(newHuntConfig(p('151'), context({ defaultGame: 'rse' })).method).toBe('other'); // Mew : aucune chasse
  });

  it('Phione : son œuf vient de Manaphy', () => {
    expect(canHuntWith(p('489'), { game: 'bdsp', method: 'masuda' }, data)).toBe(true);
    expect(canHuntWith(p('490'), { game: 'bdsp', method: 'masuda' }, data)).toBe(false);
  });

  it('Métamorph ne naît d\'aucun œuf : ni œufs ni Masuda, dans aucun jeu', () => {
    const possible = GAMES.flatMap(g => g.methods.filter(m => METHOD_BY_ID[m].eggs).map(method => ({ game: g.id, method })))
      .filter(cfg => canHuntWith(p('132'), cfg, data) !== false);
    expect(possible).toEqual([]);
    expect(huntWarning(p('132'), { game: 'sv', method: 'masuda' }, data)).toBe('Métamorph ne se reproduit pas\u00a0: pas d\'œufs possibles.');
  });

  it('jeu qui n\'a pas cette forme : l\'avertissement dit laquelle on y rencontre', () => {
    const wild = (key, game, method) => huntWarning(p(key), { game, method }, data);
    expect(wild('550', 'pla', 'pla_wild')).toBe('Dans LPA, on rencontre Bargantua Blanc, pas cette forme.');
    expect(wild('550', 'pla', 'other')).toBe('Dans LPA, on rencontre Bargantua Blanc, pas cette forme.');
    expect(wild('58', 'pla', 'pla_wild')).toBe('Dans LPA, on rencontre Caninos de Hisui, pas cette forme.');
    expect(wild('669', 'usum', 'sos')).toBe('Dans USUL, on rencontre Flabébé Jaune, pas cette forme.');
    expect(wild('423', 'sm', 'masuda')).toBe(''); // l'œuf, lui, donne la forme de sa mère
    // Absent du jeu, sans autre forme : le nom du jeu s'accorde, et la phrase finit par un seul point.
    expect(wild('10', 'sv', 'sv_wild')).toBe('Chenipan n\'apparaît pas dans le Pokédex d\'ÉV.');
    const all = MAIN_DEX.flatMap(mon => GAMES.map(g => huntWarning(mon, { game: g.id, method: g.methods[0] }, data))).filter(Boolean);
    expect([...new Set(all.filter(text => !/[^.]\.$/.test(text)))]).toEqual([]);
    // La chasse préparée part dans un jeu où cette forme existe.
    expect(newHuntConfig(p('550'), context({ defaultGame: 'pla' })).game).not.toBe('pla');
  });

  it('œufs : possibles pour un bébé ou pour Nidorina, impossibles quand aucun œuf ne donne ce Pokémon', () => {
    const eggs = (key, game, method = 'egg') => huntWarning(p(key), { game, method }, data);
    expect(eggs('447', 'swsh')).toBe(''); // Riolu
    expect(eggs('30', 'bdsp')).toBe('');
    expect(eggs('26-alola', 'swsh', 'masuda')).toBe('Aucun œuf ne donne Raichu d\'Alola dans EB.');
    // Lieux pas chargés : les œufs restent sûrs.
    expect(huntWarning(p('447'), { game: 'swsh', method: 'masuda' }, null)).toBe('');
    expect(huntMethodIn(p('447'), 'bw', context({ hiddenMethods: ['masuda', 'wild'] }))).toBe('egg');
    // Masuda masquée : les œufs ordinaires que la fiche propose sont acceptés ici aussi.
    const refused = MAIN_DEX.flatMap(mon => bestOptions(mon, data, { hidden: new Set(['masuda']) }).main.flatMap(o => [o, ...o.more])
      .filter(o => !o.via && canHuntWith(mon, o.cfg, data) !== true).map(o => `${mon.name} ${o.game}/${o.cfg.method}`));
    expect(refused).toEqual([]);
  });

  it('une évolution n\'est jamais proposée avec les réglages de sa pré-évolution', () => {
    // Dracolosse : la meilleure option passe par Minidraco ou Draco, la chasse proposée est la sienne.
    const { options } = quickOptions(p('149'), data, settings({ defaultGame: 'gsc' }));
    expect(options.some(o => o.via)).toBe(true);
    for (const game of GAMES) {
      const cfg = newHuntConfig(p('149'), context({ defaultGame: game.id }));
      if (cfg.method !== 'other') expect(canHuntWith(p('149'), cfg, data), `${game.id} → ${cfg.game} ${cfg.method}`).not.toBe(false);
    }
  });
});

describe('nouvelle chasse : préréglages', () => {
  it('sans information de Charme, prend celui du jeu', () => {
    const preset = { game: 'xy', method: 'masuda' };
    expect(newHuntConfig(p('115'), context({ charmGames: { xy: true } }, { preset, exact: true })).charm).toBe(true);
    expect(newHuntConfig(p('115'), context({ charm: true, charmGames: { xy: false } }, { preset, exact: true })).charm).toBe(false);
    expect(newHuntConfig(p('115'), context({ charm: true }, { preset: { ...preset, charm: false }, exact: true })).charm).toBe(false);
  });

  it('fait pour ce Pokémon : suivi tel quel ; choisi dans un tuto : seulement s\'il convient', () => {
    const preset = { game: 'xy', method: 'chain_fishing', opts: {}, charm: true };
    expect(newHuntConfig(p('115'), context({}, { preset, exact: true })).method).toBe('chain_fishing');
    expect(newHuntConfig(p('129'), context({}, { preset }))).toMatchObject(preset);
    expect(newHuntConfig(p('133'), context({}, { preset }))).toMatchObject({ game: 'xy', method: 'radar' });
    expect(newHuntConfig(null, context({}, { preset }))).toMatchObject(preset);
  });

  it('ne partage pas les réglages du préréglage (une option cochée ne le modifie pas)', () => {
    const preset = { game: 'sv', method: 'sv_wild', opts: { sparkling: 3 }, charm: true };
    const cfg = newHuntConfig(p('133'), context({}, { preset, exact: true }));
    cfg.opts.sparkling = 0;
    expect(preset.opts.sparkling).toBe(3);
  });
});

describe('nouvelle chasse : meilleures options d\'un appui', () => {
  it('trois au plus, les mêmes que la fiche', () => {
    const s = settings({ myGames: ['bdsp', 'xy', 'pla', 'swsh'], charmGames: { bdsp: true, xy: true, pla: true, swsh: true } });
    const { options, mine } = quickOptions(p('133'), data, s);
    expect(mine).toBe(true);
    expect(options).toEqual(bestOptions(p('133'), data, bestOptionsPrefs(s)).main.slice(0, 3));
  });

  it('celle du jeu principal est toujours là', () => {
    const { options } = quickOptions(p('133'), data, settings({ defaultGame: 'sv' }));
    expect(options).toHaveLength(3);
    expect(options[2].game).toBe('sv');
    expect(options[0].odds).toBeLessThanOrEqual(options[1].odds);
  });

  it('au taux de l\'utilisateur : le Charme ne compte que s\'il l\'a', () => {
    const masuda = s => quickOptions(p('115'), data, settings({ myGames: ['swsh'], ...s })).options[0];
    expect(masuda({}).cfg.charm).toBe(false);
    expect(masuda({ charmGames: { swsh: true } }).cfg.charm).toBe(true);
    expect(masuda({ charmGames: { swsh: true } }).odds).toBeLessThan(masuda({}).odds);
  });

  it('dans aucun de ses jeux : celles des autres jeux, signalées', () => {
    const { options, mine } = quickOptions(p('506'), data, settings({ myGames: ['sv'] }));
    expect(mine).toBe(false);
    expect(options.length).toBeGreaterThan(0);
    // Aucune option nulle part : rien à signaler.
    expect(quickOptions(p('151'), data, settings())).toEqual({ options: [], mine: true });
  });

  it('Méga et Gigamax : celles de l\'espèce de base, dans les jeux où la transformation existe', () => {
    const mega = quickOptions(p('v-charizard-mega-x'), data, settings()).options;
    expect(mega[0]).toMatchObject({ game: 'letsgo', cfg: { method: 'catch_combo' } });
    expect(mega.some(o => o.game === 'sv')).toBe(false);
  });

  it('une option est « choisie » tant que ses réglages sont ceux de la chasse', () => {
    const [option] = quickOptions(p('133'), data, settings({ myGames: ['sv'], charmGames: { sv: true } })).options;
    const cfg = { ...option.cfg, customOdds: null, count: 0, step: 1 };
    expect(sameHuntConfig(cfg, option.cfg)).toBe(true);
    expect(sameHuntConfig({ ...cfg, opts: { ...cfg.opts, eventBoost: false } }, option.cfg)).toBe(true);
    expect(sameHuntConfig({ ...cfg, opts: { ...cfg.opts, sparkling: 1 } }, option.cfg)).toBe(false);
    expect(sameHuntConfig({ ...cfg, charm: false }, option.cfg)).toBe(false);
    expect(sameHuntConfig({ ...cfg, customOdds: 100 }, option.cfg)).toBe(false);
    // L'Œuf Bizarre a son propre taux.
    const oddEgg = quickOptions(p('172'), data, settings({ myGames: ['gsc'] })).options[0].cfg;
    expect(oddEgg.customOdds).toBe(100);
    expect(sameHuntConfig({ ...oddEgg, count: 0, step: 1 }, oddEgg)).toBe(true);
    expect(sameHuntConfig({ ...oddEgg, customOdds: 50 }, oddEgg)).toBe(false);
    // Le Charme ne change rien aux raids.
    expect(sameHuntConfig({ game: 'sv', method: 'raid', charm: true }, { game: 'sv', method: 'raid', charm: false })).toBe(true);
  });
});
