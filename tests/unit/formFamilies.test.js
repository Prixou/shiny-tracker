import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { BASE_FORMS } from '../../src/data/formNames.js';
import { isLockedIn } from '../../src/data/games.js';
import { getPokemon, isAvailableIn, POKEDEX } from '../../src/data/pokedex.js';
import { bestOptions, huntOptions } from '../../src/domain/bestOptions.js';
import { createCatch, groupByKey } from '../../src/domain/catch.js';
import { ancestorsOf, eggOf, evolutionsOf } from '../../src/domain/family.js';
import { spareFor } from '../../src/domain/spares.js';
import { formCaution, whyNoHunt } from '../../src/domain/tips.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const get = getPokemon;
const before = key => ancestorsOf(get(key)).map(p => p.key);
const after = key => evolutionsOf(get(key)).map(p => p.key);
/** Toutes les options d'un jeu, évolutions comprises. */
const ways = (key, game) => bestOptions(get(key), data).main.filter(o => o.game === game).flatMap(o => [o, ...o.more]);
const raid = key => huntOptions(get(key), data, {}, { all: true }).find(o => o.game === 'sv' && o.cfg.method === 'raid');
const masuda = (key, game) => huntOptions(get(key), data).find(o => o.game === game && o.cfg.method === 'masuda');

describe('formes : lignée et évolutions', () => {
  it('une forme vient de la même forme, et la donne', () => {
    expect(before('v-sawsbuck-winter')).toEqual(['v-deerling-winter']);
    expect(after('v-deerling-winter')).toEqual(['v-sawsbuck-winter']);
    expect(before('v-florges-blue')).toEqual(['v-floette-blue', 'v-flabebe-blue']);
    expect(before('v-gourgeist-small')).toEqual(['v-pumpkaboo-small']);
    expect(before('v-lycanroc-dusk')).toEqual(['v-rockruff-own-tempo']);
    expect(before('v-sinistcha-masterpiece')).toEqual(['v-poltchageist-artisan']);
    // Sans la même forme avant elle : la pré-évolution ordinaire.
    expect(before('v-alcremie-ruby-cream-love-sweet')).toEqual(['868']);
    expect(before('v-lycanroc-midnight')).toEqual(['744']);
    // L'espèce, elle, suit toujours l'espèce.
    expect(before('671')).toEqual(['670', '669']);
  });

  it('aller et retour : chaque évolution cite le Pokémon, ou son espèce, comme pré-évolution', () => {
    for (const p of POKEDEX) for (const e of evolutionsOf(p)) expect(before(e.key).some(key => [p.key, String(p.baseId)].includes(key)), `${p.key} > ${e.key}`).toBe(true);
  });

  it('chaque forme et chaque femelle née d\'une évolution est proposée par « Il a évolué »', () => {
    const offered = new Set(POKEDEX.flatMap(p => evolutionsOf(p).map(e => e.key)));
    const evolved = POKEDEX.filter(p => !['mega', 'gmax'].includes(p.variantKind) && ancestorsOf(p).length);
    expect(evolved.filter(p => !offered.has(p.key)).map(p => p.key).filter(key => !key.startsWith('v-silvally-')).sort()) // ses Mémoires le changent ensuite
      .toEqual(['v-floette-eternal', 'v-greninja-battle-bond', 'v-ursaluna-bloodmoon', 'v-vivillon-poke-ball']); // à part, jamais shiny
    expect(after('665')).toHaveLength(19); // les motifs de Prismillon
    expect(after('868')).toHaveLength(63); // les crèmes et les sucres de Charmilly
    expect(after('744')).toEqual(['745', 'v-lycanroc-midnight']);
    expect(after('891')).toEqual(['892', 'v-urshifu-rapid-strike']);
  });

  it('une forme garde aussi les évolutions qui n\'ont pas la sienne', () => {
    expect(after('v-burmy-sandy')).toEqual(['v-wormadam-sandy', '414']); // un mâle devient Papilord
    expect(after('v-gimmighoul-roaming')).toEqual(['1000']);
    expect(after('v-rockruff-own-tempo')).toEqual(['v-lycanroc-dusk']);
    for (const key of ['v-basculin-blue-striped', 'v-pichu-spiky-eared', 'v-floette-eternal', 'v-eevee-gmax']) expect(after(key), key).toEqual([]);
  });

  it('seule l\'évolution distingue la femelle : les deux au choix, sauf genre connu', () => {
    const copy = (key, gender) => evolutionsOf(get(key), gender).map(p => p.key);
    expect(after('2')).toEqual(['3', '3-f']);
    expect([copy('2', 'm'), copy('2', 'f')]).toEqual([['3'], ['3-f']]);
    expect([copy('25', ''), copy('25', 'f'), copy('25-f', '')]).toEqual([['26', '26-alola'], ['26-f', '26-alola'], ['26-f', '26-alola']]);
    // Plusieurs formes au choix : celle de l'espèce a un nom à elle (« Prismillon Motif Floraison »).
    const unnamed = POKEDEX.flatMap(p => evolutionsOf(p).filter((q, i, all) => !q.isVariant && !BASE_FORMS[q.key] && all.some(x => x.variantKind === 'form' && x.baseId === q.baseId)));
    expect(unnamed.map(q => q.name)).toEqual([]);
    // Évolution réservée à un genre : Papilord pour un mâle quelle que soit sa cape, rien pour un Apitrini mâle.
    expect(['412', 'v-burmy-sandy', 'v-burmy-trash'].map(key => [copy(key, 'm'), copy(key, 'f')]))
      .toEqual([[['414'], ['413']], [['414'], ['v-wormadam-sandy']], [['414'], ['v-wormadam-trash']]]);
    expect([copy('415', 'm'), copy('415', 'f'), copy('281', 'm'), copy('281', 'f'), copy('361', 'm'), copy('757', 'm')])
      .toEqual([[], ['416'], ['282', '475'], ['282'], ['362'], []]);
  });

  it('Lougaroc : le moment de l\'évolution, et la bonne version en 7e génération', () => {
    expect(masuda('745', 'sv').note).toMatch(/que le jour.: la nuit, il prend la Forme Nocturne\.$/);
    expect(masuda('745', 'usum').note).toMatch(/que le jour, dans Soleil ou Ultra-Soleil\.$/);
    expect(['swsh', 'usum'].map(game => masuda('v-lycanroc-dusk', game).note)).toEqual(Array(2).fill(expect.stringMatching(/évoluer\. Rocabot Tempo Perso n'évolue qu'au crépuscule\. Prends un parent/)));
    expect(masuda('v-lycanroc-midnight', 'swsh').note).toMatch(/que la nuit.: le jour, il prend la Forme Diurne\.$/);
    expect(masuda('v-lycanroc-midnight', 'usum').note).toMatch(/que la nuit, dans Lune ou Ultra-Lune\.$/);
  });

  it('Paragruel : le Bargantua à Motif Blanc de Septentria évolue dans Écarlate / Violet, pas ceux de Paldea', () => {
    const [first] = ways('902', 'sv');
    expect(first).toMatchObject({ via: 'v-basculin-white-striped', note: expect.stringContaining('Motif Blanc') });
    expect(first.locations.sort()).toEqual(['Forêt Ternelle', 'Terres Vierges de Septentria']);
    expect(after('v-basculin-white-striped')).toEqual(['902', '902-f']);
    const two = (key, game) => groupByKey([createCatch(key, { game }), createCatch(key, { game })]);
    expect(spareFor(get('902'), two('v-basculin-white-striped', 'sv'))?.from.key).toBe('v-basculin-white-striped');
    expect(spareFor(get('902'), two('v-basculin-blue-striped', 'sv'))).toBeNull();
  });

  it('formes tirées au hasard à l\'évolution : un individu sur cent, et l\'option le compte', () => {
    for (const key of ['v-dudunsparce-three-segment', 'v-maushold-family-of-three']) {
      expect(masuda(key, 'sv'), key).toMatchObject({ share: 100, note: expect.stringContaining('sur 100 seulement') });
    }
    expect(masuda('982', 'sv').share).toBeUndefined(); // la fiche de l'espèce accepte les deux formes
    // La Famille de Trois se trouve aussi en raid, déjà évoluée ; la Forme Triple, non.
    expect(ways('v-maushold-family-of-three', 'sv')[0]).toMatchObject({ cfg: { method: 'raid' } });
    expect(raid('v-dudunsparce-three-segment')).toBeUndefined();
  });
});

describe('formes : raids, œufs et conditions', () => {
  it('Écarlate / Violet : chaque forme a ses raids, dans sa version, ou aucun', () => {
    for (const key of ['678', '902', 'v-gastrodon-east']) expect(raid(key), key).toMatchObject({ versions: ['Écarlate'] });
    for (const key of ['678-f', '902-f', 'v-shellos-east', 'v-toxtricity-low-key']) expect(raid(key), key).toMatchObject({ versions: ['Violet'] });
    expect(raid('423').versions).toBeUndefined(); // l'espèce : toutes ses formes, donc les deux versions
    for (const key of ['v-deerling-winter', 'v-alcremie-ruby-cream-love-sweet']) expect(raid(key), key).toBeUndefined();
  });

  it('œufs : jamais une forme authentique, et seulement le Motif Fantaisie en Écarlate / Violet', () => {
    for (const key of ['v-sinistea-antique', 'v-polteageist-antique']) for (const game of ['swsh', 'sv']) expect(eggOf(get(key), game), key).toBeNull();
    expect(eggOf(get('854'), 'swsh')?.key).toBe('854');
    expect(eggOf(get('v-vivillon-fancy'), 'sv')?.key).toBe('664');
    expect(eggOf(get('v-vivillon-sun'), 'sv')).toBeNull();
    expect(eggOf(get('v-vivillon-sun'), 'usum')?.key).toBe('664');
  });

  it('œufs : dit quel parent prendre, sauf quand autre chose décide de la forme', () => {
    expect(masuda('v-sawsbuck-winter', 'xy').note).toMatch(/^L'œuf donne Vivaldaim Hiver.: fais-le évoluer\. Prends un parent de cette forme\.$/);
    expect(masuda('v-sawsbuck-winter', 'bw').note).toMatch(/Sa forme suit la saison du jeu/);
    expect(masuda('v-sawsbuck-winter', 'bw').note).not.toMatch(/parent/);
    expect(masuda('v-rotom-wash', 'swsh').note).toBeNull(); // un électroménager se choisit
    expect(masuda('585', 'sv').note || '').not.toMatch(/parent/);
  });

  it('ce qui décide de la forme est écrit : saison, carte postale, version, lettre', () => {
    expect(ways('v-deerling-winter', 'sv')[0].note).toMatch(/garde-le dans une Boîte/);
    expect(ways('v-vivillon-icy-snow', 'sv')[0].note).toMatch(/carte postale de Pokémon GO/);
    expect(ways('v-vivillon-fancy', 'sv')[0].note || '').not.toMatch(/carte postale/);
    for (const [key, version] of [['v-deoxys-attack', 'Rouge Feu'], ['v-deoxys-defense', 'Vert Feuille']]) {
      expect(bestOptions(get(key), data).main, key).toMatchObject([{ game: 'frlg', versions: [version] }]);
    }
    expect(bestOptions(get('386'), data).main[0]).toMatchObject({ game: 'frlg', note: expect.stringMatching(/Forme Attaque dans Rouge Feu, Forme Défense dans Vert Feuille/) });
  });

  it('Deoxys Vitesse : seul Émeraude le donne, avec un ticket d\'époque ; la fiche ne parle pas de Shiny Lock et dit quoi chasser', () => {
    const speed = get('v-deoxys-speed');
    expect(isLockedIn(speed, 'rse')).toBe(false);
    expect(isLockedIn(speed, 'oras')).toBe(true);
    expect(isAvailableIn(speed, 'rse')).toBe(true);
    for (const key of ['v-deoxys-attack', 'v-deoxys-defense']) expect(isAvailableIn(get(key), 'rse'), key).toBe(false);
    expect(bestOptions(speed, data).main).toEqual([]);
    expect(whyNoHunt(speed)).toMatch(/^Seul Émeraude .* plus distribué\. Chasse Deoxys .* Météorite/);
  });

  it('Zarbi en Gen 2 : un shiny est toujours un I ou un V', () => {
    for (const key of ['201', 'v-unown-i', 'v-unown-v']) {
      expect(isLockedIn(get(key), 'gsc'), key).toBe(false);
      expect(ways(key, 'gsc')[0].note, key).toMatch(/toujours un I ou un V/);
    }
    for (const key of ['v-unown-b', 'v-unown-question']) expect(isLockedIn(get(key), 'gsc'), key).toBe(true);
  });
});

describe('formCaution : ce que l\'app ne garantit pas', () => {
  const caution = key => formCaution(get(key), data, bestOptions(get(key), data).main);

  it('forme qui se change après la capture : chasser l\'espèce suffit', () => {
    for (const key of ['v-rotom-wash', 'v-burmy-sandy', 'v-furfrou-heart', 'v-oricorio-pau']) expect(caution(key), key).toMatch(/^Sa forme se change après la capture.: chasse l'espèce, puis change-la\.$/);
  });

  it('lieux de la forme inconnus : seulement les jeux concernés sont cités', () => {
    // Rouge Feu / Vert Feuille : chaque salle a ses lettres, l'app les connaît.
    expect(caution('v-unown-b')).toMatch(/^Lieux de l'espèce dans HGSS et DPPt.: cette forme n'y apparaît pas forcément\.$/);
  });

  it('espèce absente d\'un jeu qui n\'a que son autre forme : la fiche dit laquelle', () => {
    expect(caution('550')).toBe('Dans LPA, on rencontre Bargantua Blanc, pas cette forme.');
    expect(caution('422')).toBe('Dans EB, on rencontre Sancoki Orient, pas cette forme.');
    expect(caution('423')).toBe('Dans SL, USUL et EB, on rencontre Tritosor Orient, pas cette forme.');
    expect(caution('669')).toBe('Dans USUL, on rencontre Flabébé Jaune, pas cette forme.');
  });

  it('rien à dire quand les lieux sont ceux de la forme, ni pour une espèce ou une femelle', () => {
    for (const key of ['v-deerling-winter', 'v-florges-blue', 'v-basculin-blue-striped', 'v-lycanroc-dusk', 'v-pumpkaboo-super', 'v-wormadam-sandy', '585', '201', '678-f']) expect(caution(key), key).toBeNull();
  });
});
