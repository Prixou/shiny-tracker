import { describe, it, expect } from 'vitest';
import { resolveOne, resolveWithSex } from '../../src/services/ai/tools/lookup.js';
import { resolveMethodOptions } from '../../src/services/ai/tools/methodOptions.js';
import { resolveBall, resolveGame, resolveMethod, resolvePlatform, resolveRegion, resolveType, resolveVersion } from '../../src/services/ai/tools/resolve.js';
import { GAMES, GAME_BY_ID } from '../../src/data/games.js';
import { METHOD_BY_ID, gameMethods, methodOptions } from '../../src/data/methods.js';
import { POKE_BALLS, POKEMON_TYPES, REGIONS } from '../../src/data/constants.js';
import { POKEDEX } from '../../src/data/pokedex.js';

describe('assistant : Pokémon nommé', () => {
  it('chaque Pokémon se retrouve par sa clé et par son nom', () => {
    for (const p of POKEDEX) for (const name of [p.key, p.name, p.name.toUpperCase()]) expect(resolveOne(name).key, name).toBe(p.key);
  });

  it.each([
    ['Pikachu mâle', '25'], ['Pikachu ♂', '25'], ['Pikachu femelle', '25-f'], ['Nidoran mâle', '32'], ['Nidoran femelle', '29'], ['Paragruel mâle', '902'],
    ['Gardevoir femelle', '282'], ['male Gardevoir', '282'], ['charizard', '6'], ['#25', '25'], ['Raichu Alola', '26-alola'], ['Méga-Dracaufeu X', 'v-charizard-mega-x']
  ])('« %s »', (name, key) => expect(resolveOne(name).key).toBe(key));

  it.each([
    ['Salarsen Forme Aigüe', '849'], ['shifours style poing final', '892'], ['Nigirigon Forme Courbée', '978'], ['Flabébé Fleur Bleue', 'v-flabebe-blue'],
    ['Flabébé Fleur Rouge', '669'], ['Lougaroc Forme Diurne', '745'], ['Prismillon Motif Floraison', '666'], ['Arceus type Feu', 'v-arceus-fire']
  ])('nom officiel « %s »', (name, key) => expect(resolveOne(name).key).toBe(key));

  it.each([
    ['Pikachu', 'f', '25-f'], ['#25', 'f', '25-f'], ['25-f', 'f', '25-f'], ['25-f', 'm', '25'], ['Pikachu femelle', undefined, '25-f'], ['Pikachu', 'm', '25'],
    ['Nidoran', 'f', '29'], ['Nidoran', 'm', '32'], ['Nidoran mâle', 'm', '32'], ['Gardevoir', 'f', '282'], ['Zarbi', 'f', '201'], ['Farfuret de Hisui', 'f', '215-hisui']
  ])('« %s », sexe %s : la bonne fiche', (name, sex, key) => expect(resolveWithSex(name, sex).p.key).toBe(key));

  it('plusieurs Pokémon possibles : l\'erreur les cite avec leur clé, 6 au plus', () => {
    expect(() => resolveOne('Tauros de Paldea')).toThrow(/Pokémon à préciser : « Tauros de Paldea » peut être 128-paldea-aqua \(.+\), 128-paldea-blaze \(.+\), 128-paldea-combat \(.+\)\./);
    expect(() => resolveOne('Nidoran')).toThrow('29 (Nidoran♀), 32 (Nidoran♂)');
    expect(() => resolveOne('Méga-Dracaufeu')).toThrow('v-charizard-mega-x (Méga-Dracaufeu X), v-charizard-mega-y (Méga-Dracaufeu Y)');
    // La forme de base y a son nom officiel : « Charmilly » seul n'expliquerait pas pourquoi elle convient.
    expect(() => resolveOne('Charmilly Fraise')).toThrow(/peut être 869 \(Charmilly Lait Vanille Fraise en Sucre\), (v-alcremie-[\w-]+ \([^)]+\), ){4}v-alcremie-[\w-]+ \([^)]+\) et \d+ autres\./);
  });

  it('seules ses Méga-Évolutions ou sa Gigamax répondent aussi : c\'est le Pokémon lui-même, sauf si on les nomme', () => {
    for (const [query, key] of [['nigirigon courbé', '978'], ['salarsen aigüe', '849'], ['dracauf', '6']]) expect(resolveOne(query).key, query).toBe(key);
    expect(() => resolveOne('méga dracaufeu')).toThrow(/à préciser.*Méga-Dracaufeu X.*Méga-Dracaufeu Y/);
  });

  it('aucun Pokémon', () => {
    for (const name of ['', 'Digimon', 'Digimon femelle']) expect(() => resolveOne(name), name).toThrow(/Pokémon introuvable/);
  });
});

describe('assistant : noms compris par les outils', () => {
  it('chaque jeu se retrouve par identifiant, nom, abrégé et version', () => {
    for (const g of GAMES) {
      const full = g.name.replace(/\s*\(.*\)$/, '');
      for (const name of [g.id, g.name, full, g.short, `Pokémon ${full}`, full.toUpperCase(), ...full.split(' / ')]) {
        expect(resolveGame(name).id, name).toBe(g.id);
      }
    }
  });

  it.each([
    ['Violet', 'sv'], ['scarlet', 'sv'], ['Pokémon Écarlate et Violet', 'sv'], ['pokemon ecarlate', 'sv'], ['Pokemon Scarlet and Violet', 'sv'],
    ['Pokémon X', 'xy'], ['Legendes Arceus', 'pla'], ['Legends: Arceus', 'pla'], ['Légendes Z-A', 'za'], ['Mega Dimension', 'za'], ['Méga-Dimension', 'za'],
    ['Diamant et Perle', 'dpp'], ['Diamant Étincelant', 'bdsp'], ['Brilliant Diamond', 'bdsp'], ['Pokémon Or HeartGold', 'hgss'], ['Rubis et Saphir', 'rse'],
    ['Let\'s Go Évoli', 'letsgo'], ['lets go', 'letsgo'], ['Ultra Sun', 'usum'], ['Noir et Blanc 2', 'b2w2'], ['Noir 2', 'b2w2'], ['Épée', 'swsh'], ['Sword / Shield', 'swsh'],
    ['Alpha Sapphire', 'oras'], ['Vert Feuille', 'frlg'], ['FireRed', 'frlg'], ['Écarlate/Violet (Switch)', 'sv'], ['Jaune', 'rbj'], ['Pokémon GO', 'pogo']
  ])('jeu « %s »', (name, id) => expect(resolveGame(name).id).toBe(id));

  it.each([
    ['sv', ['Scarlet', 'Violet']], ['bdsp', ['Brilliant Diamond', 'Shining Pearl']], ['swsh', ['Sword', 'Shield']], ['letsgo', ['Let\'s Go Pikachu', 'Let\'s Go Eevee']],
    ['usum', ['Ultra Sun', 'Ultra Moon']], ['sm', ['Sun', 'Moon']], ['oras', ['Omega Ruby', 'Alpha Sapphire']], ['xy', ['Pokémon X', 'Pokémon Y']],
    ['b2w2', ['Black 2', 'White 2']], ['bw', ['Black', 'White']], ['hgss', ['Or HeartGold', 'SoulSilver']], ['dpp', ['Diamond', 'Pearl', 'Platinum']],
    ['rse', ['Ruby', 'Sapphire', 'Emerald']], ['frlg', ['FireRed', 'LeafGreen']], ['gsc', ['Gold', 'Silver', 'Crystal']], ['rbj', ['Red', 'Blue', 'Yellow']]
  ])('versions de %s, en français et en anglais', (id, english) => {
    const { versions } = GAME_BY_ID[id];
    for (const names of [english, versions, versions.map(v => `Pokémon ${v} (console)`)]) {
      expect(names.map(n => [resolveGame(n).id, resolveVersion(n, GAME_BY_ID[id])])).toEqual(versions.map(v => [id, v]));
    }
    for (const name of [id, GAME_BY_ID[id].name, GAME_BY_ID[id].short]) expect(resolveVersion(name, GAME_BY_ID[id]), name).toBeUndefined();
  });

  it('jeu inconnu ou à préciser : les valeurs possibles sont données', () => {
    expect(() => resolveGame('pokemon-z')).toThrow(/Jeu inconnu : « pokemon-z ».*sv \(ÉV\)/);
    expect(() => resolveGame('Switch')).toThrow(/Jeu inconnu/);
    expect(() => resolveGame('')).toThrow(/Jeu inconnu/);
    expect(() => resolveGame('Légendes')).toThrow(/za \(Z-A\).*pla \(LPA\)/);
  });

  it('régions et types, en français, en anglais ou par génération', () => {
    for (const r of REGIONS) for (const name of [r.id, r.name, `région de ${r.name}`, r.name.toUpperCase()]) expect(resolveRegion(name).id, name).toBe(r.id);
    expect(resolveRegion('génération 4').id).toBe('sinnoh');
    expect(resolveRegion('Gen 1').id).toBe('kanto');
    expect(() => resolveRegion('8G')).toThrow(/galar \(Galar\), hisui \(Hisui\)/);
    expect(() => resolveRegion('Atlantide')).toThrow(/Région inconnue.*kanto \(Kanto\)/);

    for (const t of POKEMON_TYPES) for (const name of [t.id, t.name, `Type ${t.name}`]) expect(resolveType(name).id, name).toBe(t.id);
    expect(resolveType('électrique').id).toBe('electric');
    expect(resolveType('psychique').id).toBe('psychic');
    expect(() => resolveType('lumière')).toThrow(/Type inconnu.*fire \(Feu\)/);
  });

  it('méthodes d\'un jeu', () => {
    for (const g of GAMES) for (const m of gameMethods(g.id)) if (m.id !== 'other') for (const name of [m.id, m.name]) expect(resolveMethod(name, g).id, `${g.id} ${name}`).toBe(m.id);
    const xy = GAME_BY_ID.xy;
    expect(resolveMethod('safari_ami', xy).id).toBe('friend_safari');
    expect(resolveMethod('Masuda', xy).id).toBe('masuda');
    expect(resolveMethod('pêche', xy).id).toBe('chain_fishing');
    expect(resolveMethod('radar', xy).id).toBe('radar');
    expect(resolveMethod('soft reset', xy).id).toBe('reset');
    expect(resolveMethod('apparition massive', GAME_BY_ID.pla).id).toBe('pla_mo');
    expect(resolveMethod('SOS', GAME_BY_ID.usum).id).toBe('sos');
    expect(() => resolveMethod('radar', GAME_BY_ID.usum)).toThrow(/n'existe pas dans USUL.*sos \(Appels à l'aide \(SOS\)\)/);
    expect(() => resolveMethod('chasse au trésor', xy)).toThrow(/Méthode inconnue.*friend_safari/);
    expect(() => resolveMethod('sauvage', GAME_BY_ID.rbj)).toThrow(/aucune méthode/i);
  });

  it('réglages d\'une méthode : chacun se retrouve par son libellé, dans tous les jeux', () => {
    for (const g of GAMES) for (const m of gameMethods(g.id)) for (const o of methodOptions(g.id, m.id)) {
      const values = o.type === 'toggle' ? [[true, '']] : o.values.filter(([v]) => v);
      for (const [v, value] of values) for (const name of [o.label, o.short]) {
        const said = `${name} ${value}`.trim();
        expect(resolveMethodOptions([said, said.toLowerCase()], g, m), `${g.id} ${m.id} ${said}`).toEqual({ [o.id]: v });
      }
    }
  });

  it.each([
    ['sv', 'sv_wild', 'sandwich Brillance', { sparkling: 3 }], ['sv', 'sv_wild', 'Brillance niveau 2', { sparkling: 2 }], ['za', 'za_wild', 'donut Brillance', { sparkling: 3 }],
    ['oras', 'reset', 'fossile', { gift: true }], ['usum', 'wormhole', '5000 années-lumière', { distance: 5000 }], ['usum', 'wormhole', 'motif vif', { ring: 4 }],
    ['pla', 'pla_mmo', 'recherche parfaite', { research: 3 }], ['za', 'za_bench', '3 Pokémon par cycle', { spawns: 3 }], ['oras', 'dexnav', 'niveau 200', { level: 200 }]
  ])('réglage, %s %s : « %s »', (game, method, said, opts) => {
    expect(resolveMethodOptions([said], GAME_BY_ID[game], METHOD_BY_ID[method])).toEqual(opts);
  });

  it('réglage dit dans le nom de la méthode ; le nom de la méthode seul n\'en ajoute aucun', () => {
    expect(resolveMethodOptions([], GAME_BY_ID.sv, METHOD_BY_ID.sv_wild, 'apparition massive')).toEqual({ outbreak: true });
    for (const g of GAMES) for (const m of gameMethods(g.id)) for (const said of [m.id, m.name, undefined]) expect(resolveMethodOptions([], g, m, said), `${g.id} ${said}`).toEqual({});
  });

  it('Ball du jeu d\'abord : Légendes Arceus a les siennes', () => {
    const pla = resolveGame('pla');
    const sv = resolveGame('sv');
    for (const b of POKE_BALLS) {
      const hisui = 'hisui' in b;
      const name = b.name.replace(' (Hisui)', '');
      // « Hyper Ball » désigne celle du jeu ; le nom complet, toujours la même.
      for (const said of [name, name.toLowerCase(), name.replace(' ', '')]) expect(resolveBall(said, hisui ? pla : sv).id, said).toBe(b.id);
      if (hisui) for (const said of [b.id, b.name]) expect(resolveBall(said, sv).id, said).toBe(b.id);
    }
    // Pokémon échangé : une Ball absente du jeu reste reconnue.
    expect(resolveBall('Rapide Ball', pla).id).toBe('rapideball');
  });

  it('Balls et consoles', () => {
    for (const b of POKE_BALLS) for (const name of [b.id, b.name, b.name.toLowerCase()]) expect(resolveBall(name).id, name).toBe(b.id);
    expect(resolveBall('hyper').id).toBe('hyperball');
    expect(() => resolveBall('Ball de rêve bleue')).toThrow(/Ball/);
    expect(['Switch', 'Nintendo Switch 2', '3DS', 'New 3DS', '2ds', 'DS', 'DSi', 'gba', 'Game Boy Advance'].map(q => resolvePlatform(q).id)).toEqual(['switch', 'switch', '3ds', '3ds', '3ds', 'ds', 'ds', 'gba', 'gba']);
    expect(() => resolvePlatform('PS5')).toThrow(/Console inconnue.*switch/);
  });
});
