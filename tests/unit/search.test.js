import { describe, it, expect } from 'vitest';
import { closestNames, pokemonSearch, searchPokemon } from '../../src/domain/search.js';
import { filterPokedex, DEFAULT_FILTERS } from '../../src/domain/dexFilter.js';
import { journalEntries, journalList } from '../../src/domain/journal.js';
import { createCatch } from '../../src/domain/catch.js';
import { BASE_FORMS, FORM_WORDS, fullName } from '../../src/data/formNames.js';
import { getPokemon, MAIN_DEX, POKEDEX } from '../../src/data/pokedex.js';

const names = (query, dex = POKEDEX) => dex.filter(p => pokemonSearch(query)(p)).map(p => p.name);

describe('recherche d\'un Pokémon', () => {
  it.each([
    ['roue de fer', 'Roue-de-Fer'], ['ho oh', 'Ho-Oh'], ['hooh', 'Ho-Oh'], ['porygon z', 'Porygon-Z'], ['type 0', 'Type:0'],
    ['m mime', 'M. Mime'], ['wo chien', 'Chongjian'], ['goupix alola', 'Goupix d\'Alola'], ['goupix de alola', 'Goupix d\'Alola'],
    ['mega dracaufeu', 'Méga-Dracaufeu X'], ['dracaufeu mega', 'Méga-Dracaufeu Y'], ['tauros aquatique', 'Tauros de Paldea (Aquatique)'],
    ['alolan raichu', 'Raichu d\'Alola'], ['raichu alolan', 'Raichu d\'Alola'], ['galarian ponyta', 'Ponyta de Galar'],
    ['hisuian zorua', 'Zorua de Hisui'], ['paldean wooper', 'Axoloto de Paldea'],
    ['gigamax pikachu', 'Pikachu Gigamax'], ['gigantamax pikachu', 'Pikachu Gigamax'], ['pikachu gmax', 'Pikachu Gigamax'],
    ['pikachu femelle', 'Pikachu ♀'], ['nidoran femelle', 'Nidoran♀'], ['nidoran male', 'Nidoran♂'], ['pikachu ♂', 'Pikachu']
  ])('« %s » trouve %s', (query, name) => {
    expect(names(query)).toContain(name);
  });

  it('chaque mot compte : rien d\'autre que ce qui est demandé', () => {
    expect(names('goupix alola')).toEqual(['Goupix d\'Alola']);
    expect(names('raichu alolan')).toEqual(['Raichu d\'Alola']);
    expect(names('ho oh')).toEqual(['Ho-Oh']);
    expect(names('type 0')).toEqual(['Type:0']);
    expect(names('mega dracaufeu')).toEqual(['Méga-Dracaufeu X', 'Méga-Dracaufeu Y']);
    // Une lettre seule doit commencer un mot, sinon « a » serait trouvé dans « Zarbi ».
    expect(names('zarbi b')).toEqual(['Zarbi B']);
    expect(names('dracaufeu fer')).toEqual([]);
  });

  it('la forme de base répond aussi au nom de sa forme, qu\'elle n\'affiche pas', () => {
    expect(names('zarbi a')).toEqual(['Zarbi']);
    expect(names('flabébé rouge')).toEqual(['Flabébé']);
    expect(names('vivaldaim printemps')).toEqual(['Vivaldaim']);
    expect(names('flabébé jaune')).toEqual(['Flabébé Jaune']);
    expect(filterPokedex({ filters: DEFAULT_FILTERS, query: 'zarbi a', shinies: {}, catchesByKey: {}, wishlist: {}, lists: [] }).map(p => p.name)).toEqual(['Zarbi']);
  });

  it('nom officiel tapé lettre par lettre : la fiche ne disparaît jamais en route', () => {
    const lost = [];
    /** @type {Array<[string, string]>} */
    const typed = [
      ...Object.keys(BASE_FORMS).map(key => /** @type {[string, string]} */ ([fullName(getPokemon(key)), key])),
      ['Dialga Forme Originelle', 'v-dialga-origin'], ['Palkia Forme Originelle', 'v-palkia-origin'], ['Giratina Forme Originelle', 'v-giratina-origin'],
      ['Genesect Module Aqua', 'v-genesect-douse'], ['Arceus Type : Feu', 'v-arceus-fire'], ['Couafarel Coupe Cœur', 'v-furfrou-heart'],
      ['Deoxys Forme Attaque', 'v-deoxys-attack'], ['Bargantua Motif Bleu', 'v-basculin-blue-striped'], ['Sancoki Mer Orient', 'v-gastrodon-east'],
      ['Pitrouille Taille Maxi', 'v-pumpkaboo-large'], ['Keldeo Aspect Décidé', 'v-keldeo-resolute']
    ];
    for (const [official, key] of typed) {
      const p = getPokemon(key), species = getPokemon(String(p.baseId)).name;
      if (p.id === 201 || !official.startsWith(species)) continue; // Zarbi : une lettre dit laquelle ; « Forme de Motisma » commence autrement
      for (let n = species.length; n <= official.length; n++) if (!names(official.slice(0, n)).includes(p.name)) lost.push(official.slice(0, n));
    }
    expect(lost).toEqual([]);
    expect(names('deoxys fo')).toEqual(['Deoxys', 'Deoxys Attaque', 'Deoxys Défense', 'Deoxys Vitesse']);
    // « f » ne veut dire « forme » que si l'espèce a un nom officiel qui commence ainsi : ni Évoli, ni Zarbi, ni Charmilly.
    expect(['évoli f', 'pikachu f', 'zarbi f'].map(q => names(q))).toEqual([['Évoli ♀'], ['Pikachu ♀'], ['Zarbi F']]);
    expect(names('charmilly f').filter(n => !/Charmilly$|Fleur|Fraise/.test(n))).toEqual([]);
  });

  it('« Goupix Forme d\'Alola » et « Dracaufeu Forme Gigamax », tapés lettre par lettre : la fiche ne disparaît pas en route', () => {
    for (const p of POKEDEX.filter(x => x.isForm || x.variantKind === 'gmax')) {
      const base = getPokemon(String(p.baseId)).name;
      // Une seule lettre ne suffit pas pour Gigamax : « évoli f » est la femelle.
      for (const word of p.isForm ? ['f', 'fo', 'for', 'form', 'forme'] : ['fo', 'for', 'form', 'forme']) expect(names(`${base} ${word}`), `${base} ${word}`).toContain(p.name);
    }
  });

  it('nom officiel d\'une forme, tel que le jeu l\'écrit : la bonne fiche, et elle seule', () => {
    for (const [query, name] of [
      ['Flabébé Fleur Bleue', 'Flabébé Bleu'], ['flabebe fleur rouge', 'Flabébé'], ['Lougaroc Forme Diurne', 'Lougaroc'], ['lougaroc forme nocturne', 'Lougaroc Forme Nocturne'],
      ['Prismillon Motif Floraison', 'Prismillon'], ['prismillon motif archipel', 'Prismillon Archipel'], ['Charmilly Lait Vanille Fraise en Sucre', 'Charmilly'],
      ['Motisma Forme Chaleur', 'Motisma Chaleur'], ['Giratina Forme Originelle', 'Giratina Originel'], ['Tauros Race Combative', 'Tauros de Paldea (Combative)'],
      ['Couafarel Coupe Cœur', 'Couafarel Cœur'], ['Deusolourdo Forme Double', 'Deusolourdo'], ['Famignol Famille de Quatre', 'Famignol'], ['Arceus type feu', 'Arceus Feu']
    ]) expect(names(query), query).toEqual([name]);
  });

  it('« forme », « motif » ou « fleur » ne comptent que si un autre mot, en entier, désigne déjà le Pokémon', () => {
    expect(names('lougaroc forme')).toEqual(['Lougaroc', 'Lougaroc Forme Crépusculaire', 'Lougaroc Forme Nocturne']);
    expect(names('prismillon motif')).toHaveLength(20);
    for (const query of ['motif', 'forme chaleureuse', 'pikachu motif', 'dracaufeu fleur', 'flabé fleur']) expect(names(query), query).toEqual([]);
    expect(names('fleur')).not.toContain('Flabébé');
    // Charmilly : le « Lait » est la crème, pas un mot commun à toutes ses formes.
    expect(names('charmilly lait baie').every(name => /Lait .* Baie/.test(name))).toBe(true);
    expect(names('charmilly lait')).toContain('Charmilly');
    expect(names('forme').every(name => /forme/i.test(name))).toBe(true);
  });

  it('mot de la forme de base, que sa fiche n\'affiche pas : il se tape depuis son début', () => {
    expect(names('printe')).toEqual(['Vivaldaim', 'Haydaim']);
    expect(names('tem')).not.toContain('Vivaldaim'); // « printemps »
    expect(names('trèf').every(name => /Trèfle/.test(name))).toBe(true); // et non Théffroi, « Contrefaçon »
  });

  it('table des noms officiels : des fiches d\'espèce, et jamais le nom d\'une autre fiche', () => {
    const named = new Map(POKEDEX.map(p => [p.name, p.key]));
    const bases = Object.keys(BASE_FORMS).map(key => getPokemon(key));
    expect(bases.filter(p => !p || p.isVariant)).toEqual([]);
    // Une forme prise en combat n'a pas de fiche : son nom ne ferait que du bruit (« vert » trouverait Ceriflor, Temps Couvert).
    expect(bases.filter(p => !POKEDEX.some(x => x.variantKind === 'form' && x.baseId === p.baseId)).map(p => p.name)).toEqual([]);
    // Zygarde Forme 50 % a deux fiches, une par talent.
    expect(bases.map(fullName).filter(name => named.has(name))).toEqual(['Zygarde Forme 50\u00a0%']);
    expect(['720', '849', 'v-flabebe-blue', '25'].map(key => fullName(getPokemon(key)))).toEqual(['Hoopa Enchaîné', 'Salarsen Forme Aigüe', 'Flabébé Bleu', 'Pikachu']);
    for (const key of Object.keys(FORM_WORDS)) expect(POKEDEX.filter(p => p.baseId === Number(key)).length, key).toBeGreaterThan(1);
  });

  it('« mâle » ne trouve jamais une femelle ; la fiche de base est celle du mâle quand la femelle a la sienne', () => {
    expect(names('nidoran mâle')).toEqual(['Nidoran♂']);
    expect(names('pikachu mâle')).toEqual(['Pikachu']);
    expect(names('Paragruel male')).toEqual(['Paragruel']);
    expect(names('mâle').filter(n => /♀/.test(n))).toEqual([]);
  });

  it('un mot à la fois, comme avant : le texte peut être au milieu du nom', () => {
    expect(names('chu', MAIN_DEX)).toEqual(expect.arrayContaining(['Pikachu', 'Raichu', 'Pichu']));
    expect(names('  ÉVOLI ', MAIN_DEX)).toEqual(['Évoli']);
    expect(names('')).toHaveLength(POKEDEX.length);
    expect(names(undefined)).toHaveLength(POKEDEX.length);
    expect(names('#')).toHaveLength(POKEDEX.length);
  });

  it('numéro : « #25 », « n° 25 » et « 0025 » donnent le n° 25, « 25 » donne aussi 125 et 250', () => {
    for (const query of ['#25', '# 25', 'n°25', 'N° 25', '0025', '025', '#0025']) expect(names(query, MAIN_DEX), query).toEqual(['Pikachu']);
    expect(names('25', MAIN_DEX).slice(0, 2)).toEqual(['Pikachu', 'Élektek']);
    expect(names('raichu #26', MAIN_DEX)).toEqual(['Raichu', 'Raichu d\'Alola']);
    expect(names('pikachu #26', MAIN_DEX)).toEqual([]);
    // Zéros en cours de frappe (« 0025 ») : pas encore un numéro.
    expect(names('00', MAIN_DEX)).toContain('Voltorbe');
  });
});

describe('résultats du choix d\'un Pokémon', () => {
  const first = query => searchPokemon(POKEDEX, query).map(p => p.name);
  it('le nom exact, puis les noms qui commencent ainsi, puis les autres', () => {
    expect(first('mew').slice(0, 2)).toEqual(['Mew', 'Mewtwo']);
    expect(first('dracaufeu')).toEqual(['Dracaufeu', 'Dracaufeu Gigamax', 'Méga-Dracaufeu X', 'Méga-Dracaufeu Y']);
    expect(first('charizard')[0]).toBe('Dracaufeu');
    expect(first('#25')[0]).toBe('Pikachu');
    expect(first('0025')[0]).toBe('Pikachu');
  });

  it('nom officiel de la forme de base : elle d\'abord, sans déplacer le nom exact d\'une autre fiche', () => {
    expect(first('salarsen forme aigüe')).toEqual(['Salarsen', 'Salarsen Forme Aigüe Gigamax']);
    expect(first('nigirigon forme courbée')).toEqual(['Nigirigon', 'Méga-Nigirigon Forme Courbée']);
    for (const p of POKEDEX.filter(x => !/[!?]$/.test(x.name))) expect(searchPokemon(POKEDEX, p.name)[0].name, p.key).toBe(p.name);
  });

  it('un mot seul : les fiches qui l\'affichent, avant une forme de base qui ne le dit pas', () => {
    expect(first('rouge').slice(0, 4)).toEqual(['Météno Noyau Rouge', 'Bargantua', 'Passerouge', 'Flabébé']);
    expect(first('plante')).toEqual(['Arceus Plante', 'Silvallié Plante', 'Cheniti', 'Cheniselle']);
  });

  it('chaque mot en entier, avant un nom qui n\'en contient qu\'un morceau', () => {
    expect(first('méganium méga')).toEqual(['Méga-Méganium', 'Méganium', 'Méganium ♀']); // « méga » est aussi dans « Méganium »
    expect(first('alola goupix')[0]).toBe('Goupix d\'Alola');
    expect(first('female unfezant')[0]).toBe('Déflaisan ♀');
  });
});

describe('nom mal écrit', () => {
  const close = query => closestNames(POKEDEX, query).map(p => p.name);
  it('les plus proches à deux lettres près, en français ou en anglais, une fois par espèce', () => {
    expect(close('pikatchu')).toEqual(['Pikachu']);
    expect(close('dracofeu')).toEqual(['Dracaufeu']);
    expect(close('charizrd')).toEqual(['Dracaufeu']);
    expect(close('Méga-Dracofeu X')).toEqual(['Méga-Dracaufeu X']);
    expect(close('salamence')).toEqual(['Drattak', 'Salamèche']);
    expect(close('nidorant')).toEqual(['Nidoran♀', 'Nidoran♂', 'Nidorina']);
  });

  it('nom court : une seule lettre ; rien ne ressemble : aucun', () => {
    expect(close('meu')).toEqual(['Mew']);
    for (const query of ['', 'ab', 'pika', 'digimon', '1200']) expect(close(query), query).toEqual([]);
  });
});

describe('la même recherche partout', () => {
  const dex = query => filterPokedex({ filters: DEFAULT_FILTERS, query, shinies: {}, catchesByKey: {}, wishlist: {}, lists: [] }).map(p => p.name);
  const entries = journalEntries([
    createCatch('37-alola', { nickname: 'Flocon', notes: 'œuf trouvé à la pension' }),
    createCatch('v-charizard-mega-x', { notes: 'boîte 25' }),
    createCatch('25', { nickname: 'Éclair' }),
    createCatch('125', {})
  ]);
  const journal = query => journalList(entries, { query }).map(e => e.p.name);

  it('Pokédex', () => {
    expect(dex('goupix alola')).toEqual(['Goupix d\'Alola']);
    expect(dex('alolan raichu')).toEqual(['Raichu d\'Alola']);
    expect(dex('#25')).toEqual(['Pikachu']);
  });

  it('Journal : nom, numéro, surnom et notes, dans n\'importe quel ordre', () => {
    expect(journal('goupix alola')).toEqual(['Goupix d\'Alola']);
    expect(journal('dracaufeu mega')).toEqual(['Méga-Dracaufeu X']);
    expect(journal('#25')).toEqual(['Pikachu']);
    expect(journal('0025')).toEqual(['Pikachu']);
    expect(journal('flocon')).toEqual(['Goupix d\'Alola']);
    expect(journal('pension goupix')).toEqual(['Goupix d\'Alola']);
    expect(journal('oeuf')).toEqual(['Goupix d\'Alola']);
    expect(journal('eclair')).toEqual(['Pikachu']);
    expect(journal('boite 25')).toEqual(['Méga-Dracaufeu X']);
  });
});
