import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { gamesWithZones, huntConfigIn, searchZones, zonesOf, zoneProgress, missingInGame, isMissingHere, canHuntIn } from '../../src/domain/zones.js';
import { replaceableProvisionals, hasOwnCopy } from '../../src/domain/provisional.js';
import { createCatch, latestByKey } from '../../src/domain/catch.js';
import { placesOf, versionsOf } from '../../src/domain/places.js';
import { bestOptionsPrefs, DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { getPokemon } from '../../src/data/pokedex.js';
import { fmtLevels } from '../../src/lib/format.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const zone = (game, name) => zonesOf(data, game).find(z => z.name === name);
const keys = z => z.encounters.map(e => e.p.key);

describe('explorateur par zones', () => {
  it('connaît les lieux des jeux où l\'on chasse des shiny (pas Rouge / Bleu / Jaune, sans shiny)', () => {
    const games = gamesWithZones(data);
    expect(games.has('rbj')).toBe(false);
    expect(canHuntIn('rbj')).toBe(false);
    for (const g of ['gsc', 'rse', 'frlg', 'dpp', 'hgss', 'bw', 'b2w2', 'xy', 'oras', 'sm', 'usum', 'letsgo', 'swsh', 'bdsp', 'pla', 'sv', 'za']) {
      expect(games.has(g), g).toBe(true);
    }
  });

  it('trie les zones par nom en respectant les numéros', () => {
    const names = zonesOf(data, 'xy').map(z => z.name).filter(n => /^Route \d+$/.test(n));
    const nums = names.map(n => Number(n.slice(6)));
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
  });

  it('recherche d\'une zone : ses mots suffisent, sans « nº » ni « de »', () => {
    const found = (game, query) => searchZones(zonesOf(data, game), query).map(z => z.name);
    expect(found('za', 'zone sauvage 5')).toEqual(['Zone sauvage nº 5']);
    expect(found('sv', 'zone sud 1')).toEqual(['Zone Sud nº 1']);
    expect(found('hgss', 'foret jade')).toEqual(['Forêt de Jade']);
    // Le texte tapé tel quel passe d'abord, même au milieu d'un nom : rien d'autre ne s'y ajoute.
    expect(found('hgss', 'Route 1').every(n => n.startsWith('Route 1'))).toBe(true);
    expect(found('bdsp', '01')).toContain('Route 201');
    expect(found('hgss', '')).toHaveLength(zonesOf(data, 'hgss').length);
    expect(found('hgss', 'zzz')).toEqual([]);
  });

  it('liste les Pokémon d\'une zone, par numéro, avec mode et niveaux', () => {
    const route1 = zone('frlg', 'Route 1');
    expect(keys(route1)).toEqual(expect.arrayContaining(['16', '19'])); // Roucool, Rattata
    const pidgey = route1.encounters.find(e => e.p.key === '16');
    expect(pidgey.methods.length).toBeGreaterThan(0);
    expect(pidgey.minLevel).toBeLessThanOrEqual(pidgey.maxLevel);
    const ids = route1.encounters.map(e => e.p.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('la meilleure chance de la zone garde sa condition', () => {
    const at = (game, name, key) => zone(game, name).encounters.find(e => e.p.key === key);
    expect(at('hgss', 'Route 30', '129')).toMatchObject({ chance: 85, when: '' }); // Magicarpe, à la Canne
    expect(at('gsc', 'Route 38', '19')).toMatchObject({ chance: 40, when: 'la nuit' }); // Rattata
  });

  it('niveaux d\'une rencontre : jamais coupés en fin de ligne', () => {
    expect(fmtLevels(5, 5)).toBe('Nv.\u00a05');
    expect(fmtLevels(2, 4)).toBe('Nv.\u00a02–\u20604');
  });

  it('affiche la forme régionale dans les jeux qui la remplacent', () => {
    const usumKeys = zonesOf(data, 'usum').flatMap(keys);
    expect(usumKeys).toContain('19-alola'); // Rattata d'Alola dans Ultra-Soleil / Ultra-Lune
    expect(usumKeys).not.toContain('19');
    expect(zonesOf(data, 'xy').flatMap(keys)).not.toContain('19-alola');
    // Les trois Tauros de Paldea sont chacun à leur place.
    const svKeys = zonesOf(data, 'sv').flatMap(keys);
    for (const key of ['128-paldea-combat', '128-paldea-blaze', '128-paldea-aqua']) expect(svKeys).toContain(key);
  });

  it('affiche la forme que le jeu a vraiment quand il n\'a pas celle de base', () => {
    const shown = (game, key) => zonesOf(data, game).filter(z => keys(z).includes(key)).map(z => z.name);
    for (const [game, base, local, name] of [
      ['pla', '550', 'v-basculin-white-striped', 'Côte Lazuli'], ['sm', '423', 'v-gastrodon-east', 'Île Noadkoko'], ['usum', '669', 'v-flabebe-yellow', 'Jardin de Mele-Mele'],
      ['swsh', '422', 'v-shellos-east', 'Mine de Galar n° 2'], ['swsh', '423', 'v-gastrodon-east', 'Route 9']
    ]) {
      expect(shown(game, base), `${base} ${game}`).toEqual([]);
      expect(shown(game, local), `${local} ${game}`).toContain(name);
    }
  });

  it('donne la même version que la fiche, et dit quelle forme l\'autre version a à la place', () => {
    const at = (game, name, key) => zone(game, name).encounters.find(e => e.p.key === key);
    expect(at('swsh', 'Forêt de Lumirinth', '876')).toMatchObject({ versions: ['Épée'], other: { name: 'Wimessir ♀', versions: ['Bouclier'] } });
    expect(at('usum', 'Colline Clapotis', '550')).toMatchObject({ versions: ['Ultra-Soleil'], other: { name: 'Bargantua Bleu', versions: ['Ultra-Lune'] } });
    expect(at('swsh', 'Grand Antre Dynamax', '550')).toMatchObject({ versions: null, other: null }); // les deux motifs, dans les deux versions
    const wrong = [];
    for (const game of gamesWithZones(data)) for (const z of zonesOf(data, game)) for (const { p, versions, other } of z.encounters) {
      const sheet = versionsOf(game, placesOf(data, p)[game].filter(x => x.name === z.name));
      if (String(versions) !== String(sheet) || (other && other.versions.some(v => versions.includes(v)))) wrong.push(`${p.name} · ${game} · ${z.name}`);
    }
    expect(wrong).toEqual([]);
  });

  it('un Pokémon qu\'on ne peut pas y avoir shiny ne compte pas dans les manquants', () => {
    // Shiny Lock : Mewtwo de X / Y.
    const cave = zonesOf(data, 'xy').find(z => z.encounters.some(e => e.p.key === '150'));
    expect(cave.encounters.find(e => e.p.key === '150').huntable).toBe(false);
    // Échange avec un personnage : Rattata d'Alola de Let's Go porte l'ID d'un autre.
    const trade = zonesOf(data, 'letsgo').flatMap(z => z.encounters).find(e => e.p.key === '19-alola');
    expect(trade.huntable).toBe(false);
    expect(isMissingHere(trade, {})).toBe(false);
  });

  it('chasse proposée dans la zone : le Pokémon lui-même, pas sa pré-évolution', () => {
    const cfg = huntConfigIn(getPokemon('149'), 'usum', data, {});
    expect(cfg.game).toBe('usum');
    expect(cfg.method).not.toBe('sos'); // les appels à l'aide sont ceux de Draco
  });

  it('compte les shiny manquants (hors Shiny Lock) par zone et pour le jeu', () => {
    const route1 = zone('frlg', 'Route 1');
    const shinies = latestByKey([createCatch('16', {}, DEFAULT_SETTINGS)]);
    const progress = zoneProgress(route1, shinies);
    expect(progress.caught).toBe(1);
    expect(progress.missing).toBe(progress.total - 1);
    expect(isMissingHere(route1.encounters.find(e => e.p.key === '16'), shinies)).toBe(false);
    const zones = zonesOf(data, 'frlg');
    expect(missingInGame(zones, shinies)).toBe(missingInGame(zones, {}) - 1);
  });

  it('calcule chaque jeu une seule fois', () => {
    expect(zonesOf(data, 'sv')).toBe(zonesOf(data, 'sv'));
    expect(zonesOf({}, 'sv')).toEqual([]);
  });
});

describe('exemplaires provisoires', () => {
  const prefs = bestOptionsPrefs(DEFAULT_SETTINGS);
  const provisional = key => createCatch(key, { provisional: true, method: 'event', game: 'other' }, DEFAULT_SETTINGS);

  it('signale un provisoire qu\'on peut maintenant chasser, avec sa meilleure option', () => {
    const list = replaceableProvisionals([provisional('150')], data, prefs);
    expect(list).toHaveLength(1);
    expect(list[0].p.key).toBe('150');
    expect(list[0].option.odds).toBeGreaterThan(0);
  });

  it('ne signale rien si on a déjà son propre exemplaire, ou si le Pokémon reste Shiny Lock', () => {
    const own = createCatch('150', {}, DEFAULT_SETTINGS);
    expect(hasOwnCopy([provisional('150'), own], '150')).toBe(true);
    expect(replaceableProvisionals([provisional('150'), own], data, prefs)).toEqual([]);
    expect(replaceableProvisionals([provisional('1007')], data, prefs)).toEqual([]); // Koraidon, Shiny Lock
  });

  it('ne signale pas une rencontre qui demande un objet qui n\'est plus distribué (Darkrai et Shaymin en DEPS)', () => {
    const copies = ['491', '492', 'v-shaymin-sky', '493'].map(provisional);
    expect(replaceableProvisionals(copies, data, prefs).map(x => x.p.key)).toEqual(['493']); // Arceus : une partie de Légendes Arceus suffit
  });

  it('une seule entrée par Pokémon, et seulement dans les jeux possédés', () => {
    expect(replaceableProvisionals([provisional('150'), provisional('150')], data, prefs)).toHaveLength(1);
    const onlyGsc = bestOptionsPrefs({ ...DEFAULT_SETTINGS, myGames: ['gsc'] });
    expect(replaceableProvisionals([provisional('150')], data, onlyGsc)).toEqual([]);
  });

  it('le statut provisoire est conservé par la sauvegarde', async () => {
    const { normalizeCatch } = await import('../../src/domain/catch.js');
    expect(normalizeCatch({ ...provisional('150') }).provisional).toBe(true);
  });
});
