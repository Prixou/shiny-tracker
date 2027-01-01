// Part des shiny qui conviennent (genre, évolution fixée d'avance) : dite partout où un taux s'affiche.
import { describe, it, expect } from 'vitest';
import data from '../../src/data/encounters.json';
import { getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { huntOptions } from '../../src/domain/bestOptions.js';
import { shareNotes, shareText } from '../../src/domain/shares.js';

const notes = (key, game, method) => shareNotes(getPokemon(key), { game, method });

describe('part des shiny qui conviennent', () => {
  it('en quelques mots, sur la ligne d\'une option', () => {
    expect([shareText(100), shareText(4), shareText(8 / 7), shareText(100 / 30), shareText(100 / 60), shareText(1), shareText(undefined)])
      .toEqual(['un shiny sur 100 convient', 'un shiny sur 4 convient', '7 shiny sur 8 conviennent', '30\u00a0% des shiny conviennent', '60\u00a0% des shiny conviennent', '', '']);
  });

  it('une phrase par raison : évolution fixée d\'avance (par l\'œuf seulement), puis genre', () => {
    const three = ['Un Compagnol sur 100 seulement devient une Famille de Trois\u00a0: c\'est fixé d\'avance.'];
    expect(notes('v-maushold-family-of-three', 'sv', 'masuda')).toEqual(three);
    expect(notes('v-maushold-family-of-three', 'sv', 'egg')).toEqual(three);
    expect(notes('v-maushold-family-of-three', 'sv', 'raid')).toEqual([]); // c'est elle qu'on affronte
    expect(notes('v-dudunsparce-three-segment', 'sv', 'masuda')).toEqual([expect.stringMatching(/^Un Insolourdo sur 100 /)]);
    expect(notes('416', 'bdsp', 'masuda')).toEqual(['Seule une femelle évolue (1 sur 8).']);
    expect(notes('267-f', 'bdsp', 'masuda')).toEqual([expect.stringMatching(/^Un Chenipotte sur 2 devient Armulys/), 'Un shiny sur 2 est une femelle.']);
    expect(notes('133-f', 'sv', 'sv_wild')).toEqual(['Un shiny sur 8 est une femelle.']);
    expect(notes('668-f', 'sv', 'sv_wild')).toEqual(['7 shiny sur 8 sont des femelles.']);
    // Lettre d'un Zarbi, couleur d'un Météno : tirées au hasard à la rencontre.
    expect([notes('v-unown-b', 'pla', 'pla_wild'), notes('v-unown-c', 'frlg', 'wild'), notes('v-unown-d', 'frlg', 'wild'), notes('v-minior-blue', 'sm', 'wild')])
      .toEqual([['Un shiny sur 28 a cette forme.'], ['Un shiny sur 2 a cette forme.'], ['30\u00a0% des shiny ont cette forme.'], ['Un shiny sur 7 a cette forme.']]);
    // Jamais shiny dans ce jeu (un shiny de 2G y est toujours mâle pour ces espèces) : rien à partager.
    for (const key of ['133-f', '3-f', '154-f']) expect(notes(key, 'gsc', 'wild'), key).toEqual([]);
    expect(notes('25-f', 'gsc', 'wild')).toEqual(['Un shiny sur 2 est une femelle.']);
    // Genre imposé, condition sans effet sur la chance, Pokémon ordinaire, capture d'un Pokémon inconnu.
    for (const args of [['876-f', 'swsh', 'wild'], ['v-toxtricity-low-key', 'swsh', 'masuda'], ['925', 'sv', 'masuda'], ['rien', 'sv', 'masuda']]) expect(notes(...args), args.join()).toEqual([]);
  });

  it('chaque option qui compte une part a sa phrase, et aucune autre, pour tous les Pokémon', () => {
    const wrong = POKEDEX.flatMap(p => huntOptions(p, data, {}, { all: true })
      .filter(o => (o.share || 1) > 1 !== shareNotes(p, o.cfg).length > 0).map(o => `${p.name} ${o.game}/${o.cfg.method} ${o.share}`));
    expect(wrong).toEqual([]);
  });
});
