import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { getPokemon } from '../../src/data/pokedex.js';
import { GAME_BY_ID } from '../../src/data/games.js';
import { METHOD_NAMES } from '../../src/data/encounterMethods.js';
import { alwaysShiny, GUARANTEED, neverShiny } from '../../src/data/fixed.js';
import { huntOptions } from '../../src/domain/bestOptions.js';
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

  it('jamais shiny : échanges, Pokémon d\'un autre Dresseur, rencontres bloquées', () => {
    expect(canShine('gsc', 'npc-trade', '95')).toBe(false);
    expect(canShine('b2w2', 'hidden-grotto', '133')).toBe(false);
    expect(neverShiny('gsc', 'gift', '21')).toBe(true); // Piafabec de Kenya
    expect(neverShiny('hgss', 'static', '483')).toBe(true);
    expect(canShine('hgss', 'static', '249')).toBe(true);
    expect(neverShiny('swsh', 'gift', '810')).toBe(true); // tous les cadeaux de Galar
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
  it('Grotte Métamo (RFVF) : seulement Nosferapti, les huit autres n\'ont jamais été distribués', () => {
    expect(data.locations.filter(name => name.startsWith('Grotte Métamo'))).toEqual(['Grotte Métamo']);
    expect(at('41', 'frlg').map(x => x.name)).toContain('Grotte Métamo');
    for (const key of ['179', '190', '204', '213', '216', '228', '234', '235']) expect(option(key, 'frlg', 'wild'), key).toBeUndefined();
  });

  it('Giratina : Grotte Retour dans les trois versions de Sinnoh, Monde Distorsion dans Platine seulement', () => {
    expect(option('487', 'dpp', 'reset').versions).toBeUndefined();
    const place = name => at('487', 'dpp').find(x => x.name.startsWith(name));
    expect(place('Grotte Retour')).toMatchObject({ min: 47, max: 70, versions: 0 });
    expect(versionNames('dpp', place('Monde Distorsion').versions)).toEqual(['Platine']);
  });

  it('Latias et Latios à l\'Île du Sud (ROSA) : une version chacun, avec le Passe Éon ; l\'autre version les offre', () => {
    for (const [key, withTicket, given] of [['380', 'Rubis Oméga', 'Saphir Alpha'], ['381', 'Saphir Alpha', 'Rubis Oméga']]) {
      const options = huntOptions(getPokemon(key), data, {}, { all: true }).filter(o => o.game === 'oras' && o.cfg.method === 'reset');
      const [gift, fixed] = [true, false].map(isGift => options.find(o => !!o.cfg.opts.gift === isGift));
      expect(gift.versions, key).toEqual([given]);
      expect(fixed, key).toMatchObject({ versions: [withTicket], locations: ['Île du Sud'] });
      expect(fixed.note).toContain('Passe Éon');
    }
  });
});

describe('rencontres que PokéAPI n\'a pas', () => {
  it('Noir et Blanc : apparitions massives, Forêt Blanche et Darumacho immobile', () => {
    expect(option('83', 'bw', 'wild')).toMatchObject({ locations: ['Route 1'], note: 'Apparition massive (une par jour).' }); // Canarticho
    expect(option('83', 'bw', 'wild').versions).toBeUndefined();
    expect(option('313', 'bw', 'wild')).toMatchObject({ versions: ['Noir'], locations: ['Route 3'] }); // Muciole
    expect(option('314', 'bw', 'wild')).toMatchObject({ versions: ['Blanc'], locations: ['Route 3'] }); // Lumivole
    expect(option('63', 'bw', 'wild')).toMatchObject({ versions: ['Blanc'], locations: ['Forêt Blanche (selon ses habitants)'] }); // Abra
    expect(at('283', 'bw')).toMatchObject([{ name: 'Forêt Blanche (selon ses habitants)', mode: 'surf', min: 5, max: 5 }]); // Arakdo
    expect(option('555', 'bw', 'reset')).toMatchObject({ locations: ['Désert Délassant'], label: 'Soft Reset (avec un Bonbon Rage)' });
  });

  it('Noir 2 et Blanc 2 : apparitions massives', () => {
    expect(option('450', 'b2w2', 'wild')).toMatchObject({ locations: ['Désert Délassant'] }); // Hippodocus
    expect(option('122', 'b2w2', 'wild')).toMatchObject({ versions: ['Blanc 2'], locations: ['Route 20'] }); // M. Mime
    expect(option('185', 'b2w2', 'wild')).toMatchObject({ versions: ['Noir 2'], locations: ['Route 20'] }); // Simularbre
  });

  it('ROSA : les Pokémon croisés en plein ciel ; Let\'s Go : le Lokhlass offert', () => {
    for (const key of ['198', '276', '278', '279', '333', '425', '628']) expect(at(key, 'oras').map(x => [x.name, x.mode]), key).toContainEqual(['Grand Envol', 'overworld-flying']);
    expect(option('198', 'oras', 'wild')).toMatchObject({ locations: ['Grand Envol'], note: 'En vol.' }); // Cornèbre
    const gift = huntOptions(getPokemon('131'), data, {}, { all: true }).find(o => o.game === 'letsgo' && o.cfg.opts.gift);
    expect(gift).toMatchObject({ locations: ['Safrania · Sylphe SARL'], label: 'Cadeau (Soft Reset)' });
  });
});
