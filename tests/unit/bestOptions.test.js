import { describe, it, expect, beforeAll } from 'vitest';
import { actionOdds, bestOptions, huntOptions, optionRank } from '../../src/domain/bestOptions.js';
import { loadEncounters } from '../../src/services/encounters.js';
import { getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../src/data/games.js';
import { isAvailableIn, MAIN_DEX } from '../../src/data/pokedex.js';
import { bestOptionsPrefs } from '../../src/domain/settings.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const games = (key, prefs) => bestOptions(getPokemon(key), data, prefs).main.map(o => o.game);
const option = (key, game, prefs) => bestOptions(getPokemon(key), data, prefs).main.find(o => o.game === game);
/** Méthodes proposées dans un jeu, la meilleure d'abord. */
const methods = (key, game, prefs) => { const o = option(key, game, prefs); return o ? [o, ...o.more].map(x => x.cfg.method) : []; };

describe('meilleures options shiny', () => {
  it('sont triées du meilleur taux au moins bon', () => {
    for (const key of ['25', '133', '448', '570', '147']) {
      const { main } = bestOptions(getPokemon(key), data);
      expect(main.length).toBeGreaterThan(0);
      for (let i = 1; i < main.length; i++) expect(optionRank(main[i])).toBeGreaterThanOrEqual(optionRank(main[i - 1]));
      for (const o of main) for (const other of o.more) expect(optionRank(other), `${key} ${o.game}`).toBeGreaterThanOrEqual(optionRank(o));
      expect(new Set(main.map(o => o.game)).size).toBe(main.length); // une option par jeu
    }
  });

  it('à taux égal, mettent la méthode la plus rapide en premier', () => {
    expect(option('27', 'rse')).toMatchObject({ cfg: { method: 'wild' } }); // Sabelette : à l'état sauvage plutôt qu'en œufs
    expect(option('6', 'sv')).toMatchObject({ via: '4', cfg: { method: 'sv_wild' } }); // Dracaufeu : Salamèche en apparition massive plutôt qu'une Masuda
    expect(option('880', 'swsh')).toMatchObject({ cfg: { method: 'reset' } }); // Galvagon : le fossile plutôt que les raids
    // « Égal » veut dire à 1 % près, pas plus : jamais une option nettement moins bonne devant une autre.
    for (const p of MAIN_DEX) {
      const { main } = bestOptions(p, data);
      for (const list of [main, ...main.map(o => [o, ...o.more])]) {
        const ranks = list.map(optionRank);
        ranks.forEach((r, i) => expect(r, `${p.name} ${list[i].game} ${list[i].cfg.method}`).toBeLessThanOrEqual(Math.min(...ranks.slice(i)) * 1.01));
      }
    }
  });

  it('proposent les grandes méthodes attendues', () => {
    expect(option('399', 'bdsp')?.cfg.method).toBe('radar'); // Keunotor au Poké Radar
    expect(option('570-hisui', 'pla')?.cfg.method).toBe('pla_mo'); // Zorua de Hisui en apparition massive
    expect(option('16', 'xy')?.cfg.method).toBe('radar'); // Roucool au Poké Radar
    // Ponchiot n'est qu'au Safari des Amis : le Poké Radar n'y fonctionne pas.
    expect(methods('506', 'xy')).toContain('friend_safari');
    expect(methods('506', 'xy')).not.toContain('radar');
    expect(option('150', 'swsh')?.cfg.method).toBe('dynamax'); // Mewtwo en Expédition Dynamax
    expect(option('906', 'sv')?.cfg.method).toBe('masuda'); // Poussacha : Masuda
  });

  it('Écarlate / Violet : pas d\'apparition massive pour les trois espèces sauvages qui n\'en ont jamais', () => {
    const own = key => huntOptions(getPokemon(key), data, {}, { all: true }).filter(o => o.game === 'sv' && !o.via).map(o => [o.cfg.method, !!o.cfg.opts.outbreak]);
    for (const key of ['191', '823', '934']) { // Tournegrin, Corvaillus, Gigansel
      expect(own(key), key).toContainEqual(['sv_wild', false]); // le sandwich, lui, sert toujours
      expect(own(key), key).not.toContainEqual(['sv_wild', true]);
    }
    for (const key of ['192', '821', '822', '932', '933']) expect(own(key), key).toContainEqual(['sv_wild', true]);
    expect(option('823', 'sv')).toMatchObject({ cfg: { method: 'masuda' }, more: [{ cfg: { method: 'sv_wild', opts: { sparkling: 3 } } }] });
  });

  it('Pokémon GO : aucun shiny annoncé comme sûr, les légendaires non plus', () => {
    for (const [key, method] of [['25', 'go_standard'], ['144', 'go_raid']]) {
      const { extra } = bestOptions(getPokemon(key), data);
      expect(extra, key).toMatchObject([{ game: 'pogo', cfg: { method }, label: expect.stringContaining('si son shiny est sorti') }]);
    }
  });

  it('Poké Radar : partout où il y a de hautes herbes (la Forge Fuego en a), jamais dans une grotte', () => {
    const radar = (key, game) => huntOptions(getPokemon(key), data, {}, { all: true }).find(o => o.game === game && o.cfg.method === 'radar' && !o.via);
    expect(radar('304', 'dpp')).toMatchObject({ versions: ['Diamant', 'Platine'], locations: ['Forge Fuego'] }); // Galekid
    expect(radar('304', 'bdsp')).toMatchObject({ versions: ['Diamant Étincelant'], locations: ['Forge Fuego'] });
    for (const game of ['dpp', 'bdsp']) {
      expect(radar('81', game).versions, game).toBeUndefined(); // Magnéti : dans toutes les versions, grâce à elle
      expect(radar('81', game).locations, game).toContain('Forge Fuego');
      expect(radar('41', game).locations.join(), game).not.toContain('Chemin Rocheux'); // Nosferapti : une grotte
    }
  });

  it('gardent les fossiles des Grands Souterrains (Diamant Étincelant / Perle Scintillante)', () => {
    // Une Masuda va plus vite, mais demande un parent étranger : le fossile reste proposé à côté.
    for (const key of ['138', '140', '142', '345', '347']) {
      expect(option(key, 'bdsp').more, key).toContainEqual(expect.objectContaining({ label: 'Fossile des Grands Souterrains', cfg: expect.objectContaining({ method: 'reset' }) }));
    }
  });

  it('ajoutent la Masuda dans les jeux DS, 3DS et Switch', () => {
    expect(option('722', 'usum')?.cfg.method).toBe('masuda'); // Brindibou
    expect(option('133', 'swsh')?.cfg.method).toBe('masuda');
    expect(Math.round(option('133', 'swsh').odds)).toBe(512);
  });

  it('ne proposent plus la reproduction avec parent shiny (1/64)', () => {
    for (const key of ['1', '25', '143', '147']) {
      expect(bestOptions(getPokemon(key), data).main.some(o => o.cfg.method === 'gsc_breed')).toBe(false);
    }
  });

  it('ne proposent rien pour les Shiny Lock, Méga et Gigamax', () => {
    expect(bestOptions(getPokemon('1007'), data).main).toEqual([]);
    const mega = POKEDEX.find(p => p.variantKind === 'mega');
    const gmax = POKEDEX.find(p => p.variantKind === 'gmax');
    expect(bestOptions(mega, data).main).toEqual([]);
    expect(bestOptions(gmax, data).main).toEqual([]);
  });

  it('placent les formes régionales dans les bons jeux', () => {
    // Sablaireau d'Alola : pas dans X / Y ; Darumarond de Galar : pas dans Noir 2 / Blanc 2.
    for (const [key, region] of [['28-alola', 'alola'], ['554-galar', 'galar'], ['37-alola', 'alola']]) {
      for (const g of games(key)) expect(GAME_BY_ID[g].forms).toContain(region);
    }
    // La forme normale n'est pas proposée là où la forme régionale la remplace.
    expect(games('19')).not.toContain('sm');
    expect(games('27')).not.toContain('usum');
    // Miaouss classique en Galar : par un œuf seulement, avec une Pierre Stase.
    expect(option('52', 'swsh')).toMatchObject({ cfg: { method: 'masuda' }, note: expect.stringMatching(/Pierre Stase/) });
  });

  it('suivent « Mes jeux » et le Charme Chroma par jeu', () => {
    const settings = { myGames: ['xy', 'sv'], charmGames: { xy: false, sv: true } };
    const r = bestOptions(getPokemon('133'), data, bestOptionsPrefs(settings));
    expect(r.main.every(o => ['xy', 'sv'].includes(o.game))).toBe(true);
    expect(r.others.length).toBeGreaterThan(0);
    expect(r.others.every(o => !['xy', 'sv'].includes(o.game))).toBe(true);
    expect(r.main.find(o => o.game === 'xy').cfg.charm).toBe(false);
    expect(r.main.find(o => o.game === 'sv').cfg.charm).toBe(true);
  });

  it('ne proposent que des jeux et des méthodes possibles, sans oublier personne', () => {
    const none = [];
    for (const p of MAIN_DEX) {
      const all = [...huntOptions(p, data, {}, { all: true }), ...bestOptions(p, data).main];
      if (!all.length) none.push(p.key);
      for (const o of all) {
        const where = `${p.name} ${o.game} ${o.cfg.method}`;
        expect(isAvailableIn(p, o.game), where).toBe(true);
        expect(isLockedIn(p, o.game), where).toBe(false);
        expect(GAME_BY_ID[o.game].methods, where).toContain(o.cfg.method);
        expect(o.odds, where).toBeGreaterThan(1);
      }
    }
    // Hors Shiny Lock : fabuleux distribués et récompenses de Pokémon HOME seulement.
    expect(none.filter(k => !getPokemon(k).isShinyLocked)).toEqual(['151', '385', '490', '649', '719', '807', '808', '809']);
  });
});

describe('règles propres à chaque jeu', () => {
  it('hordes : cinq chances par rencontre', () => {
    const horde = huntOptions(getPokemon('185'), data).find(o => o.game === 'xy' && o.cfg.method === 'horde');
    expect(Math.round(horde.odds)).toBe(1366); // par Pokémon
    expect(1 / actionOdds(horde)).toBeCloseTo(1 - (1 - 1 / horde.odds) ** 5, 10); // par horde : 1/274
    expect(methods('185', 'xy').slice(0, 2)).toEqual(['horde', 'masuda']); // classée ainsi : devant la Masuda (1/512)
  });

  it('Charme Chroma : sans effet sur un cadeau, ni sur les rencontres de Diamant Étincelant / Perle Scintillante', () => {
    const lapras = huntOptions(getPokemon('131'), data, {}, { all: true }).find(o => o.game === 'xy' && o.cfg.method === 'reset');
    expect(lapras.cfg.opts.gift).toBe(true);
    expect(Math.round(lapras.odds)).toBe(4096);
    expect(Math.round(option('16', 'bdsp').odds)).toBe(99); // Radar : 1/99, avec ou sans Charme
  });

  it('Ultra-Brèches : la couleur, et un taux sans rapport avec le reste', () => {
    const wormhole = option('561', 'usum'); // Cryptéro
    expect(wormhole).toMatchObject({ cfg: { method: 'wormhole' }, label: expect.stringMatching(/rouge/) });
    expect(1 / wormhole.odds).toBeCloseTo(0.36, 5);
    // Les légendaires des brèches n'ont pas ce bonus.
    expect(methods('144', 'usum')).toEqual(['reset']);
  });

  it('Let\'s Go : combo pour les Pokémon ordinaires, Parfum seul pour les oiseaux légendaires', () => {
    expect(option('16', 'letsgo')?.cfg.method).toBe('catch_combo');
    expect(option('144', 'letsgo')?.cfg).toMatchObject({ method: 'wild', opts: { lure: true } });
  });

  it('Z-A : le donut n\'agit que dans Extra Illumis', () => {
    const gyarados = option('130', 'za');
    expect(gyarados.cfg).toMatchObject({ method: 'za_wild', opts: { sparkling: 3 } });
    const city = gyarados.more.find(o => o.cfg.method === 'za_fasttravel');
    expect(Math.round(city.odds)).toBe(1024);
    expect(city.cfg.opts.sparkling).toBeUndefined();
  });

  it('Œuf Bizarre de Cristal : au taux de chaque bébé, et lent à refaire', () => {
    expect(option('238', 'gsc')).toMatchObject({ odds: 50, label: 'Œuf Bizarre de la Pension', versions: ['Cristal'], perHour: 5 });
  });

  it('rencontre qui demande un objet à part : l\'option le dit', () => {
    expect(option('491', 'bdsp')).toMatchObject({ label: 'Soft Reset (avec la Carte Membre)', note: 'Seulement si tu as déjà la Carte Membre, distribuée en avril 2022.' });
    expect(option('492', 'bdsp')).toMatchObject({ label: 'Soft Reset (avec la Lettre Chen)', note: 'Seulement si tu as déjà la Lettre Chen, distribuée en février et mars 2022.' });
    expect(option('493', 'bdsp')).toMatchObject({ label: 'Soft Reset (avec la Flûte Azur)', note: expect.stringMatching(/sauvegarde de Légendes Arceus avec l'histoire terminée/) });
    for (const key of ['249', '250', '386']) expect(option(key, 'frlg').note, key).toMatch(/après le Panthéon sur Switch/);
    expect(option('251', 'gsc').note).toMatch(/GS Ball/);
    expect(option('480', 'bdsp')).toMatchObject({ label: 'Soft Reset (rencontre unique)', note: null }); // Créhelf : rien à avoir
  });

  it('Expéditions Dynamax : la version des légendaires exclusifs, et le moyen de s\'en passer', () => {
    const lair = key => huntOptions(getPokemon(key), data).find(o => o.cfg.method === 'dynamax');
    const online = 'En ligne, un joueur de l\'autre version permet aussi de le rencontrer.';
    for (const key of ['250', '381', '383', '483', '641', '643', '716', '791']) expect(lair(key), key).toMatchObject({ versions: ['Épée'], note: online });
    for (const key of ['249', '380', '382', '484', '642', '644', '717', '792']) expect(lair(key), key).toMatchObject({ versions: ['Bouclier'], note: online });
    for (const key of ['150', '384', '800']) expect(lair(key), key).toMatchObject({ note: null, locations: ['Grand Antre (Terres Enneigées)'] });
    expect(lair('150').versions).toBeUndefined(); // Mewtwo : les deux versions
  });

  it('rencontres au hasard des Expéditions Dynamax : listées pour la méthode, jamais conseillées', () => {
    const random = huntOptions(getPokemon('62'), data, {}, { all: true }).find(o => o.cfg.method === 'dynamax'); // Tartard
    expect(random?.aside).toBe(true);
    expect(methods('62', 'swsh')).not.toContain('dynamax');
    expect(option('144', 'swsh')?.cfg.method).toBe('dynamax'); // Artikodin : gardien d'une antre, on le choisit
  });
});

describe('shinies assurés', () => {
  it('à part des chasses, avec la façon de les obtenir', () => {
    const { sure, main } = bestOptions(getPokemon('130'), data);
    expect(sure.map(o => o.game)).toEqual(['gsc', 'hgss']);
    expect(sure.every(o => o.guaranteed && o.odds === 1 && /Lac Colère/.test(o.note))).toBe(true);
    // Le Léviator rouge n'est donc pas à relancer : pas de Soft Reset au Lac Colère.
    expect(main.flatMap(o => [o, ...o.more]).filter(o => o.cfg.method === 'reset')).toEqual([]);
  });

  it('propres à une version : Minidraco dans Blanc 2, Griknot dans Noir 2', () => {
    expect(bestOptions(getPokemon('147'), data).sure).toMatchObject([{ game: 'b2w2', versions: ['Blanc 2'] }]);
    expect(bestOptions(getPokemon('443'), data).sure).toMatchObject([{ game: 'b2w2', versions: ['Noir 2'] }]);
    expect(bestOptions(getPokemon('25'), data).sure).toEqual([]);
  });
});

describe('femelle à l\'apparence différente', () => {
  const all = key => huntOptions(getPokemon(key), data, {}, { all: true });
  const only = (key, game, method) => all(key).find(o => o.game === game && o.cfg.method === method);

  it('un shiny sur 2, 4 ou 8 seulement convient : compté dans le classement et dit, sans changer le taux du jeu', () => {
    for (const [key, share, text] of [['133-f', 8, '1 sur 8'], ['64-f', 4, '1 sur 4'], ['25-f', 2, '1 sur 2'], ['668-f', 8 / 7, '7 sur 8']]) {
      const { main } = bestOptions(getPokemon(key), data);
      expect(main.length, key).toBeGreaterThan(2);
      for (const o of main.flatMap(x => [x, ...x.more])) {
        expect(o, `${key} ${o.game} ${o.cfg.method}`).toMatchObject({ share, note: expect.stringContaining(`Il faut aussi que ce soit une femelle (${text}).`) });
      }
    }
    expect(only('133-f', 'xy', 'radar').odds).toBe(only('133', 'xy', 'radar').odds);
    expect(option('133', 'xy').share).toBeUndefined();
    // Celles qui ne sont pas à une sur deux, d'après le Pokédex de PokéAPI (les autres sont des moitiés).
    const uneven = POKEDEX.filter(p => p.variantKind === 'gender' && all(p.key).some(o => o.share && o.share !== 2)).map(p => p.id);
    // Charmillon et Papinox aussi : une moitié de femelles, mais un Chenipotte sur deux seulement devient l'un, et l'autre moitié l'autre.
    expect(uneven).toEqual([3, 64, 65, 133, 154, 255, 256, 257, 267, 269, 369, 415, 668]);
    expect(only('267-f', 'swsh', 'masuda') || only('267-f', 'bdsp', 'masuda')).toMatchObject({
      share: 4, note: expect.stringMatching(/Un Chenipotte sur 2 devient Armulys.: c'est fixé d'avance\. Il faut aussi que ce soit une femelle \(1 sur 2\)\.$/)
    });
  });

  it('genre imposé par le jeu : la bonne version, et rien à partager', () => {
    // Épée / Bouclier : Mistigrix et Wimessir mâles dans Épée, femelles dans Bouclier ; un œuf donne l'un ou l'autre.
    for (const key of ['678-f', '876-f']) {
      for (const method of ['wild', 'raid']) {
        expect(only(key, 'swsh', method), `${key} ${method}`).toMatchObject({ versions: ['Bouclier'] });
        expect(only(key, 'swsh', method).share, `${key} ${method}`).toBeUndefined();
      }
      expect(only(key, 'swsh', 'masuda').share).toBe(2);
    }
    expect(only('876', 'swsh', 'dynamax')).toBeTruthy(); // Grand Antre : Wimessir mâle seulement
    expect(only('876-f', 'swsh', 'dynamax')).toBeUndefined();
    expect(only('593-f', 'b2w2', 'reset')).toMatchObject({ versions: ['Blanc 2'], note: null }); // Moyade du jeudi
    expect(only('323-f', 'oras', 'reset')).toMatchObject({ odds: only('323', 'oras', 'reset').odds, note: 'Sauvegarde avant de le recevoir.' }); // Camérupt offerte
    // Léviator rouge : toujours un mâle dans Or / Argent / Cristal. Griknot offert dans Noir 2 : un mâle aussi.
    expect(bestOptions(getPokemon('130-f'), data).sure).toMatchObject([{ game: 'hgss', note: expect.stringMatching(/capture-le\. Il faut aussi que ce soit une femelle \(1 sur 2\)\.$/) }]);
    expect(bestOptions(getPokemon('443-f'), data).sure).toEqual([]);
  });

  it('Or / Argent / Cristal : une femelle à 1 sur 8 n\'y est jamais shiny', () => {
    for (const key of ['3', '133', '154']) {
      expect(all(key).some(o => o.game === 'gsc'), key).toBe(true);
      expect(all(`${key}-f`).some(o => o.game === 'gsc'), `${key}-f`).toBe(false);
      expect(isLockedIn(getPokemon(`${key}-f`), 'gsc')).toBe(true);
    }
    expect(only('64-f', 'gsc', 'wild')).toMatchObject({ share: 4 });
  });

  it('par sa pré-évolution : femelle elle aussi quand l\'app la distingue', () => {
    expect(option('20-f', 'dpp')).toMatchObject({ share: 2 });
    const vias = key => bestOptions(getPokemon(key), data).main.flatMap(o => [o, ...o.more]).filter(o => o.via);
    expect(vias('12-f').length).toBeGreaterThan(0); // Papilusion ♀ : par Chenipan, qui n'a qu'une apparence
    for (const o of vias('12-f')) expect(o).toMatchObject({ via: expect.stringMatching(/^1[01]$/), share: 2, note: expect.stringMatching(/une femelle \(1 sur 2\)\.$/) });
    for (const o of vias('45-f')) expect(o).toMatchObject({ via: expect.stringMatching(/^(44-f|43)$/), share: 2 }); // Rafflesia ♀ : par Ortide ♀ ou Mystherbe
    expect(vias('45-f').some(o => o.via === '44-f' && o.label.startsWith('Ortide ♀'))).toBe(true);
  });
});

describe('chasser une pré-évolution', () => {
  it('dans une autre version que lui : les deux options restent', () => {
    const radar = key => [option(key, 'dpp'), ...option(key, 'dpp').more].filter(o => o.cfg.method === 'radar').map(o => [o.via, o.versions]);
    expect(radar('126')).toEqual([[undefined, ['Platine']], ['240', ['Diamant', 'Perle']]]); // Magmar, ou Magby
    expect(radar('467')).toEqual([['126', ['Platine']], ['240', ['Diamant', 'Perle']]]); // Maganon, par l'un ou l'autre
    expect(radar('305')).toEqual([['304', ['Diamant', 'Platine']]]); // Galegon : même méthode, mêmes versions, une seule fois
  });

  it('quand c\'est nettement plus simple, avec la pré-évolution à chasser', () => {
    const o = option('149', 'xy'); // Dracolosse : pêcher Draco
    expect(o).toMatchObject({ via: '148', cfg: { method: 'chain_fishing' }, label: expect.stringMatching(/^Draco\u00a0: .*, puis évolution$/) });
  });

  it('échange, genre et Shiny Lock pris en compte', () => {
    expect(option('68', 'usum').note).toMatch(/échange/); // Mackogneur
    // Apireine : 1 Apitrini sur 8 est une femelle ; le Radar en X / Y n'est donc pas la meilleure option.
    const queen = bestOptions(getPokemon('416'), data).main;
    expect(queen[0].via).toBeUndefined();
    expect(queen.find(o => o.game === 'xy')).toMatchObject({ via: '415', share: 8 });
    for (const p of MAIN_DEX) for (const o of bestOptions(p, data).main) if (o.via) expect(isLockedIn(p, o.game), `${p.name} ${o.game}`).toBe(false);
  });

  it('jamais là où l\'évolution donne une autre forme', () => {
    // Raichu, Noadkoko et Ossatueur classiques : impossibles dans Soleil / Lune ; ensuite, seulement dans l'Ultra-Dimension.
    for (const key of ['26', '103', '105']) {
      expect(bestOptions(getPokemon(key), data).main.some(o => o.game === 'sm'), key).toBe(false);
      expect(option(key, 'usum'), key).toMatchObject({ via: expect.any(String), note: expect.stringMatching(/dans l'Ultra-Dimension/) });
      for (const game of ['sm', 'usum']) expect(option(`${key}-alola`, game)?.note ?? '', `${key} ${game}`).not.toMatch(/Ultra-Dimension/);
    }
    expect(option('26-alola', 'usum')).toBeTruthy();
  });
});
