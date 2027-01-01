import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { GAME_BY_ID } from '../../src/data/games.js';
import { gamesFor, getPokemon } from '../../src/data/pokedex.js';
import { VARIANT_PLACES } from '../../src/data/variantPlaces.js';
import { bestOptions, huntOptions } from '../../src/domain/bestOptions.js';
import { placesOf, versionNames } from '../../src/domain/places.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const at = (key, game, mode) => (placesOf(data, getPokemon(key))[game] || []).filter(x => !mode || x.mode === mode);
const names = (...where) => [...new Set(at(...where).map(x => x.name))].sort();
/** Versions de chaque ligne, sans doublon (null : toutes). */
const versions = (...where) => [...new Set(at(...where).map(x => versionNames(where[1], x.versions)?.join() ?? null))];
const options = (key, game) => huntOptions(getPokemon(key), data, {}, { all: true }).filter(o => o.game === game);

describe('variantes dont le lieu dépend de la forme', () => {
  it('Wimessir et Mistigrix : la femelle dans Bouclier, jamais dans Épée ; le mâle dans Épée', () => {
    for (const [key, version] of [['876-f', 'Bouclier'], ['678-f', 'Bouclier'], ['876', 'Épée'], ['678', 'Épée']]) {
      const places = at(key, 'swsh').filter(x => x.mode !== 'dynamax-adventure'); // le Grand Antre est le même dans les deux
      expect(places.length, key).toBeGreaterThan(5);
      for (const x of places) expect(versionNames('swsh', x.versions), `${key} ${x.name}`).toEqual([version]);
      for (const method of ['wild', 'raid']) expect(options(key, 'swsh').find(o => o.cfg.method === method).versions, `${key} ${method}`).toEqual([version]);
    }
    // Grand Antre : le mâle seulement (table du jeu lue dans PKHeX), dans les deux versions.
    expect(versions('876', 'swsh', 'dynamax-adventure')).toEqual([null]);
    expect(at('876-f', 'swsh', 'dynamax-adventure')).toEqual([]);
    expect(names('876-f', 'sv')).toEqual(names('876', 'sv')); // ailleurs, les mêmes lieux que le mâle
  });

  it('Bargantua Bleu : Ultra-Lune, Bouclier, et l\'inverse du Rouge à Unys', () => {
    const blue = 'v-basculin-blue-striped';
    expect(versions(blue, 'usum')).toEqual(['Ultra-Lune']);
    for (const o of options(blue, 'usum').filter(x => x.locations.length)) expect(o.versions, o.label).toEqual(['Ultra-Lune']);
    expect(versions(blue, 'swsh', 'max-raid')).toEqual(['Bouclier']);
    expect(versions(blue, 'bw', 'surf')).toEqual(['Blanc']);
    expect(versions(blue, 'bw', 'surf-spots')).toEqual(['Noir']);
    expect(versions(blue, 'b2w2', 'super-rod')).toEqual(['Blanc 2']);
    expect(names(blue, 'xy')).not.toContain('Route 21');
    // La fiche « Bargantua » : le motif rouge de son image.
    expect(versions('550', 'usum')).toEqual(['Ultra-Soleil']);
    expect(versions('550', 'bw', 'surf')).toEqual(['Noir']);
    expect(at('550', 'xy', 'good-rod').map(x => [x.name, versionNames('xy', x.versions)?.join()]))
      .toEqual(expect.arrayContaining([['Mozheim', 'Y'], ['Route 21', undefined]]));
  });

  it('Bargantua Blanc : Hisui et Septentria, dans aucun jeu plus ancien, même en œuf', () => {
    const white = 'v-basculin-white-striped';
    expect(gamesFor(getPokemon(white)).map(g => g.id).sort()).toEqual(['pla', 'sv']);
    expect(gamesFor(getPokemon('v-basculin-blue-striped')).map(g => g.id)).not.toContain('pla');
    expect(names(white, 'sv')).toEqual(['Forêt Ternelle', 'Terres Vierges de Septentria']);
    expect(names(white, 'pla')).toEqual(names('550', 'pla'));
    for (const game of ['bw', 'b2w2', 'xy', 'usum', 'swsh']) expect(options(white, game), game).toEqual([]);
  });

  it('Plumeline : un jardin par style', () => {
    for (const [style, place] of [['pom-pom', 'Jardin de Mele-Mele'], ['pau', 'Route 6'], ['sensu', 'Jardin de Poni']]) {
      for (const game of ['sm', 'usum']) expect(names(`v-oricorio-${style}`, game), `${style} ${game}`).toEqual([place]);
    }
    expect(names('v-oricorio-sensu', 'sv')).toEqual(['Plaine des Glycines']);
    expect(names('741', 'sm')).toHaveLength(4); // la fiche de l'espèce les garde tous
  });

  it('Sancoki et Tritosor Orient : à l\'est de Sinnoh', () => {
    expect(names('v-shellos-east', 'dpp')).toEqual(['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 224', 'Verchamps']);
    expect(names('v-gastrodon-east', 'bdsp')).toEqual(['Chenal 230', 'Grands Souterrains (Grotte des Eaux Souterraines)', 'Route 222', 'Route 224']);
    expect(versions('v-shellos-east', 'oras')).toEqual(['Saphir Alpha']);
    expect(names('v-gastrodon-east', 'pla')).toContain('Côte Lazuli');
    expect(names('v-gastrodon-east', 'pla')).not.toContain('Plaines Obsidiennes');
    // Tritosor Orient par sa pré-évolution : un Sancoki Orient, donc Saphir Alpha.
    const oras = key => bestOptions(getPokemon(key), data).main.find(o => o.game === 'oras');
    expect(oras('v-gastrodon-east')).toMatchObject({ via: 'v-shellos-east', versions: ['Saphir Alpha'], label: expect.stringContaining('Sancoki Orient') });
    expect(oras('423')).toMatchObject({ via: '422' });
  });

  it('genre imposé : pas de femelle annoncée là où le jeu donne toujours un mâle', () => {
    expect(names('130', 'gsc', 'static')).toEqual(['Lac Colère']); // Léviator rouge
    expect(at('130-f', 'gsc', 'static')).toEqual([]);
    expect(names('130-f', 'gsc', 'super-rod')).toContain('Lac Colère'); // à la canne, les deux genres
    expect(names('130-f', 'hgss', 'static')).toEqual(['Lac Colère']); // HeartGold / SoulSilver : genre au hasard
    expect(at('443', 'b2w2', 'gift')).toHaveLength(1);
    expect(at('443-f', 'b2w2')).toEqual([]);
    expect(versions('593-f', 'b2w2', 'static')).toEqual(['Blanc 2']); // Moyade du jeudi
    // Ses évolutions ne sont pas promises par ce cadeau non plus.
    for (const key of ['444-f', '445-f']) if (getPokemon(key)) expect(bestOptions(getPokemon(key), data).sure, key).toEqual([]);
  });

  it('la table ne cite que des Pokémon, des jeux, des versions et des lieux que l\'app connaît', () => {
    for (const [key, games] of Object.entries(VARIANT_PLACES)) {
      const { baseId, key: same } = getPokemon(key);
      expect(same).toBe(key);
      for (const [game, rule] of Object.entries(games)) {
        const rows = data.encounters[baseId].filter(r => data.games[r[0]] === game);
        expect(rows.length, `${key} ${game}`).toBeGreaterThan(0);
        const known = rows.map(r => data.locations[r[1]]);
        const { only = [], except = [], exceptModes = [], both = [], version = {} } = rule || {};
        expect([...only, ...except, ...both].filter(name => !known.includes(name)), `${key} ${game}`).toEqual([]);
        expect(exceptModes.filter(mode => !rows.some(r => data.methods[r[2]] === mode)), `${key} ${game}`).toEqual([]);
        const ranks = typeof version === 'number' ? [version] : Object.values(version);
        for (const rank of ranks) expect(GAME_BY_ID[game].versions[rank], `${key} ${game}`).toBeTruthy();
      }
    }
  });
});
