import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../src/data/games.js';
import { METHOD_NAMES } from '../../src/data/encounterMethods.js';
import { alwaysShiny, GUARANTEED, isOthersGift, neverShiny, oldGift } from '../../src/data/fixed.js';
import { huntOptions } from '../../src/domain/bestOptions.js';
import { optionPlaces } from '../../src/domain/options/places.js';
import { canShine, placeKey, placeNames, placesOf, versionNames, versionsOf } from '../../src/domain/places.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const at = (key, game) => placesOf(data, getPokemon(key))[game] || [];
/** Option proposée avec cette méthode dans ce jeu. */
const option = (key, game, method) => huntOptions(getPokemon(key), data, {}, { all: true }).find(o => o.game === game && o.cfg.method === method);

describe('lieux de rencontre', () => {
  it('une forme régionale a ses propres lieux, une variante ceux de son espèce', () => {
    expect(placeKey(getPokemon('19-alola'))).toBe('19-alola');
    const variant = getPokemon('592-f');
    expect(placeKey(variant)).toBe('592');
    expect(at('19-alola', 'usum').length).toBeGreaterThan(0);
    expect(at('19', 'usum')).toEqual([]);
    expect(at('25', 'inconnu')).toEqual([]);
    expect(placesOf(null, getPokemon('25'))).toEqual({});
  });

  it('chaque ligne a un jeu, un lieu et un mode connus, avec des niveaux cohérents', () => {
    const rows = Object.entries(data.encounters).flatMap(([key, list]) => list.map(r => [key, ...r]));
    expect(rows.length).toBeGreaterThan(20000);
    const wrong = rows.filter(([key, g, loc, m, min, max, , bits]) => {
      const versions = GAME_BY_ID[data.games[g]]?.versions?.length || 1;
      return !getPokemon(key) || !GAME_BY_ID[data.games[g]] || !data.locations[loc] || !METHOD_NAMES[data.methods[m]]
        || !(min >= 1 && max >= min && max <= 100) || (bits || 0) >= 1 << versions;
    });
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('Alola : une embuscade n\'est pas une pêche, et chacune a sa chance', () => {
    const modes = (key, place) => at(key, 'usum').filter(x => x.name === place && !/^sos|^super-rod$/.test(x.mode)).map(x => [x.mode, x.chance]);
    expect(modes('352', 'Tunnel Perce-Mont')).toEqual([['ambush', 100]]); // Kecleon
    expect(modes('50-alola', 'Route 7')).toEqual([['ambush', 100]]); // Taupiqueur, dans la terre qui bouge
    expect(modes('120', 'Route 7')).toEqual([['bubbling-spots', 35]]); // Stari, à la canne au même endroit
    for (const key of ['21', '227', '296', '766']) expect(at(key, 'usum').filter(x => x.mode === 'bubbling-spots'), key).toEqual([]); // ni oiseaux ni Pokémon des bois
    for (const key of ['118', '349', '746']) expect(at(key, 'sm').filter(x => x.mode === 'ambush'), key).toEqual([]);
  });

  it('Let\'s Go : le niveau des rencontres fixes et des cadeaux, comme dans les tables de PKHeX', () => {
    const levels = { 1: 12, 4: 14, 7: 16, 101: 42, 106: 30, 107: 30, 131: 34, 137: 34, 138: 44, 140: 44, 142: 44, 143: 34, 144: 50, 145: 50, 146: 50, 150: 70 };
    for (const [key, level] of Object.entries(levels)) {
      const found = at(key, 'letsgo').filter(x => ['static', 'gift', 'fossil', 'pokeflute'].includes(x.mode)).map(x => [x.min, x.max]);
      expect(found.length, key).toBeGreaterThan(0);
      expect(found, key).toEqual(found.map(() => [level, level]));
    }
  });

  it('un seul nom français par lieu : ni identifiant, ni doublon à l\'orthographe près dans un jeu', () => {
    const plain = name => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\b[dl]'|\b(?:d[eu]s?|l[ae]s?)\b|[^a-z0-9]/g, '');
    const games = new Map();
    for (const [g, loc] of Object.values(data.encounters).flat()) games.set(g, (games.get(g) || new Set()).add(data.locations[loc]));
    for (const [g, names] of games) {
      const seen = new Map();
      for (const name of names) {
        expect(name).not.toMatch(/^[a-z0-9]+(-[a-z0-9]+)+$/);
        expect(seen.get(plain(name)), `${data.games[g]} : ${name}`).toBeUndefined();
        seen.set(plain(name), name);
        const [place, zone] = name.split(' · ').map(plain); // « Pré Floraville · Pré de Floraville »
        expect(zone, name).not.toBe(place);
      }
    }
    expect(at('412', 'dpp').map(x => x.name)).toContain('Pré Floraville');
    expect(at('102', 'hgss').map(x => x.name)).toContain('Portail Safari');
  });

  it('versions : seulement quand elles ne sont pas toutes concernées', () => {
    expect(versionNames('letsgo', 1)).toEqual(['Let\'s Go Pikachu']);
    expect(versionNames('letsgo', 3)).toBeNull();
    expect(versionNames('letsgo', 0)).toBeNull();
    expect(versionNames('pla', 1)).toBeNull(); // une seule version
    expect(versionsOf('letsgo', at('52', 'letsgo'))).toEqual(['Let\'s Go Évoli']); // Miaouss
    expect(versionsOf('letsgo', at('16', 'letsgo'))).toBeNull(); // Roucool
  });

  it('noms de lieux sans doublon, avec la version quand elle change d\'un lieu à l\'autre', () => {
    expect(placeNames('dpp', at('185', 'dpp'))).toEqual(['Route 214 (Perle)', 'Route 221']); // Simularbre
    const names = placeNames('sv', at('194-paldea', 'sv'));
    expect(new Set(names).size).toBe(names.length);
  });

  it('lieux d\'une option : la condition de la meilleure chance est dite, sauf si elle va de soi', () => {
    const where = (key, game, method) => optionPlaces(option(key, game, method), getPokemon(key), data).map(x => x.replace(/\u00a0/g, ' '));
    expect(where('10', 'dpp', 'radar')).toContain('Forêt Vestigion (Platine) : 4 % (cartouche Rouge Feu)'); // Chenipan
    // Psykokwak au Lac Savoir : à toute heure en Surf, mais le Poké Radar le cherche dans les herbes.
    expect(where('54', 'dpp', 'radar')).toEqual(expect.arrayContaining(['Lac Courage', 'Lac Savoir : 30 % (sauf la nuit)']));
    expect(where('19-alola', 'usum', 'sos')).toContain('Route 1 : 35 % (la nuit)'); // avant d'appeler à l'aide, il faut le rencontrer
    // « Poké Radar » n'est pas une condition de plus quand c'est la méthode.
    expect(at('29', 'dpp').some(x => x.when === 'Poké Radar')).toBe(true); // Nidoran♀
    for (const text of where('29', 'dpp', 'radar')) expect(text).not.toContain('Poké Radar');
    // Un raid ne dépend pas de la météo du lieu ; les noms restent ceux de l'option.
    for (const o of huntOptions(getPokemon('25'), data, {}, { all: true }).filter(x => !['wild', 'radar', 'sos'].includes(x.cfg.method))) {
      expect(optionPlaces(o, getPokemon('25'), data)).toEqual(o.locations);
    }
  });

  it('Unys : la saison est dite quand les hautes herbes ne sont pas là toute l\'année', () => {
    const when = (key, game, mode) => Object.fromEntries((placesOf(data, getPokemon(key))[game] || []).filter(x => x.mode === mode).map(x => [x.name, x.when]));
    // Marais gelés l'hiver.
    for (const game of ['bw', 'b2w2']) expect(when('616', game, 'walk'), game).toMatchObject({ 'Flocombe': 'sauf en hiver', 'Tourbière Flocombe': 'sauf en hiver', 'Route 8': 'sauf en hiver' });
    expect(when('586', 'bw', 'dark-grass')['Tour Dragospire (entrée)']).toBe('en hiver');
    // Ailleurs, les quatre saisons sont dans la table : rien de changé.
    expect(when('585', 'bw', 'walk')['Route 6'] ?? '').toBe('');
  });

  it('jamais shiny : échanges, Pokémon d\'un autre Dresseur, rencontres bloquées', () => {
    expect(canShine('gsc', 'npc-trade', '95')).toBe(false);
    expect(canShine('b2w2', 'hidden-grotto', '133')).toBe(false);
    expect(neverShiny('gsc', 'gift', '21')).toBe(true); // Piafabec de Kenya
    expect(['gsc', 'hgss'].map(game => ['21', '213', '133'].map(key => isOthersGift(game, 'gift', key)))).toEqual([[true, true, false], [false, false, false]]);
    expect(isOthersGift('gsc', 'walk', '21')).toBe(false); // sauvage : à soi
    expect(neverShiny('hgss', 'static', '483')).toBe(true);
    expect(canShine('hgss', 'static', '249')).toBe(true);
    expect(neverShiny('swsh', 'gift', '810')).toBe(true); // tous les cadeaux de Galar
  });

  it('ce qui demandait un cadeau de l\'époque (ticket, objet, Arceus) n\'est pas proposé, sans passer pour un Shiny Lock', () => {
    const gifts = [
      ...['151', '249', '250', '380', '381', '386'].map(key => ['rse', key, 'ticket']),
      ...['483', '484', '487'].map(key => ['hgss', key, 'Arceus d\'évènement']), // Ruines Sinjoh
      ...['491', '492'].map(key => ['dpp', key, 'objet']) // Platine : Carte Membre, Lettre Chen
    ];
    for (const [game, key, gift] of gifts) {
      const rows = placesOf(data, getPokemon(key))[game].filter(x => x.mode === 'static');
      expect(rows.length, `${game} ${key}`).toBeGreaterThan(0);
      expect(isLockedIn(getPokemon(key), game), `${game} ${key}`).toBe(false);
      for (const x of rows) {
        expect(oldGift(game, x.mode, key), `${game} ${key}`).toBe(gift);
        expect(canShine(game, x.mode, key), `${game} ${key}`).toBe(false);
      }
      const offered = huntOptions(getPokemon(key), data, {}).filter(o => o.game === game).flatMap(o => o.locations);
      expect(offered.filter(name => rows.some(x => x.name === name)), `${game} ${key}`).toEqual([]);
    }
    expect(oldGift('rse', 'static', '377')).toBeNull(); // Regirock
    expect(oldGift('frlg', 'static', '386')).toBeNull(); // le ticket est donné sur Switch
    expect(oldGift('bdsp', 'static', '491')).toBeNull(); // l'objet de 2022 peut encore être dans la sauvegarde
    for (const key of ['490', '493']) expect(isLockedIn(getPokemon(key), 'dpp'), key).toBe(true); // Manaphy, Arceus
  });

  it('toujours shiny : le Léviator rouge au Lac Colère, pas ceux qu\'on y pêche', () => {
    expect(alwaysShiny('hgss', 'static', '130', 'Lac Colère')).toBe(true);
    expect(alwaysShiny('hgss', 'super-rod', '130', 'Lac Colère')).toBe(false);
    for (const g of GUARANTEED) {
      expect(getPokemon(g.key), g.key).toBeTruthy();
      expect(GAME_BY_ID[g.game], g.game).toBeTruthy();
      if (g.version != null) expect(GAME_BY_ID[g.game].versions[g.version]).toBeTruthy();
    }
  });
});

describe('lieux faux à la source', () => {
  it('disque bonus de Colosseum : distribution japonaise, pas un lieu du jeu', () => {
    for (const game of ['rse', 'frlg']) expect(at('251', game), game).toEqual([]);
    expect(at('25', 'frlg').map(x => x.name).sort()).toEqual(['Centrale', 'Forêt de Jade']);
  });

  it('Grotte Métamo (RFVF) : seulement Nosferapti, les huit autres n\'ont jamais été distribués', () => {
    expect(data.locations.filter(name => name.startsWith('Grotte Métamo'))).toEqual(['Grotte Métamo']);
    expect(at('41', 'frlg').map(x => x.name)).toContain('Grotte Métamo');
    for (const key of ['179', '190', '204', '213', '216', '228', '234', '235']) expect(option(key, 'frlg', 'wild'), key).toBeUndefined();
  });

  /** Lieux d'un Pokémon dans un jeu, un mode précis au besoin. */
  const names = (key, game, mode) => at(key, game).filter(x => !mode || x.mode === mode).map(x => x.name);

  it('un Pokémon noté à la place d\'un autre : le vrai prend sa place', () => {
    // HeartGold / SoulSilver : le Parc Safari a Gravalanch et Nidoran♂, pas Grolem.
    expect(option('76', 'hgss', 'wild')).toBeUndefined();
    expect(names('75', 'hgss')).toContain('Parc Safari - Rochers');
    expect(names('17', 'hgss')).not.toContain('Parc Safari - Prairie');
    expect(names('19', 'hgss')).toContain('Parc Safari - Prairie');
    for (const key of ['29', '32']) expect(at(key, 'hgss').find(x => x.name === 'Parc Safari - Savane').chance, key).toBe(30);
    // Or / Argent / Cristal
    expect(names('198', 'gsc')).not.toContain('Route 18'); // Cornèbre
    expect(names('52', 'gsc')).not.toContain('Route 35'); // Miaouss
    expect(names('54', 'gsc', 'walk')).toContain('Route 35'); // Psykokwak
    expect(names('27', 'gsc')).toEqual(expect.arrayContaining(['Route 3', 'Route 4'])); // Sabelette
    expect(at('117', 'gsc').find(x => x.name === 'Tourb\'Îles (3e s-sol)' && x.mode === 'surf').versions).toBe(0); // Hypocéan, aussi en Or et Argent
    // Bouclier : Nénupiot, et chaque singe dans sa version.
    expect(names('271', 'swsh', 'walk')).not.toContain('Plaine Verdoyante');
    expect(names('270', 'swsh', 'walk')).toContain('Plaine Verdoyante');
    expect(at('765', 'swsh').find(x => x.name === 'Forêt Flexion').versions).toBe(2);
    expect(at('766', 'swsh').find(x => x.name === 'Forêt Flexion').versions).toBe(1);
  });

  it('Épée / Bouclier : pas de raid à 1 ou 2 étoiles dans un antre qu\'on n\'atteint que sur l\'eau', () => {
    const raids = key => (placesOf(data, getPokemon(key)).swsh || []).filter(x => x.mode === 'max-raid');
    // Hypotrempe, Babimanta, Sancoki : tous leurs raids étaient dans ces antres.
    for (const key of ['116', '458', 'v-shellos-east']) expect(raids(key), key).toEqual([]);
    expect(raids('129').map(x => x.name)).toEqual(['Lac Coupenotte Ouest', 'Coiffe du Géant']); // Magicarpe : les antres à pied
    // Les raids à 3, 4 et 5 étoiles de ces antres restent.
    for (const name of ['Lac Poké Ball', 'Mer Calméole']) {
      const levels = POKEDEX.flatMap(p => raids(p.key)).filter(x => x.name === name).map(x => x.min);
      expect(levels.length, name).toBeGreaterThan(20);
      expect(Math.min(...levels), name).toBe(35);
    }
  });

  it('aucune table recopiée d\'une zone voisine', () => {
    for (const key of ['37', '58', '106', '107', '202', '302', '303', '355', '449', '592', '686']) {
      expect(names(key, 'swsh', 'overworld').concat(names(key, 'swsh', 'overworld-water')), key).not.toContain('Miroir du Géant');
    }
    expect(names('349', 'swsh', 'overworld-water')).not.toContain('Empreinte du Géant'); // Barpau : Cavernes Gronde-Mer
    for (const game of ['sm', 'usum']) {
      for (const key of ['359', '361', '735', '20-alola', '27-alola', '37-alola']) expect(names(key, game), key).not.toContain('Route 14');
      expect(names('129', game)).not.toContain('Village Toko');
    }
    expect(names('739', 'sm')).toContain('Plage d\'Ula-Ula');
    expect(names('739', 'sm')).not.toContain('Route 12');
  });

  it('Émeraude : pas de sous-sols à la Grotte Origine, seulement dans Rubis et Saphir', () => {
    const versions = (key, place) => versionNames('rse', at(key, 'rse').find(x => x.name === `Grotte Origine (${place})`).versions);
    for (const place of ['1er s-sol', '2e s-sol', '3e s-sol']) {
      expect(versions('41', place), place).toEqual(['Rubis', 'Saphir']); // Nosferapti
      expect(versions('302', place), place).toEqual(['Saphir']); // Ténéfix
    }
    expect(versions('302', 'RdC')).toEqual(['Saphir', 'Émeraude']);
  });
});
