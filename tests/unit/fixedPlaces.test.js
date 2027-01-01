import { describe, it, expect, beforeAll } from 'vitest';
import { getPokemon } from '../../src/data/pokedex.js';
import { huntOptions } from '../../src/domain/bestOptions.js';
import { placesOf, versionNames } from '../../src/domain/places.js';
import { loadEncounters } from '../../src/services/encounters.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const at = (key, game) => placesOf(data, getPokemon(key))[game] || [];
/** Options proposées dans ce jeu avec cette méthode. */
const options = (key, game, method) => huntOptions(getPokemon(key), data, {}, { all: true }).filter(o => o.game === game && o.cfg.method === method);
const option = (...where) => options(...where)[0];

describe('rencontres fixes : la bonne version', () => {
  it('Giratina : Grotte Retour dans les trois versions de Sinnoh, Monde Distorsion dans Platine seulement', () => {
    expect(option('487', 'dpp', 'reset').versions).toBeUndefined();
    const place = name => at('487', 'dpp').find(x => x.name.startsWith(name));
    expect(place('Grotte Retour')).toMatchObject({ min: 47, max: 70, versions: 0 });
    expect(versionNames('dpp', place('Monde Distorsion').versions)).toEqual(['Platine']);
  });

  it('Latias et Latios à l\'Île du Sud (ROSA) : une version chacun, avec le Passe Éon ; l\'autre version les offre', () => {
    for (const [key, withTicket, given] of [['380', 'Rubis Oméga', 'Saphir Alpha'], ['381', 'Saphir Alpha', 'Rubis Oméga']]) {
      const [gift, fixed] = [true, false].map(isGift => options(key, 'oras', 'reset').find(o => !!o.cfg.opts.gift === isGift));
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
    expect(options('131', 'letsgo', 'reset').find(o => o.cfg.opts.gift)).toMatchObject({ locations: ['Safrania · Sylphe SARL'], label: 'Cadeau (Soft Reset)' });
  });

  it('Or, Argent et Cristal : le Concours de Capture donne les mêmes dix Pokémon dans les trois versions', () => {
    const contest = key => at(key, 'gsc').find(x => x.mode === 'bug-contest');
    const chances = ['10', '11', '12', '13', '14', '15', '46', '48', '123', '127'].map(key => contest(key)?.chance);
    expect(chances).toEqual([20, 10, 5, 20, 10, 5, 10, 10, 5, 5]);
    expect(contest('10')).toMatchObject({ name: 'Parc Naturel', min: 7, max: 18, versions: 0 });
    for (const key of ['10', '13']) expect(option(key, 'gsc', 'wild').versions, key).toBeUndefined(); // Chenipan en Argent, Aspicot en Or
  });
});
