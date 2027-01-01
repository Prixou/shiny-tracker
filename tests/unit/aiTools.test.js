import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { runTool, TOOL_DEFS, TOOLS, findPokemon } from '../../src/services/ai/tools/index.js';
import { buildContext } from '../../src/services/ai/context.js';
import { GAMES, GAME_BY_ID } from '../../src/data/games.js';
import { GUIDES } from '../../src/data/guides.js';
import { METHOD_BY_ID } from '../../src/data/methods.js';
import { oddsAt } from '../../src/data/odds.js';
import { MAIN_DEX } from '../../src/data/pokedex.js';
import { SPARKLING_SANDWICHES } from '../../src/data/sandwiches.js';
import { BANK_DEADLINE, bankPriorities } from '../../src/domain/bank.js';
import { bestOptions } from '../../src/domain/bestOptions.js';
import { createHunt, huntLuck, huntOdds } from '../../src/domain/hunt.js';
import { bestOptionsPrefs, huntPrefs } from '../../src/domain/settings.js';
import { loadEncounters } from '../../src/services/encounters.js';
import { countOf, formatDate, formatDuration, timestampFromIso, todayIso } from '../../src/lib/format.js';

// Avant la fermeture de la Banque, quelle que soit la date du jour.
const NOW = new Date('2026-12-10T19:00:00').getTime();
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: NOW }); });
afterEach(() => { vi.useRealTimers(); });

const store = (patch = {}) => ({
  shinies: { 25: { key: '25' } },
  catchesByKey: { 25: [{}, {}] },
  wishlist: { 448: true },
  catches: [{ id: 'c1', key: '25', date: '2026-10-01', game: 'sv', method: 'masuda', count: 300, odds: 512, ball: 'pokeball', timestamp: NOW }],
  hunts: [{ id: 'h1', targetId: '506', game: 'bw', method: 'wild', opts: {}, charm: false, count: 40, step: 1, phases: [], elapsedMs: 60000, startedAt: NOW - 1000, status: 'active', updatedAt: NOW }],
  lists: [{ id: 'l1', name: 'À faire en ROSA', emoji: '🌋', keys: {} }],
  settings: { defaultGame: 'sv', charm: true, myGames: [], charmGames: {} },
  ...patch
});
const call = async (name, args, s = store()) => {
  const actions = [];
  const out = await runTool(name, args, { s, onAction: a => actions.push(a) });
  return { out, actions };
};

describe('outils de l\'assistant', () => {
  it('registre : noms uniques, une fonction par outil, définitions dans le même ordre', () => {
    const names = TOOLS.map(t => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of TOOLS) expect(typeof t.run).toBe('function');
    expect(TOOL_DEFS.map(t => t.name)).toEqual(names);
    expect(Object.keys(TOOL_DEFS[0])).toEqual(['name', 'description', 'schema']);
  });

  it('toutes les définitions ont un schéma objet', () => {
    for (const t of TOOL_DEFS) {
      expect(t.schema.type).toBe('object');
      expect(t.description.length).toBeGreaterThan(20);
    }
  });

  it('retrouvent un Pokémon par nom FR/EN, numéro ou forme', () => {
    expect(findPokemon('pikachu')[0].key).toBe('25');
    expect(findPokemon('Lillipup')[0].key).toBe('506');
    expect(findPokemon('#448')[0].key).toBe('448');
    expect(findPokemon('goupix d\'alola', { all: true })[0].key).toBe('37-alola');
  });

  it('nom mal écrit : les plus proches, sinon une autre façon de chercher', async () => {
    const message = async nom => (await call('chercher_pokemon', { nom })).out.message;
    expect(await message('pikatchu')).toMatch(/Noms proches : 25 \(Pikachu\)\.$/);
    expect(await message('dracofeu femelle')).toMatch(/Noms proches : 6 \(Dracaufeu\)\.$/);
    for (const nom of ['Digimon', '9999']) expect(await message(nom)).toMatch(/nom anglais, son numéro/);
    // Les autres outils aident autant : pas de recherche de plus.
    await expect(call('meilleures_options', { pokemon: 'dracofeu' })).rejects.toThrow(/introuvable.*Noms proches : 6 \(Dracaufeu\)/);
  });

  it('chercher_pokemon indique la collection', async () => {
    const { out } = await call('chercher_pokemon', { nom: 'Pikachu' });
    expect(out.resultats[0]).toMatchObject({ cle: '25', shiny_capture: true, exemplaires: 2 });
  });

  it('chercher_pokemon : la fiche de base dit sa forme, et les autres fiches de l\'espèce sont citées', async () => {
    const search = async nom => (await call('chercher_pokemon', { nom })).out;
    const flabebe = await search('Flabébé');
    expect(flabebe.resultats.map(r => [r.cle, r.forme])).toEqual([['669', 'Fleur Rouge']]);
    expect(flabebe.autres_formes).toBe('v-flabebe-blue (Flabébé Bleu), v-flabebe-orange (Flabébé Orange), v-flabebe-white (Flabébé Blanc), v-flabebe-yellow (Flabébé Jaune)');
    expect((await search('Zarbi')).autres_formes).toMatch(/^v-unown-\S+ \(Zarbi .\).* et 21 autres$/);
    // Une seule fiche, ou plusieurs espèces trouvées : rien à citer.
    for (const nom of ['Ponchiot', 'nidoran']) expect((await search(nom)).autres_formes, nom).toBeUndefined();
  });

  it('meilleures_options limite aux jeux possédés et indique le transfert HOME', async () => {
    const s = store({ settings: { charm: true, myGames: ['xy', 'sv'], charmGames: {} } });
    const { out } = await call('meilleures_options', { pokemon: 'Évoli' }, s);
    expect(out.options.every(o => ['xy', 'sv'].includes(o.jeu_id))).toBe(true);
    expect(out.options_dans_des_jeux_non_possedes.length).toBeGreaterThan(0);
    expect(out.options.find(o => o.jeu_id === 'xy').transfert_home).toMatch(/Banque/);
    expect(out.options.find(o => o.jeu_id === 'sv').transfert_home).toBe('oui');
  });

  it('pokemon_manquants filtre par région', async () => {
    const { out } = await call('pokemon_manquants', { region: 'kanto', limite: 5 });
    expect(out.affiches).toBe(5);
    expect(out.pokemon.every(p => p.region === 'Kanto')).toBe(true);
    expect(out.pokemon.some(p => p.cle === '25')).toBe(false);
  });

  it('proposer_chasse affiche une carte, ou refuse un jeu impossible', async () => {
    const ok = await call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy' });
    expect(ok.actions[0]).toMatchObject({ type: 'hunt', key: '506' });
    expect(ok.actions[0].cfg.game).toBe('xy');
    await expect(call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'bdsp' })).rejects.toThrow(/pas disponible/);
    await expect(call('proposer_chasse', { pokemon: 'Zacian', jeu: 'swsh' })).rejects.toThrow(/Shiny Lock/);
  });

  it('proposer_action prépare une modification sans l\'appliquer', async () => {
    const { out, actions } = await call('proposer_action', { action: 'ajouter_objectifs', pokemon: ['Ponchiot', 'lucario', '448'] });
    expect(out.en_attente).toBe(true);
    expect(actions[0]).toMatchObject({ type: 'change', kind: 'ajouter_objectifs', keys: ['506', '448'] });
    const list = await call('proposer_action', { action: 'ajouter_a_liste', pokemon: ['Ponchiot'], liste: 'rosa' });
    expect(list.actions[0]).toMatchObject({ kind: 'ajouter_a_liste', listId: 'l1' });
    await expect(call('proposer_action', { action: 'ajouter_a_liste', pokemon: ['Ponchiot'], liste: 'inconnue' })).rejects.toThrow(/Liste introuvable/);
    const pause = await call('proposer_action', { action: 'pause_chasse', pokemon: ['Ponchiot'] });
    expect(pause.actions[0]).toMatchObject({ kind: 'pause_chasse', huntId: 'h1' });
  });

  it('pause_chasse : deux chasses du même Pokémon, celle dont le chronomètre tourne', async () => {
    const [running] = store().hunts;
    const stopped = { ...running, id: 'h2', startedAt: null };
    const pause = hunts => call('proposer_action', { action: 'pause_chasse', pokemon: ['Ponchiot'] }, store({ hunts }));
    for (const hunts of [[stopped, running], [running, stopped]]) expect((await pause(hunts)).actions[0]).toMatchObject({ huntId: 'h1' });
    expect((await pause([stopped])).out).toMatchObject({ deja_en_pause: true });
    await expect(pause([{ ...running, status: 'done' }])).rejects.toThrow(/Aucune chasse en cours/);
  });

  describe('proposer_action : quelle liste', () => {
    const lists = [['l1', 'À faire en ROSA', '🌋'], ['l2', 'À faire en Z-A', '🗼'], ['l3', '⭐', '📌']].map(([id, name, emoji]) => ({ id, name, emoji, keys: {} }));
    const propose = (action, liste, own = lists) => call('proposer_action', { action, pokemon: ['Ponchiot'], ...(liste === undefined ? {} : { liste }) }, store({ lists: own }));

    it('sans nom : la seule liste, sinon une erreur qui les cite', async () => {
      expect((await propose('ajouter_a_liste', undefined, lists.slice(0, 1))).actions[0]).toMatchObject({ listId: 'l1' });
      for (const action of ['ajouter_a_liste', 'retirer_de_liste']) for (const none of [undefined, ' ']) {
        await expect(propose(action, none)).rejects.toThrow(/Liste à préciser.*À faire en ROSA, À faire en Z-A/);
      }
      await expect(propose('ajouter_a_liste', undefined, [])).rejects.toThrow(/aucune liste.*creer_liste/);
    });

    it('nom exact d\'abord, sinon le seul qui ressemble', async () => {
      for (const [name, id] of [['a faire en z-a', 'l2'], ['rosa', 'l1'], ['🗼 À faire en Z-A (3)', 'l2'], ['⭐', 'l3']]) expect((await propose('ajouter_a_liste', name)).actions[0].listId, name).toBe(id);
      await expect(propose('ajouter_a_liste', 'À faire')).rejects.toThrow(/Liste à préciser : « À faire » peut être À faire en ROSA.*À faire en Z-A/);
      // Un emoji n'est pas un nom : il ne désigne pas la première liste venue.
      await expect(propose('ajouter_a_liste', '🎁')).rejects.toThrow(/Liste introuvable/);
    });

    it('créer une liste qui existe : refusé, pas de doublon', async () => {
      for (const name of ['À faire en Z-A', 'a faire en z-a', '⭐']) await expect(propose('creer_liste', name)).rejects.toThrow(/existe déjà.*ajouter_a_liste/);
      for (const name of ['À faire', '🎁']) expect((await propose('creer_liste', name)).actions[0]).toMatchObject({ kind: 'creer_liste', name });
    });
  });

  it('meilleures_options dit comment obtenir un shiny qui ne se chasse pas', async () => {
    const { out } = await call('meilleures_options', { pokemon: 'Manaphy' });
    expect(out.a_savoir).toMatch(/Offert shiny par Pokémon HOME/);
  });

  it.each([['ce_soir', { minutes: 60 }], ['priorites_banque', {}]])('%s : calcul réparti, l\'écran ne se fige pas', async (name, args) => {
    // Réglages neufs : rien n'est encore calculé pour eux.
    const s = store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: [] } });
    let turns = 0;
    let running = true;
    const count = () => { turns++; if (running) setTimeout(count); };
    setTimeout(count);
    await call(name, args, s);
    running = false;
    expect(turns).toBeGreaterThan(1);
  });

  it('priorites_banque explique les exclusivités qui surprennent', async () => {
    const { out } = await call('priorites_banque', { limite: 50 });
    expect(out.seulement_ds_3ds.pokemon.find(x => x.cle === '327').remarque).toMatch(/HOME refuse le Spinda/);
  });

  it('priorites_banque renvoie les deux catégories', async () => {
    const { out } = await call('priorites_banque', { limite: 3 });
    expect(out.jours_restants).toBeGreaterThanOrEqual(0);
    expect(out.seulement_ds_3ds.pokemon.length).toBeLessThanOrEqual(3);
    expect(out.seulement_ds_3ds.total).toBeGreaterThan(0);
  });

  it('priorites_banque après la fermeture : plus aucune chasse « avant », et la réponse le dit', async () => {
    vi.setSystemTime(BANK_DEADLINE - 1000);
    expect((await call('priorites_banque', { limite: 1 })).out).not.toHaveProperty('fermee');
    vi.setSystemTime(BANK_DEADLINE);
    const { out } = await call('priorites_banque', { limite: 1 });
    expect(out).toEqual({ fermee: true, message: expect.stringMatching(/a fermé le 25 février 2027/) });
  });

  it('valident les arguments', async () => {
    await expect(call('infos_jeu', { jeu: 'pokemon-z' })).rejects.toThrow(/Jeu inconnu/);
    await expect(call('pokemon_manquants', { limite: 'beaucoup' })).rejects.toThrow(/integer/);
    await expect(call('proposer_action', { action: 'tout_supprimer' })).rejects.toThrow(/valeur parmi/);
    await expect(call('meilleures_options', {})).rejects.toThrow(/manquant/);
    await expect(call('outil_inconnu', {})).rejects.toThrow(/inconnu/);
  });

  it('pokemon_manquants comprend les noms, et refuse un filtre inconnu au lieu de répondre 0', async () => {
    const byId = await call('pokemon_manquants', { region: 'kanto', type: 'fire', jeu: 'sv' });
    expect(byId.out.total_manquants).toBeGreaterThan(5);
    const byName = await call('pokemon_manquants', { region: 'Kanto', type: 'Feu', jeu: 'Pokémon Écarlate et Violet' });
    expect(byName.out).toEqual(byId.out);
    expect(byName.out.filtres).toEqual({ region: 'Kanto', type: 'Feu', jeu: 'Écarlate / Violet' });
    await expect(call('pokemon_manquants', { region: 'Atlantide' })).rejects.toThrow(/Région inconnue/);
    // Aucun manquant : le modèle sait si tout est capturé ou si rien ne correspond.
    const none = await call('pokemon_manquants', { region: 'paldea', jeu: 'xy' });
    expect(none.out).toMatchObject({ total_manquants: 0, total_correspondants: 0 });
  });

  it('meilleures_options : la condition d\'un lieu (heure, cartouche…) est donnée, comme sur la fiche et la Carte', async () => {
    const places = async (pokemon, jeu) => (await call('meilleures_options', { pokemon })).out.options.find(o => o.jeu_id === jeu).lieux.map(x => x.replace(/\u00a0/g, ' '));
    expect(await places('Chenipan', 'dpp')).toContain('Forêt Vestigion (Platine) : 4 % (cartouche Rouge Feu)');
    // Par la pré-évolution : les lieux sont les siens.
    expect(await places('Feunard', 'dpp')).toContain('Route 209 : 8 % (cartouche Vert Feuille)');
    // Lac Savoir : en Surf il est là à toute heure, mais le Poké Radar le cherche dans les herbes. Lac Courage : rien de particulier.
    expect(await places('Psykokwak', 'dpp')).toEqual(expect.arrayContaining(['Lac Courage', 'Lac Savoir : 30 % (sauf la nuit)']));
    // Appels à l'aide : il faut d'abord le rencontrer.
    expect(await places('Rattata d\'Alola', 'usum')).toContain('Route 1 : 35 % (la nuit)');
  });

  it('pokemon_manquants dans Pokémon GO : Pokédex inconnu de l\'app, et non « rien ne te manque »', async () => {
    await expect(call('pokemon_manquants', { jeu: 'Pokémon GO' })).rejects.toThrow(/ne sait pas quels Pokémon sont dans « Pokémon GO »/);
  });

  it('pokemon_manquants : tous les objectifs de l\'onglet, variantes comprises', async () => {
    const keys = ['6', '26-alola', '3-f', 'v-charizard-mega-x'];
    const s = store({ wishlist: Object.fromEntries(['25', ...keys].map(k => [k, true])) });
    const { out } = await call('pokemon_manquants', { objectifs_seulement: true }, s);
    expect(out.pokemon.map(p => p.cle).sort()).toEqual([...keys].sort());
    expect(out).toMatchObject({ total_correspondants: 5, total_manquants: 4 });
    // Sans ce filtre, les variantes ne comptent pas comme des manquants.
    expect((await call('pokemon_manquants', { limite: 100 }, s)).out.pokemon.every(p => MAIN_DEX.some(x => x.key === p.cle))).toBe(true);
  });

  it('pokemon_manquants : les Shiny Lock partout sont signalés', async () => {
    const { out } = await call('pokemon_manquants', { region: 'Kalos', limite: 100 });
    const locked = MAIN_DEX.filter(p => p.region === 'kalos' && p.isShinyLocked).map(p => p.key);
    expect(locked).toContain('721');
    expect(out.pokemon.filter(p => p.shiny_lock_partout).map(p => p.cle)).toEqual(locked);
    expect(out.dont_shiny_lock_partout).toBe(locked.length);
  });

  it('Charme Chroma : annoncé compté seulement si le taux change avec lui', async () => {
    const s = store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: [] } });
    for (const [pokemon, jeu, methode] of [['Cobaltium', 'swsh', 'reset'], ['Type:0', 'usum'], ['Évoli', 'sv', 'masuda'], ['Lugia', 'usum', 'reset']]) {
      const { out, actions } = await call('proposer_chasse', { pokemon, jeu, ...(methode && { methode }) }, s);
      const { cfg } = actions[0];
      expect(out.charme_chroma_compte, `${pokemon} ${jeu}`).toBe(oddsAt(cfg) !== oddsAt({ ...cfg, charm: false }));
    }
    const options = (await call('meilleures_options', { pokemon: 'Type:0' }, s)).out.options;
    expect(options.find(o => o.jeu_id === 'usum')).toMatchObject({ methode_id: 'reset', taux: '1/4096', charme_chroma_compte: false });
  });

  it('infos_jeu : les méthodes où le Charme Chroma n\'agit pas', async () => {
    const effects = async jeu => Object.fromEntries((await call('infos_jeu', { jeu })).out.methodes.map(m => [m.id, m.charme_chroma]));
    expect(await effects('swsh')).toMatchObject({ masuda: 'compte', dynamax: 'compte', reset: 'sans effet' });
    expect(await effects('bdsp')).toMatchObject({ masuda: 'compte', radar: 'sans effet' });
    expect((await effects('usum')).reset).toMatch(/sauf pour un Pokémon offert/);
    expect(Object.values(await effects('hgss')).filter(Boolean)).toEqual([]);
  });

  it('infos_jeu comprend les noms et signale les méthodes masquées', async () => {
    const s = store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: ['masuda'] } });
    const { out } = await call('infos_jeu', { jeu: 'Violet' }, s);
    expect(out.jeu_id).toBe('sv');
    expect(out.methodes.find(m => m.id === 'masuda').masquee).toBe(true);
    expect(out.methodes.find(m => m.id === 'sv_wild').masquee).toBeUndefined();
  });

  describe('Pokémon propre à une version', () => {
    it('proposer_chasse : la version sur la carte et dans la réponse, et un avertissement si ce n\'est pas celle demandée', async () => {
      const { out, actions } = await call('proposer_chasse', { pokemon: 'Fort-Ivoire', jeu: 'Violet' });
      expect(actions[0].versions).toEqual(['Écarlate']);
      expect(out.versions).toEqual(['Écarlate']);
      expect(out.a_savoir).toMatch(/Fort-Ivoire .*Écarlate seulement, pas dans Violet/);
      for (const jeu of ['Pokémon Écarlate', 'Scarlet', 'sv']) {
        const right = await call('proposer_chasse', { pokemon: 'Fort-Ivoire', jeu });
        expect(right.out.versions, jeu).toEqual(['Écarlate']);
        expect(right.out.a_savoir, jeu).toBeUndefined();
      }
      const both = await call('proposer_chasse', { pokemon: 'Évoli', jeu: 'Violet' });
      expect(both.out.versions).toBeUndefined();
      expect(both.actions[0].versions).toBeUndefined();
    });

    it('proposer_chasse : une méthode possible dans la version demandée passe d\'abord', async () => {
      const violet = await call('proposer_chasse', { pokemon: 'Embrylex', jeu: 'Violet' });
      expect(violet.out).toMatchObject({ methode_id: 'masuda', a_savoir: expect.stringMatching(/Écarlate seulement, pas dans Violet/) });
      expect((await call('proposer_chasse', { pokemon: 'Embrylex', jeu: 'Écarlate' })).out).toMatchObject({ methode_id: 'sv_wild', versions: ['Écarlate'] });
    });

    it('ce_soir et priorites_banque : la version de chaque Pokémon', async () => {
      const missing = (key, myGames) => store({
        settings: { charm: true, myGames, charmGames: {}, hiddenMethods: [] },
        shinies: Object.fromEntries(MAIN_DEX.filter(p => p.key !== key).map(p => [p.key, { key: p.key }]))
      });
      const tonight = await call('ce_soir', { minutes: 60, consoles: ['switch'] }, missing('246', ['sv']));
      expect(tonight.out.sessions[0].pokemon).toEqual([{ cle: '246', nom: 'Embrylex', versions: ['Écarlate'] }]);
      const bank = await call('priorites_banque', {}, missing('228', ['xy', 'sv']));
      expect(bank.out.bien_plus_faciles.pokemon).toMatchObject([{ pokemon: 'Malosse', jeu_id: 'xy', versions: ['X'] }]);
    });
  });

  describe('proposer_chasse n\'invente ni méthode ni taux', () => {
    it.each([
      ['Ptéra', 'xy', 'friend_safari', /Ptéra.*Safari des Amis.*XY/],
      ['Artikodin', 'Épée', 'masuda', /Artikodin.*Masuda.*EB/],
      ['Lucario', 'usum', 'radar', /n'existe pas dans USUL/],
      ['Ponchiot', 'xy', 'chasse au trésor', /Méthode inconnue.*friend_safari/],
      ['Artikodin', 'swsh', 'œufs', /ne se reproduit pas/],
      ['Métamorph', 'Violet', 'masuda', /Métamorph ne se reproduit pas/],
      // Cadeau jamais shiny, ticket de l'époque : la raison de « Nouvelle chasse », puis la vraie chasse.
      ['Pikachu', 'swsh', 'Soft Reset', /dans EB, Pikachu n'est jamais shiny en cadeau.*Possible : swsh · masuda/],
      ['Caratroc', 'Cristal', 'reset', /dans OAC, Caratroc est offert par un autre Dresseur.*pas le tien\. Possible : gsc · wild/],
      ['Deoxys', 'rse', 'reset', /dans RSE, Deoxys demande un ticket qui n'est plus distribué\. Possible : frlg · reset/],
      ['Darkrai', 'dpp', '', /^Dans DPPt, Darkrai demande un objet qui n'est plus distribué\. Possible : bdsp · reset/]
    ])('%s en %s, « %s » : refusé', async (pokemon, jeu, methode, message) => {
      await expect(call('proposer_chasse', { pokemon, jeu, methode })).rejects.toThrow(message);
    });

    it('le refus donne les méthodes possibles', async () => {
      await expect(call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy', methode: 'pêche' })).rejects.toThrow(/Pêche à la chaîne.*friend_safari/);
    });

    it('nom approché : la bonne méthode, avec son nom et son taux', async () => {
      const { out, actions } = await call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'Pokémon X', methode: 'safari_ami' });
      expect(out).toMatchObject({ jeu: 'XY', methode: 'Safari des Amis', methode_id: 'friend_safari', confirmee: true });
      expect(actions[0]).toMatchObject({ confirmed: true, cfg: { game: 'xy', method: 'friend_safari' } });
      expect(out.taux).toMatch(/^1\/\d+$/);
    });

    it('méthode que l\'app ne peut pas vérifier : acceptée, mais signalée au modèle et sur la carte', async () => {
      const { out, actions } = await call('proposer_chasse', { pokemon: 'Minidraco', jeu: 'swsh', methode: 'Soft Reset' });
      expect(out.confirmee).toBe(false);
      expect(out.a_savoir).toMatch(/pas confirmée/);
      expect(actions[0].confirmed).toBe(false);
    });

    it('sans méthode : la meilleure du jeu, jamais une méthode masquée', async () => {
      const best = await call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy' });
      const hide = hiddenMethods => store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods } });
      const next = await call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy' }, hide([best.out.methode_id]));
      expect(next.out.methode_id).not.toBe(best.out.methode_id);
      const masked = hide(['friend_safari']);
      await expect(call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy', methode: 'friend_safari' }, masked)).rejects.toThrow(/masqué/);
      const asked = await call('proposer_chasse', { pokemon: 'Ponchiot', jeu: 'xy', methode: 'friend_safari', demande_explicite: true }, masked);
      expect(asked.actions[0].cfg.method).toBe('friend_safari');
    });

    it('propose ce que l\'app propose, et rien d\'autre', async () => {
      const data = await loadEncounters();
      const s = store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: [] } });
      const wrong = [];
      // Un échantillon du Pokédex, avec un fossile et un légendaire absents des Pokédex régionaux de DEPS et d'EB.
      for (const p of MAIN_DEX.filter((x, i) => i % 40 === 0 || ['138', '150'].includes(x.key))) {
        const { main, others } = bestOptions(p, data, bestOptionsPrefs(s.settings));
        for (const g of GAMES.filter(x => x.dexes)) {
          const app = [...main, ...others].find(o => o.game === g.id)?.cfg.method;
          const card = await call('proposer_chasse', { pokemon: p.key, jeu: g.id }, s).then(r => r.actions[0].cfg.method, () => undefined);
          if (card !== app) wrong.push(`${p.name}, ${g.id} : ${card} au lieu de ${app}`);
        }
      }
      expect(wrong).toEqual([]);
    });

    it('Charme Chroma : compté seulement dans les jeux où l\'utilisateur l\'a', async () => {
      const s = store({ settings: { charm: false, myGames: [], charmGames: { swsh: true }, hiddenMethods: [] } });
      const rate = charm => `1/${Math.round(oddsAt({ game: 'swsh', method: 'masuda', opts: {}, charm }))}`;
      const without = await call('proposer_chasse', { pokemon: 'Évoli', jeu: 'xy', methode: 'masuda' }, s);
      expect(without.actions[0].cfg.charm).toBe(false);
      expect(without.out).toMatchObject({ taux: rate(false), charme_chroma_compte: false });
      const withCharm = await call('proposer_chasse', { pokemon: 'Évoli', jeu: 'swsh', methode: 'masuda' }, s);
      expect(withCharm.out).toMatchObject({ taux: rate(true), charme_chroma_compte: true });
    });

    it('forme régionale : les lieux de la forme de base ne comptent pas', async () => {
      await expect(call('proposer_chasse', { pokemon: 'Goupix d\'Alola', jeu: 'hgss', methode: 'wild' })).rejects.toThrow(/pas disponible/);
      expect((await call('proposer_chasse', { pokemon: 'Goupix d\'Alola', jeu: 'usum' })).actions[0].key).toBe('37-alola');
    });

    it('jeu qui n\'a pas cette forme : le refus nomme celle qu\'on y rencontre, et sa clé', async () => {
      for (const methode of ['', 'pla_wild']) {
        await expect(call('proposer_chasse', { pokemon: '550', jeu: 'pla', methode }), methode).rejects.toThrow('Dans LPA, on rencontre Bargantua Blanc (v-basculin-white-striped), pas cette forme.');
      }
      expect((await call('proposer_chasse', { pokemon: 'v-basculin-white-striped', jeu: 'pla' })).actions[0].key).toBe('v-basculin-white-striped');
      await expect(call('proposer_chasse', { pokemon: 'Caninos', jeu: 'pla' })).rejects.toThrow(/^Dans LPA, on rencontre Caninos de Hisui \(58-hisui\), pas cette forme\. Possible : \w+ · \w+ \(/);
      await expect(call('proposer_chasse', { pokemon: '423', jeu: 'sm', methode: 'wild' })).rejects.toThrow(/^Dans SL, on rencontre Tritosor Orient \(v-gastrodon-east\), pas cette forme\. Possible : sm · masuda/);
      // L'œuf, lui, donne la forme de sa mère : la carte s'affiche.
      expect((await call('proposer_chasse', { pokemon: '423', jeu: 'sm', methode: 'masuda' })).out).toMatchObject({
        methode_id: 'masuda', remarque: expect.stringContaining('Prends un parent de cette forme.'), a_savoir: 'Dans SL, on rencontre Tritosor Orient, pas cette forme.'
      });
      // Dans un jeu qui a bien cette forme, la carte ne parle pas des autres jeux ; la liste des options, si.
      for (const [pokemon, jeu] of [['550', 'xy'], ['423', 'bdsp'], ['669', 'sv']]) expect((await call('proposer_chasse', { pokemon, jeu })).out.a_savoir, pokemon).toBeUndefined();
      expect((await call('meilleures_options', { pokemon: '423' })).out.a_savoir).toBe('Dans SL, USUL et EB, on rencontre Tritosor Orient, pas cette forme.');
      const caught = async (pokemon, jeu, methode = '') => (await call('proposer_capture', { pokemon, jeu, methode })).actions[0].warnings;
      expect(await caught('550', 'pla')).toEqual(['Dans LPA, on rencontre Bargantua Blanc, pas cette forme : vérifie la forme ou le jeu.']);
      expect(await caught('Caninos', 'pla')).toEqual(['Dans LPA, on rencontre Caninos de Hisui, pas cette forme : vérifie la forme ou le jeu.']);
      expect(await caught('423', 'sm', 'masuda')).toEqual([]);
    });

    it('les chasses qu\'un refus conseille sont toutes acceptées ensuite', async () => {
      const check = async (pokemon, jeu, s) => {
        const message = await call('proposer_chasse', { pokemon, jeu }, s).then(() => '', e => e.message);
        const advised = [...(message.split(' Possible : ')[1] || '').matchAll(/(?:^| ; )(\w+) · (\w+) \(/g)];
        expect(message, `${pokemon} ${jeu}`).not.toBe('');
        expect(advised.length > 0, `${pokemon} ${jeu} : ${message}`).toBe(pokemon !== 'Cosmog');
        for (const [, game, methode] of advised) expect((await call('proposer_chasse', { pokemon, jeu: game, methode }, s)).actions, `${pokemon} ${game} ${methode}`).toHaveLength(1);
      };
      for (const [pokemon, jeu] of [['Rattata', 'usum'], ['Raichu', 'sm'], ['Lokhlass', 'pla'], ['Artikodin', 'sv'], ['Cosmog', 'sm'], ['Bargantua', 'pla'], ['Mewtwo', 'xy']]) await check(pokemon, jeu);
      // Méga et Gigamax : jamais un jeu où la transformation n'existe pas.
      for (const [pokemon, jeu] of [['Méga-Lucario', 'swsh'], ['Méga-Florizarre', 'sv'], ['Méga-Mewtwo X', 'xy'], ['Dracaufeu Gigamax', 'sv'], ['Pikachu Gigamax', 'za']]) await check(pokemon, jeu);
      // Une méthode masquée laisse sa place à une autre, par la pré-évolution par exemple.
      const noMasuda = store({ settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: ['masuda'] } });
      for (const [pokemon, jeu] of [['Rafflesia', 'za'], ['Bargantua', 'pla']]) await check(pokemon, jeu, noMasuda);
    });

    it('œufs sans Masuda : dit aussi comment faire évoluer, et la part des œufs qui conviennent', async () => {
      const remark = async (pokemon, jeu, methode = 'egg') => (await call('proposer_chasse', { pokemon, jeu, methode })).out.remarque;
      for (const [pokemon, from] of [['Raichu', 'Pikachu'], ['Noadkoko', 'Noeunoeuf'], ['Ossatueur', 'Osselait']]) {
        for (const methode of ['egg', 'masuda']) expect(await remark(pokemon, 'usum', methode), `${pokemon} ${methode}`).toContain(`Fais évoluer ${from} dans l'Ultra-Dimension`);
      }
      expect(await remark('v-maushold-family-of-three', 'sv')).toMatch(/^Un Compagnol sur 100 seulement devient une Famille de Trois/);
      expect(await remark('133-f', 'sv')).toBe('Un shiny sur 8 est une femelle.');
      expect(await remark('Raichu', 'xy')).toBeUndefined();
    });

    it('nom de jeu qui finit par un point : un seul point', async () => {
      await expect(call('proposer_chasse', { pokemon: '25', jeu: 'champions', methode: 'masuda' })).rejects.toThrow(/dans Champ\.$/);
      await expect(call('tutoriel', { jeu: 'champions' })).rejects.toThrow(/^Aucun tuto pour Champ\. Jeux couverts : /);
    });

    it('Méga-Évolution : la chasse de son espèce, dans les jeux où elle existe', async () => {
      const base = await call('proposer_chasse', { pokemon: 'Lucario', jeu: 'xy' });
      const mega = await call('proposer_chasse', { pokemon: 'Méga-Lucario', jeu: 'xy' });
      expect(mega.actions[0].cfg).toEqual(base.actions[0].cfg);
      expect(mega.out.confirmee).toBe(true);
      await expect(call('proposer_chasse', { pokemon: 'Méga-Lucario', jeu: 'swsh' })).rejects.toThrow(/pas disponible/);
      const { out } = await call('meilleures_options', { pokemon: 'Méga-Lucario' });
      expect(out.options.map(o => o.jeu_id)).toContain('xy');
      expect(out.options.map(o => o.jeu_id)).not.toContain('swsh');
      expect(out.a_savoir).toMatch(/Lucario/);
    });

    it('autre forme d\'une espèce : prévient quand elle n\'est pas forcément là, et quand elle se change après la capture', async () => {
      // Zarbi B : dans HeartGold / SoulSilver, les lettres changent selon la salle.
      for (const [tool, args] of [['proposer_chasse', { jeu: 'hgss', methode: 'wild' }], ['meilleures_options', {}]]) {
        expect((await call(tool, { pokemon: 'v-unown-b', ...args })).out.a_savoir, tool).toMatch(/cette forme n'y apparaît pas forcément/);
      }
      expect((await call('meilleures_options', { pokemon: 'v-rotom-wash' })).out.a_savoir).toMatch(/^Sa forme se change après la capture/);
      // Bargantua Bleu : ses propres lieux sont connus, rien à prévenir.
      expect((await call('meilleures_options', { pokemon: 'v-basculin-blue-striped' })).out.a_savoir).toBeUndefined();
    });

    it('forme tirée au hasard à la rencontre : le taux du jeu, et la part des individus qui conviennent', async () => {
      const letter = (await call('meilleures_options', { pokemon: 'v-unown-b' })).out.options;
      expect(letter[0]).toMatchObject({ jeu_id: 'pla', methode_id: 'pla_mmo', remarque: expect.stringContaining('parmi les 28') });
      expect(letter.map(o => o.remarque).every(x => /lettre/.test(x))).toBe(true);
      expect((await call('proposer_chasse', { pokemon: 'v-unown-b', jeu: 'pla' })).out.remarque).toBe(letter[0].remarque);
      // Une autre méthode du même jeu, citée en une ligne, dit sa part elle aussi.
      expect(letter[0].autres_methodes).toEqual([expect.stringMatching(/ \(1\/\d+, un shiny sur 28 convient\)$/)]);
      // Météno d'une couleur : une apparition massive n'en a qu'une, puis l'œuf du bon parent.
      const [core] = (await call('meilleures_options', { pokemon: 'v-minior-blue' })).out.options;
      expect(core).toMatchObject({ jeu_id: 'sv', methode_id: 'sv_wild', remarque: 'Une apparition massive n\'a qu\'une couleur\u00a0: attends-en une de la bonne.' });
      expect(core.autres_methodes).toEqual([expect.stringMatching(/^Méthode Masuda .*\(1\/\d+\)$/)]);
      expect((await call('proposer_chasse', { pokemon: 'v-minior-blue', jeu: 'sv' })).out.remarque).toBe(core.remarque);
    });

    it('œufs sans Masuda : possibles pour tout Pokémon qui se reproduit', async () => {
      const { out } = await call('proposer_chasse', { pokemon: 'Évoli', jeu: 'swsh', methode: 'egg' });
      expect(out).toMatchObject({ methode_id: 'egg', confirmee: true });
    });

    it('la carte dit comment chasser, comme la fiche : chaîne, sandwich, KO', async () => {
      for (const [pokemon, jeu, methode, way] of [['Évoli', 'xy', 'radar', /^Poké Radar \(chaîne 40\)/], ['Évoli', 'sv', 'sv_wild', /60\sKO.*sandwich Brillance/]]) {
        const { out, actions } = await call('proposer_chasse', { pokemon, jeu, methode });
        expect(actions[0].way).toMatch(way);
        expect(actions[0].way).toBe(out.reglages);
      }
    });

    it('jeu sans option connue : la méthode est demandée, pas devinée', async () => {
      await expect(call('proposer_chasse', { pokemon: 'Zacian', jeu: 'pogo', methode: 'toto' })).rejects.toThrow(/Méthode inconnue/);
      await expect(call('proposer_chasse', { pokemon: 'Pikachu', jeu: 'rbj' })).rejects.toThrow(/méthode/i);
      const go = await call('proposer_chasse', { pokemon: 'Pikachu', jeu: 'Pokémon GO' });
      expect(go.actions[0].cfg.method).toBe('go_standard');
    });
  });

  it('proposer_action accepte une longue liste, et refuse d\'en couper une trop longue sans le dire', async () => {
    const names = n => Array.from({ length: n }, (_, i) => String(i + 1));
    const { actions } = await call('proposer_action', { action: 'ajouter_objectifs', pokemon: names(45) });
    expect(actions[0].keys).toHaveLength(45);
    const tooMany = call('proposer_action', { action: 'ajouter_objectifs', pokemon: names(250) });
    await expect(tooMany).rejects.toThrow(/200 Pokémon au plus.*250/);
  });

  it.each([['❤️‍🔥', '❤️‍🔥'], ['👨‍👩‍👧', '👨‍👩‍👧'], ['🇫🇷', '🇫🇷'], ['🗼 Z-A', '🗼'], ['favoris', '📌'], [undefined, '📌']])('nouvelle liste, emoji « %s » : gardé en entier, sinon 📌', async (emoji, expected) => {
    const { actions } = await call('proposer_action', { action: 'creer_liste', liste: 'Préférés', pokemon: ['Évoli'], ...(emoji ? { emoji } : {}) });
    expect(actions[0]).toMatchObject({ name: 'Préférés', emoji: expected });
  });

  it('textes trop longs : coupés, jamais au milieu d\'un emoji (la synchro refuserait la fiche)', async () => {
    const long = `${'a'.repeat(39)}🔥🔥`;
    const list = await call('proposer_action', { action: 'creer_liste', liste: long, pokemon: ['Évoli'], resume: 'mot '.repeat(1250) });
    expect(list.actions[0]).toMatchObject({ name: 'a'.repeat(39) });
    expect(list.actions[0].label.length).toBeLessThanOrEqual(200);
    expect((await call('proposer_capture', { pokemon: 'Évoli', surnom: long })).actions[0].extra.nickname).toBe('a'.repeat(39));
    const hunt = await call('proposer_chasse', { pokemon: 'Évoli', jeu: 'sv', resume: `${'a'.repeat(199)}🔥` });
    expect(hunt.actions[0].label).toBe('a'.repeat(199));
  });

  it('meilleures_options : ce que la réponse ne détaille pas est compté (jeux, lieux, méthodes)', async () => {
    const s = store();
    const { out } = await call('meilleures_options', { pokemon: 'Léviator' }, s);
    const { main } = bestOptions(findPokemon('130')[0], await loadEncounters(), bestOptionsPrefs(s.settings));
    expect(main.length).toBeGreaterThan(8);
    expect(out.options.length + out.autres_jeux.length).toBe(main.length);
    expect(out.autres_jeux).toContainEqual(expect.stringMatching(/^RFVF \(1\/8/));
    out.options.forEach((o, i) => {
      expect(o.lieux.length + (o.autres_lieux || 0), o.jeu_id).toBe(main[i].locations.length);
      expect(o.autres_methodes?.length || 0, o.jeu_id).toBe(main[i].more?.length || 0);
    });
    // Rien à ajouter : rien d'annoncé.
    expect((await call('meilleures_options', { pokemon: 'Miraidon' }, s)).out.autres_jeux).toBeUndefined();
  });

  describe('ce_soir', () => {
    const time = minutes => formatDuration(minutes * 60000, { short: true });

    it('donne les sessions du classement de l\'app pour ce temps et ces consoles', async () => {
      const { out } = await call('ce_soir', { minutes: 120, consoles: ['3DS'] });
      expect(out).toMatchObject({ temps: time(120), consoles: ['3DS'] });
      expect(out.sessions.length).toBeGreaterThan(0);
      for (const x of out.sessions) {
        expect(['3ds', 'gb']).toContain(GAME_BY_ID[x.jeu_id].platform);
        expect(x.taux).toMatch(/^1\/\d+(,\d)?$/);
        expect(x.chance).toMatch(/%$/);
        expect(x.pokemon.length).toBeGreaterThan(0);
      }
      expect(out.sessions.flatMap(x => x.pokemon.map(p => p.cle))).not.toContain('25');
    });

    it('reprend le dernier choix de l\'écran, et laisse les méthodes masquées', async () => {
      const all = await call('ce_soir', {}, store({ ui: { tonight: { hours: 0.5, platforms: ['switch'] } } }));
      expect(all.out).toMatchObject({ temps: time(30), consoles: ['Switch'] });
      const hidden = all.out.sessions[0].methode_id;
      const s = store({ ui: {}, settings: { charm: true, myGames: [], charmGames: {}, hiddenMethods: [hidden] } });
      const less = await call('ce_soir', { consoles: ['switch'] }, s);
      expect(less.out.temps).toBe(time(60));
      expect(less.out.sessions.map(x => x.methode_id)).not.toContain(hidden);
      await expect(call('ce_soir', { consoles: ['PS5'] })).rejects.toThrow(/Console inconnue/);
    });

    it('espèce tirée au hasard par le jeu : signalée, elle seule', async () => {
      const s = store({ settings: { charm: true, myGames: ['pla'], charmGames: {}, hiddenMethods: [] } });
      const { out } = await call('ce_soir', { minutes: 60, consoles: ['switch'] }, s);
      expect(out.sessions.filter(x => x.espece_au_hasard).map(x => x.methode_id).sort()).toEqual(['pla_mmo', 'pla_mo']);
      expect(out.sessions.map(x => x.methode_id)).toContain('pla_wild');
    });

    it('Charme Chroma non déclaré : pas compté, ni ici ni avant la Banque, comme sur leurs écrans', async () => {
      const s = charm => store({ settings: { charm, myGames: [], charmGames: {}, hiddenMethods: [] } });
      const rate = charm => `1/${Math.round(oddsAt({ game: 'xy', method: 'chain_fishing', opts: {}, charm }, METHOD_BY_ID.chain_fishing.chain))}`;
      for (const charm of [false, true]) {
        const { out } = await call('ce_soir', { minutes: 60, consoles: ['3ds'] }, s(charm));
        expect(out.sessions.find(x => x.jeu_id === 'xy' && x.methode_id === 'chain_fishing').taux).toBe(rate(charm));
        const bank = (await call('priorites_banque', { limite: 50 }, s(charm))).out;
        expect(bank.bien_plus_faciles.total).toBe(bankPriorities(await loadEncounters(), { shinies: s(charm).shinies, prefs: huntPrefs(s(charm).settings) }).easier.length);
      }
      expect(rate(false)).not.toBe(rate(true));
    });
  });

  describe('recettes', () => {
    it('sandwich Brillance d\'un type : garniture et paires d\'Épices de l\'app', async () => {
      const { out } = await call('recettes', { sujet: 'brillance', type: 'Feu' });
      const fire = SPARKLING_SANDWICHES.find(r => r.type === 'fire');
      expect(out.recettes).toHaveLength(1);
      expect(out.recettes[0]).toMatchObject({ type: 'Feu', garnitures: '1 × Basilic', auras: ['Brillance Feu Nv. 3', 'Insigne Feu Nv. 3', 'Rencontre Feu Nv. 3'] });
      expect(out.recettes[0].epices_au_choix).toHaveLength(fire.pairs.length);
      expect(out.taux_apparition_massive_60_ko).toBe(`1/${Math.round(oddsAt({ game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling: 3 }, charm: true }, 60))}`);
    });

    it('sans Épice, Aura Œuf, donuts', async () => {
      const wild = await call('recettes', { sujet: 'rencontre', type: 'water' });
      expect(wild.out.recettes[0].libre).toMatchObject({ garnitures: '6 × Riz', provenance: 'testée en jeu' });
      const egg = await call('recettes', { sujet: 'oeuf' });
      expect(egg.out.recettes.map(r => r.numero)).toEqual([17, 25]);
      const donut = await call('recettes', { sujet: 'donut' });
      expect(donut.out.taux).toHaveLength(3);
      expect(donut.out.a_savoir).toMatch(/aléatoire/);
    });

    it('taux avec ou sans le Charme de l\'utilisateur, jeu par jeu', async () => {
      const s = store({ settings: { charm: true, myGames: [], charmGames: { sv: false }, hiddenMethods: [] } });
      const rate = (cfg, chain) => `1/${Math.round(oddsAt(cfg, chain))}`;
      const { out } = await call('recettes', { sujet: 'rencontre', type: 'fire' }, s);
      expect(out).toMatchObject({ charme_chroma: false, taux_apparition_massive_60_ko: rate({ game: 'sv', method: 'sv_wild', opts: { outbreak: true }, charm: false }, 60) });
      const donut = await call('recettes', { sujet: 'donut' }, s);
      expect(donut.out.charme_chroma).toBe(true);
      expect(donut.out.taux[2].taux).toBe(rate({ game: 'za', method: 'za_wild', opts: { sparkling: 3 }, charm: true }, 0));
    });

    it('sans type : la liste des 18 types', async () => {
      const { out } = await call('recettes', { sujet: 'brillance' });
      expect(out.recettes).toHaveLength(18);
      await expect(call('recettes', { sujet: 'brillance', type: 'lumière' })).rejects.toThrow(/Type inconnu/);
    });
  });

  describe('tutoriel', () => {
    it('étapes d\'une méthode, avec les taux calculés par l\'app', async () => {
      const { out } = await call('tutoriel', { methode: 'Masuda', jeu: 'Violet' });
      const guide = GUIDES.find(g => g.id === 'masuda');
      expect(out).toMatchObject({ titre: guide.title, etapes: guide.steps, preparation: guide.needs });
      expect(out.taux).toEqual(guide.odds.map(o => ({ cas: o.label, taux: `1/${Math.round(oddsAt(o.cfg, o.chain || 0))}` })));
    });

    it('par jeu, par titre, ou sans rien : la liste des tutos', async () => {
      const all = await call('tutoriel', {});
      expect(all.out.tutoriels).toHaveLength(GUIDES.length);
      const xy = await call('tutoriel', { jeu: 'XY' });
      expect(xy.out.tutoriels.length).toBeGreaterThan(1);
      expect(xy.out.tutoriels.every(t => t.jeux.includes('XY'))).toBe(true);
      expect((await call('tutoriel', { methode: 'Safari des Amis' })).out.titre).toBe(GUIDES.find(g => g.id === 'friend-safari').title);
      await expect(call('tutoriel', { methode: 'danse de la pluie' })).rejects.toThrow(/Aucun tuto.*Méthode Masuda/);
    });
  });

  describe('proposer_capture', () => {
    it('prépare la capture dictée, sans l\'enregistrer', async () => {
      const { out, actions } = await call('proposer_capture', { pokemon: 'Évoli', jeu: 'Violet', methode: 'masuda', rencontres: 312, ball: 'Hyper Ball', date: '2026-10-01', surnom: 'Rex' });
      expect(actions[0]).toMatchObject({ type: 'capture', key: '133', extra: { game: 'sv', method: 'masuda', count: 312, ball: 'hyperball', date: '2026-10-01', nickname: 'Rex' }, warnings: [] });
      expect(actions[0].extra.timestamp).toBe(timestampFromIso('2026-10-01'));
      expect(out).toMatchObject({ en_attente: true, pokemon: 'Évoli', jeu: 'ÉV', methode: 'Méthode Masuda' });
    });

    it('complète ce qui manque et le dit au modèle', async () => {
      const { out, actions } = await call('proposer_capture', { pokemon: 'Évoli' });
      expect(actions[0].extra).toMatchObject({ game: 'sv', method: 'sv_wild' });
      expect(actions[0].extra.date).toBe(todayIso());
      expect(out.non_precise).toEqual(['jeu', 'methode', 'rencontres', 'ball', 'date']);
      const unknown = await call('proposer_capture', { pokemon: 'Évoli', date: 'inconnue' });
      expect(unknown.actions[0].extra).toMatchObject({ date: '', timestamp: 0 });
    });

    describe('réglages, taux et sexe dits', () => {
      const settings = { charm: true, myGames: [], charmGames: {}, hiddenMethods: [] };
      const capture = args => call('proposer_capture', { pokemon: 'Évoli', jeu: 'Violet', ...args }, store({ settings }));
      const rate = (cfg, chain) => Math.round(oddsAt({ charm: true, ...cfg }, chain));

      it('sandwich et apparition massive : enregistrés, au taux du nombre de KO', async () => {
        const cfg = { game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling: 3 } };
        const { out, actions } = await capture({ methode: 'apparition massive', reglages: ['sandwich Brillance'], rencontres: 75 });
        expect(actions[0]).toMatchObject({ extra: { ...cfg, count: 75, odds: rate(cfg, 75) }, warnings: [] });
        expect(actions[0].extra).not.toHaveProperty('customOdds');
        expect(out).toMatchObject({ reglages: 'Brillance Nv. 3, Apparition massive', taux: `1/${rate(cfg, 75)}` });
        // Compteur non dit : le taux de départ, et la carte le signale.
        const start = await capture({ methode: 'apparition massive', reglages: ['Brillance Nv. 3'] });
        expect(start.actions[0]).toMatchObject({ extra: { odds: rate(cfg, 0) }, warnings: [expect.stringMatching(/taux de départ/)] });
        expect(rate(cfg, 0)).toBeGreaterThan(rate(cfg, 75));
      });

      it('chaîne : le taux et la chance d\'une chasse terminée au même compteur', async () => {
        for (const [methode, args] of [['radar', { jeu: 'xy', rencontres: 40 }], ['sv_wild', { reglages: ['apparition massive'], rencontres: 75 }], ['masuda', { rencontres: 312 }]]) {
          const { extra } = (await capture({ methode, ...args })).actions[0];
          const hunt = createHunt({ targetId: '133', game: extra.game, method: methode, opts: extra.opts, charm: true, count: extra.count });
          expect(extra, methode).toMatchObject({ odds: Math.round(huntOdds(hunt)), luck: huntLuck(hunt) });
        }
      });

      it('starter : le Charme Chroma ne compte pas', async () => {
        const { actions } = await capture({ pokemon: 'Poussifeu', jeu: 'ROSA', methode: 'Soft Reset', reglages: ['starter'], rencontres: 2000 });
        expect(actions[0].extra).toMatchObject({ opts: { gift: true }, odds: 4096 });
      });

      it('taux dit : gardé, et marqué « saisi à la main » s\'il diffère du calcul', async () => {
        const own = await capture({ methode: 'masuda', taux: 1000, rencontres: 312 });
        expect(own.actions[0].extra).toMatchObject({ odds: 1000, customOdds: 1000 });
        expect(own.actions[0].extra).not.toHaveProperty('luck'); // calculée avec ce taux : 312 / 1000
        expect(own.out.taux).toBe('1/1000');
        const same = await capture({ methode: 'masuda', taux: rate({ game: 'sv', method: 'masuda' }) });
        expect(same.actions[0].extra).not.toHaveProperty('customOdds');
        await expect(capture({ taux: -5 })).rejects.toThrow(/« taux ».*positif/);
      });

      it('sexe : la fiche de la femelle quand elle existe, sinon noté sur l\'exemplaire', async () => {
        for (const args of [{ pokemon: 'Pikachu', sexe: 'femelle' }, { pokemon: '25', sexe: 'femelle' }, { pokemon: 'Pikachu femelle' }]) {
          const { out, actions } = await capture(args);
          expect(actions[0].key).toBe('25-f');
          expect(actions[0].extra).not.toHaveProperty('gender');
          expect(out).toMatchObject({ pokemon: 'Pikachu ♀', sexe: 'femelle' });
        }
        for (const args of [{ pokemon: 'Gardevoir', sexe: 'femelle' }, { pokemon: 'Gardevoir femelle' }]) {
          expect((await capture(args)).actions[0]).toMatchObject({ key: '282', extra: { gender: 'f' } });
        }
        expect((await capture({ pokemon: 'Pikachu', sexe: 'mâle' })).actions[0]).toMatchObject({ key: '25', extra: { gender: 'm' } });
        expect((await capture({ pokemon: 'Nidoran', sexe: 'mâle' })).actions[0].key).toBe('32');
        expect((await capture({})).actions[0].extra).not.toHaveProperty('gender');
      });

      it('réglage inconnu : refusé, avec ceux de la méthode', async () => {
        await expect(capture({ methode: 'sandwich', reglages: ['Rencontre Nv. 2'] })).rejects.toThrow(/Réglage inconnu : « Rencontre Nv\. 2 ».*Brillance Nv\. 3.*Apparition massive/);
        await expect(capture({ methode: 'masuda', reglages: ['Brillance Nv. 3'] })).rejects.toThrow(/Méthode Masuda.*aucun réglage/);
      });
    });

    it('sans méthode : la même que « Nouvelle chasse », possible pour ce Pokémon', async () => {
      const method = async (pokemon, jeu) => (await call('proposer_capture', { pokemon, jeu })).actions[0].extra.method;
      expect(await method('Évoli', 'Épée')).toBe('masuda');
      expect(await method('Pikachu', 'xy')).toBe('radar');
      for (const [pokemon, jeu] of [['Lugia', 'HeartGold'], ['Rayquaza', 'usum'], ['Dialga', 'bdsp'], ['Mewtwo', 'letsgo']]) expect(await method(pokemon, jeu)).toBe('reset');
    });

    it('distribution : possible dans tous les jeux', async () => {
      const { actions } = await call('proposer_capture', { pokemon: 'Miraidon', jeu: 'sv', methode: 'distribution' });
      expect(actions[0].extra.method).toBe('event');
    });

    it('distribution d\'un Pokémon qui ne se chasse pas : provisoire, comme depuis l\'Agenda, et sans « vérifie le jeu »', async () => {
      const zarude = await call('proposer_capture', { pokemon: 'Zarude', jeu: 'Épée', methode: 'distribution' });
      expect(zarude.actions[0]).toMatchObject({ extra: { game: 'swsh', method: 'event', provisional: true }, warnings: [] });
      expect(zarude.out).toMatchObject({ provisoire: true });
      expect(zarude.out.alertes).toBeUndefined();
      // Chassable dans ce jeu : ce n'est qu'un exemplaire de plus.
      const { out, actions } = await call('proposer_capture', { pokemon: 'Magicarpe', jeu: 'sv', methode: 'distribution' });
      expect(actions[0].extra.provisional).toBeUndefined();
      expect(out.provisoire).toBeUndefined();
    });

    it('refuse une date impossible, alerte sur un Shiny Lock ou une chasse en cours', async () => {
      await expect(call('proposer_capture', { pokemon: 'Évoli', date: '2026-02-31' })).rejects.toThrow(/date/i);
      await expect(call('proposer_capture', { pokemon: 'Évoli', date: '2999-01-01' })).rejects.toThrow(/futur/);
      const lock = await call('proposer_capture', { pokemon: 'Zacian', jeu: 'swsh' });
      expect(lock.actions[0].warnings[0]).toMatch(/Shiny Lock/);
      const absent = await call('proposer_capture', { pokemon: 'Ponchiot', jeu: 'bdsp' });
      expect(absent.actions[0].warnings[0]).toContain(`pas dans ${GAME_BY_ID.bdsp.short}`);
      const hunt = await call('proposer_capture', { pokemon: 'Ponchiot', jeu: 'bw' });
      expect(hunt.actions[0].warnings[0]).toMatch(/Shiny trouvé/);
      expect(hunt.out.alertes).toEqual(hunt.actions[0].warnings);
    });

    it('chasse en cours dans un autre jeu : l\'alerte nomme ce jeu, sans renvoyer vers son bouton', async () => {
      const [hunt] = store().hunts;
      const warnings = async (hunts, jeu) => (await call('proposer_capture', { pokemon: 'Ponchiot', jeu }, store({ hunts }))).actions[0].warnings;
      expect(await warnings([hunt], 'xy')).toEqual([`Ta chasse en cours pour Ponchiot est dans ${GAME_BY_ID.bw.short} (40 rencontres) : vérifie le jeu.`]);
      // Une chasse dans chaque jeu : c'est celle du jeu dit qui compte.
      const both = [hunt, { ...hunt, id: 'h2', game: 'xy', count: 7 }];
      expect(await warnings(both, 'xy')).toEqual([expect.stringMatching(/^Une chasse est en cours pour Ponchiot \(7 rencontres\).*Shiny trouvé/)]);
      expect(await warnings([{ ...hunt, status: 'done' }], 'xy')).toEqual([]);
    });

    it('compteurs dans l\'unité des écrans : des œufs, des KO, pas des « rencontres »', async () => {
      const [hunt] = store().hunts;
      const s = store({
        hunts: [{ ...hunt, targetId: '133', game: 'sv', method: 'masuda', count: 41 }, { ...hunt, id: 'h2', targetId: '25', game: 'sv', method: 'sv_wild', opts: { outbreak: true }, count: 75 }],
        catches: [{ id: 'c1', key: '25', date: '2026-10-01', game: 'bw', method: 'egg', count: 1200, odds: 8192, timestamp: 1 }]
      });
      expect((await call('proposer_capture', { pokemon: 'Évoli', jeu: 'sv' }, s)).actions[0].warnings).toEqual([expect.stringContaining('(41 œufs)')]);
      expect((await call('mes_chasses', {}, s)).out.en_cours.map(h => h.compteur)).toEqual(['41 œufs', '75 KO']);
      expect((await call('captures_recentes', {}, s)).out.captures[0].compteur).toBe(countOf(1200, 'œufs'));
      expect(buildContext(s, '')).toMatch(/Chasses en cours : .*41 œufs.*75 KO/);
    });

    it('déjà enregistré ce jour-là dans ce jeu : la carte le dit', async () => {
      const warnings = async (args, s) => (await call('proposer_capture', { pokemon: 'Pikachu', jeu: 'sv', ...args }, s)).actions[0].warnings;
      expect(await warnings({ date: '2026-10-01' })).toEqual([`Déjà enregistré le ${formatDate('2026-10-01')} dans ce jeu.`]);
      expect(await warnings({}, store({ catches: [{ id: 'c1', key: '25', date: todayIso(), game: 'sv' }] }))).toEqual(['Déjà enregistré aujourd\'hui dans ce jeu.']);
      for (const other of [{ date: '2026-10-02' }, { date: '2026-10-01', jeu: 'xy' }, { date: '2026-10-01', pokemon: 'Raichu' }]) expect(await warnings(other)).toEqual([]);
      expect(await warnings({ date: 'inconnue' }, store({ catches: [{ id: 'c1', key: '25', date: '', game: 'sv' }] }))).toEqual([]);
    });

    it('méthode impossible pour ce Pokémon : la carte avertit, sauf si sa pré-évolution s\'obtient ainsi', async () => {
      const capture = (pokemon, jeu, methode) => call('proposer_capture', { pokemon, jeu, methode });
      const egg = await capture('Artikodin', 'Épée', 'masuda');
      expect(egg.actions[0].warnings).toEqual([expect.stringMatching(/^Artikodin ne se reproduit pas.*Vérifie la méthode\.$/)]);
      expect(egg.out.alertes).toEqual(egg.actions[0].warnings);
      expect((await capture('Ptéra', 'xy', 'Safari des Amis')).actions[0].warnings).toEqual([expect.stringMatching(/Safari des Amis.*aucun lieu connu pour Ptéra dans XY.*Vérifie la méthode\.$/)]);
      // Dracolosse : Draco vit au Safari des Amis, puis il évolue.
      for (const [pokemon, jeu, methode] of [['Dracolosse', 'xy', 'Safari des Amis'], ['Pichu', 'sv', 'œufs'], ['Pikachu', 'swsh', 'Soft Reset'], ['Miraidon', 'sv', 'distribution'], ['Évoli', 'pogo', 'go_cday']]) {
        expect((await capture(pokemon, jeu, methode)).actions[0].warnings, `${pokemon} ${methode}`).toEqual([]);
      }
    });
  });

  it('le contexte de départ résume la collection et les règles', () => {
    const ctx = buildContext(store({ settings: { charm: false, myGames: ['xy'], charmGames: { xy: true }, defaultGame: 'sv' } }), 'Pas de Pokémon GO.', { webSearch: true });
    expect(ctx).toMatch(/Jeux possédés : XY \(avec Charme Chroma\)/);
    expect(ctx).toMatch(/25 février 2027/);
    expect(ctx).toMatch(/recherche web/);
    expect(ctx).toMatch(/Pas de Pokémon GO\./);
    expect(buildContext(store(), '')).toMatch(/pas accès au web/);
  });

  it('mêmes règles de collection que les écrans : à son ID, sans échange, Pokémon GO à part, distribution provisoire', async () => {
    const ctx = buildContext(store(), '');
    expect(ctx).toMatch(/shiny doit porter l'ID de l'utilisateur.*ne conseille pas d'échange/);
    expect(ctx).toMatch(/ne conseille pas.*élevage avec un parent shiny/);
    expect(ctx).toMatch(/Shiny Lock reçu par distribution.*« provisoire »/);
    expect(ctx).toMatch(/Pokémon GO.*living dex/);
    // Aucun outil ne suggère l'inverse.
    expect(JSON.stringify(TOOL_DEFS)).not.toMatch(/échange/);
    const none = await call('meilleures_options', { pokemon: 'Méga-Zygarde' });
    expect(none.out.a_savoir).toMatch(/aucune façon de le chasser/);
    expect(none.out.a_savoir).not.toMatch(/échange/);
    expect((await call('priorites_banque', {})).out.a_savoir).not.toMatch(/échange/);
  });
});
