import { describe, it, expect, beforeAll } from 'vitest';
import { conditionName } from '../../scripts/data/conditions.mjs';
import { loadEncounters } from '../../src/services/encounters.js';
import { GAME_BY_ID, isLockedIn } from '../../src/data/games.js';
import { METHOD_BY_ID } from '../../src/data/methods.js';
import { gamesFor, getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { VARIANT_PLACES, WILD_FORM } from '../../src/data/variantPlaces.js';
import { bestOptions, huntOptions } from '../../src/domain/bestOptions.js';
import { localForm, placesOf, versionNames } from '../../src/domain/places.js';
import { whyNoHunt } from '../../src/domain/tips.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const at = (key, game, mode) => (placesOf(data, getPokemon(key))[game] || []).filter(x => !mode || x.mode === mode);
const names = (...where) => [...new Set(at(...where).map(x => x.name))].sort();
/** Versions de chaque ligne, sans doublon (null : toutes). */
const versions = (...where) => [...new Set(at(...where).map(x => versionNames(where[1], x.versions)?.join() ?? null))];
const options = (key, game) => huntOptions(getPokemon(key), data, {}, { all: true }).filter(o => o.game === game);

describe('variantes dont le lieu dépend de la forme', () => {
  it('encounters.json : les formes existent, leurs jeux et leurs lieux aussi, et l\'espèce garde tous les lieux de ses formes', () => {
    expect(Object.keys(data.forms).length).toBeGreaterThan(100);
    for (const [key, games] of Object.entries(data.forms)) {
      const p = getPokemon(key);
      expect(p?.key, key).toBe(key);
      for (const [game, rows] of Object.entries(games)) {
        expect(['bdsp', 'pla', 'sv', 'za'], key).toContain(game);
        const species = new Set((data.encounters[p.baseId] || []).filter(r => data.games[r[0]] === game).map(r => `${r[1]} ${r[2]}`));
        for (const r of rows) expect(species.has(`${r[1]} ${r[2]}`), `${key} ${game} ${data.locations[r[1]]}`).toBe(true);
      }
    }
  });

  it('Vivaldaim et Haydaim : une saison par région de Paldea, les quatre à Unys, le Printemps seulement ensuite', () => {
    const seasons = ['585', 'v-deerling-summer', 'v-deerling-autumn', 'v-deerling-winter'];
    const [all, summer, autumn, winter] = seasons.map(key => names(key, 'sv'));
    expect(winter).toContain('Mont Nappé');
    for (const own of [summer, autumn, winter]) {
      expect(own.length).toBeGreaterThan(3);
      expect(own.length).toBeLessThan(all.length);
      expect(all).toEqual(expect.arrayContaining(own));
    }
    expect(summer).not.toEqual(winter);
    for (const key of seasons) expect(names(key, 'b2w2'), key).toEqual(names('585', 'b2w2'));
    expect(names('585', 'oras').length).toBeGreaterThan(0);
    for (const key of seasons.slice(1)) expect(names(key, 'oras'), key).toEqual([]);
  });

  it('Flabébé, Floette, Pitrouille, Prismillon : chaque forme là où le jeu la met', () => {
    expect(names('v-flabebe-blue', 'xy')).toEqual(['Route 7']); // pas sur la Route 4
    expect(names('v-flabebe-orange', 'xy')).toEqual(['Route 4', 'Route 7']);
    // En renfort seulement : à l'appel d'un autre, jamais la rencontre de départ.
    for (const key of ['v-flabebe-orange', 'v-flabebe-white', 'v-floette-orange', 'v-floette-white']) {
      expect([...new Set(at(key, 'usum').map(x => x.mode))], key).toEqual(['sos-ally']);
      expect(options(key, 'usum').filter(o => o.cfg.method === 'sos'), key).toEqual([expect.objectContaining({ aside: true, note: expect.stringMatching(/à l'appel d'un autre Pokémon/) })]);
      expect(bestOptions(getPokemon(key), data).main.find(o => o.game === 'usum')?.cfg.method, key).toBe('masuda');
    }
    expect(names('v-pumpkaboo-super', 'xy')).toEqual(['Route 16']); // jamais au Safari des Amis
    expect(names('v-pumpkaboo-small', 'za')).toEqual(['Zone sauvage nº 15']);
    expect(names('v-vivillon-garden', 'za')).toEqual(['Extra Illumis']); // Verdure
    for (const key of ['v-vivillon-sun', 'v-vivillon-fancy']) expect(gamesFor(getPokemon(key)).filter(g => g.id === 'za' && options(key, 'za').length), key).toEqual([]);
  });

  it('Épée / Bouclier : les formes rares seulement dans leurs antres', () => {
    expect(names('v-lycanroc-dusk', 'swsh')).toEqual(['Route de l\'Épreuve']);
    expect(at('v-lycanroc-dusk', 'swsh').every(x => x.mode === 'max-raid')).toBe(true);
    expect(versions('v-toxtricity-low-key', 'swsh', 'max-raid')).toEqual(['Bouclier']);
    expect(at('v-alcremie-ruby-cream-love-sweet', 'swsh')).toEqual([]); // seulement par l'évolution de Crèmy
    expect(names('v-sinistea-antique', 'swsh')).toEqual(['Cimetière Ancien', 'Forêt de Lumirinth', 'Lac Poké Ball', 'Repos du Géant']);
  });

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
    expect(names(white, 'pla')).toContain('Côte Lazuli');
    for (const game of ['bw', 'b2w2', 'xy', 'usum', 'swsh']) expect(options(white, game), game).toEqual([]);
  });

  it('jeu qui n\'a pas la forme de base : sa fiche n\'y donne ni lieu ni chasse, et dit laquelle on y rencontre', () => {
    for (const [key, games] of Object.entries(WILD_FORM)) for (const [game, local] of Object.entries(games)) {
      const label = `${getPokemon(key).name} ${game}`;
      expect(at(key, game), label).toEqual([]);
      expect(options(key, game).filter(o => !METHOD_BY_ID[o.cfg.method].eggs), label).toEqual([]);
      expect(localForm(getPokemon(key), game)?.key, label).toBe(local);
      expect(at(local, game).length, label).toBeGreaterThan(0);
      expect(gamesFor(getPokemon(key)).map(g => g.id), label).toContain(game); // elle reste dans le Pokédex de ce jeu
    }
    // L'œuf y donne la forme de sa mère : il faut un parent de la bonne forme, pour l'espèce, sa pré-évolution et ses évolutions.
    for (const [key, game] of [['423', 'sm'], ['422', 'sm'], ['422', 'swsh'], ['423', 'swsh'], ['670', 'usum'], ['671', 'usum']]) {
      const eggs = options(key, game).filter(o => METHOD_BY_ID[o.cfg.method].eggs);
      expect(eggs, `${key} ${game}`).toEqual([expect.objectContaining({ note: expect.stringContaining('Prends un parent de cette forme.') })]);
    }
    // De même là où seule la forme régionale existe ; ailleurs, et pour une autre forme, rien à dire.
    expect([['58', 'pla'], ['37', 'usum'], ['58', 'sv'], ['550', 'sv'], ['999', 'pla'], ['v-basculin-blue-striped', 'pla'], ['58-hisui', 'pla']]
      .map(([key, game]) => localForm(getPokemon(key), game)?.key ?? null)).toEqual(['58-hisui', '37-alola', null, null, null, null, null]);
  });

  it('aucune ligne en double : deux lignes du jeu qui reviennent au même pour une forme n\'en font qu\'une', () => {
    const twice = POKEDEX.flatMap(p => Object.entries(placesOf(data, p)).flatMap(([game, places]) => {
      const rows = places.map(x => JSON.stringify(x));
      return rows.filter((row, i) => rows.indexOf(row) !== i).map(row => `${p.name} ${game} ${row}`);
    }));
    expect(twice).toEqual([]);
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

  it('formes distribuées ou offertes : ni les lieux de leur espèce, ni les jeux où elles n\'existent pas', () => {
    const games = key => gamesFor(getPokemon(key)).map(g => g.id);
    for (const key of ['v-pichu-spiky-eared', 'v-greninja-battle-bond', 'v-vivillon-poke-ball', 'v-floette-eternal', 'v-magearna-original', 'v-ursaluna-bloodmoon']) {
      expect(Object.keys(placesOf(data, getPokemon(key))), key).toEqual([]);
      expect(games(key).length, key).toBeGreaterThan(0);
    }
    expect(games('v-pichu-spiky-eared')).toEqual(['hgss']);
    expect(games('v-ursaluna-bloodmoon')).toEqual(['sv']);
    expect(games('v-floette-eternal')).toEqual(['za', 'champions']);
    expect(games('v-gimmighoul-roaming')).toEqual(['sv']); // dans Z-A, seulement la Forme Coffre
    // Zarbi : 26 lettres en 2G, les deux signes viennent ensuite.
    const signs = ['v-unown-exclamation', 'v-unown-question'];
    expect([...signs, 'v-unown-b'].map(key => [games(key).includes('gsc'), at(key, 'gsc').length > 0])).toEqual([[false, false], [false, false], [true, true]]);
    // Une carte postale de Pokémon GO donne tous les motifs, sauf Poké Ball.
    expect(at('v-vivillon-icy-snow', 'sv').length).toBeGreaterThan(0);
  });

  it('un jeu annoncé, mais aucune chasse nulle part : la fiche dit toujours pourquoi', () => {
    const silent = POKEDEX.filter(p => p.variantKind !== 'mega' && p.variantKind !== 'gmax').filter(p => {
      const { main, others, extra } = bestOptions(p, data);
      return ![...main, ...others, ...extra].length && gamesFor(p).some(g => g.id !== 'go' && !isLockedIn(p, g.id)) && !whyNoHunt(p, data);
    });
    expect(silent.map(p => p.name)).toEqual([]);
  });

  it('la table ne cite que des Pokémon, des jeux, des versions, des lieux et des moments que l\'app connaît', () => {
    const seasons = ['spring', 'summer', 'autumn', 'winter'].map(x => `season-${x}`);
    const moments = ['', ...data.conditions, ...seasons.map(x => conditionName([x], seasons))];
    for (const [key, games] of Object.entries(VARIANT_PLACES)) {
      const { baseId, key: same } = getPokemon(key);
      expect(same).toBe(key);
      for (const [game, rule] of Object.entries(games)) {
        const rows = data.encounters[baseId].filter(r => data.games[r[0]] === game);
        // Aucun lieu dans ce jeu : la règle dit que la forme n'y existe pas, ou qu'elle n'a pas les raids de son espèce.
        if (!rows.length) expect(rule === null || (game === 'sv' && data.svRaids[baseId] && rule.only.length === 0), `${key} ${game}`).toBeTruthy();
        if (rule) expect(data.forms[key]?.[game], `${key} ${game} : règle inutile, ses lieux sont dans encounters.json`).toBeUndefined();
        const known = rows.map(r => data.locations[r[1]]);
        const { only = [], except = [], exceptModes = [], both = [], version = {}, chance = 0, when = '' } = rule || {};
        const byPlace = [exceptModes, chance].filter(x => typeof x === 'object' && !Array.isArray(x)).flatMap(Object.keys);
        expect([...only, ...except, ...both, ...byPlace].filter(name => !known.includes(name)), `${key} ${game}`).toEqual([]);
        const never = Array.isArray(exceptModes) ? exceptModes : Object.values(exceptModes).flat();
        expect(never.filter(mode => !rows.some(r => data.methods[r[2]] === mode)), `${key} ${game}`).toEqual([]);
        expect(moments, `${key} ${game}`).toContain(when);
        const ranks = typeof version === 'number' ? [version] : Object.values(version);
        for (const rank of ranks) expect(GAME_BY_ID[game].versions[rank], `${key} ${game}`).toBeTruthy();
      }
    }
  });
});
