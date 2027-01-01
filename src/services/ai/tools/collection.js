// Outils de lecture de la collection : Pokémon, shiny manquants, chasses, captures.
/** @import { Tool } from './types.js' */
import { MAIN_DEX, POKEDEX, getPokemon, gamesFor } from '../../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID, unitOf } from '../../../data/methods.js';
import { REGIONS, POKEMON_TYPES, BALL_BY_ID } from '../../../data/constants.js';
import { otherForms } from '../../../domain/family.js';
import { countOf } from '../../../lib/format.js';
import { clampInt } from './validate.js';
import { adviseName, cite, findPokemon, describePokemon, huntSummary, regionName } from './lookup.js';
import { resolveGame, resolveRegion, resolveType } from './resolve.js';

/** @type {Tool} */
export const chercherPokemon = {
  name: 'chercher_pokemon',
  description: 'Cherche un Pokémon par nom français ou anglais, ou par numéro. Renvoie sa clé interne, ses types, sa région, les jeux où il est disponible et si l\'utilisateur l\'a déjà en shiny. « autres_formes » : les autres fiches de l\'espèce (couleur, région, Méga-Évolution, femelle…) ; prends la clé de celle dont parle l\'utilisateur.',
  schema: {
    type: 'object',
    properties: { nom: { type: 'string', description: 'Nom (FR ou EN) ou numéro du Pokédex national' } },
    required: ['nom']
  },
  async run(args, { s }) {
    const found = findPokemon(args.nom, { all: true });
    if (!found.length) return { resultats: [], message: `Aucun Pokémon trouvé. ${adviseName(args.nom)}` };
    const oneSpecies = found.every(p => p.baseId === found[0].baseId);
    const others = oneSpecies ? otherForms(found[0]).filter(p => !found.includes(p)) : [];
    return { resultats: found.map(p => describePokemon(p, s)), autres_formes: cite(others) || undefined };
  }
};

/** @type {Tool} */
export const pokemonManquants = {
  name: 'pokemon_manquants',
  description: 'Liste les Pokémon que l\'utilisateur n\'a pas encore en shiny, avec des filtres facultatifs. Vérifie « filtres » dans la réponse : ce sont ceux qui ont été appliqués. « shiny_lock_partout » : impossible à chasser, dans aucun jeu.',
  schema: {
    type: 'object',
    properties: {
      region: { type: 'string', description: `Région : ${REGIONS.map(r => r.id).join(', ')} (ou son nom français)` },
      type: { type: 'string', description: `Type : ${POKEMON_TYPES.map(t => t.id).join(', ')} (ou son nom français)` },
      jeu: { type: 'string', description: 'Jeu (identifiant ou nom) : seulement les Pokémon disponibles (et non Shiny Lock) dans ce jeu' },
      objectifs_seulement: { type: 'boolean', description: 'Seulement ceux marqués comme objectifs' },
      limite: { type: 'integer', description: 'Nombre maximum de résultats (30 par défaut, 100 au plus)' }
    }
  },
  async run(args, { s }) {
    const limite = clampInt(args.limite, 30, 100);
    const region = args.region ? resolveRegion(args.region) : null;
    const type = args.type ? resolveType(args.type) : null;
    const jeu = args.jeu ? resolveGame(args.jeu) : null;
    // Pokémon GO n'a pas de Pokédex connu : répondre 0 ferait croire qu'il n'y manque rien.
    if (jeu && !jeu.dexes) throw new Error(`L'app ne sait pas quels Pokémon sont dans « ${jeu.name} » : dis-le à l'utilisateur. Sans « jeu », la liste donne tous ses manquants.`);
    // Un objectif peut être une variante (Méga-Évolution, femelle…), comme dans l'onglet Objectifs.
    const pool = args.objectifs_seulement ? POKEDEX : MAIN_DEX;
    const matching = pool.filter(p => (!region || p.region === region.id)
      && (!type || p.types.includes(type.id))
      && (!args.objectifs_seulement || s.wishlist[p.key])
      && (!jeu || (gamesFor(p).some(g => g.id === jeu.id) && !isLockedIn(p, jeu.id))));
    const list = matching.filter(p => !s.shinies[p.key]);
    return {
      filtres: { region: region?.name, type: type?.name, jeu: jeu?.name, objectifs_seulement: args.objectifs_seulement || undefined },
      total_correspondants: matching.length,
      total_manquants: list.length,
      dont_shiny_lock_partout: list.filter(p => p.isShinyLocked).length || undefined,
      affiches: Math.min(limite, list.length),
      pokemon: list.slice(0, limite).map(p => ({ cle: p.key, nom: p.name, numero: p.id, region: regionName(p.region), shiny_lock_partout: p.isShinyLocked || undefined }))
    };
  }
};

/** @type {Tool} */
export const mesChasses = {
  name: 'mes_chasses',
  description: 'Chasses en cours (compteur, taux actuel, chance cumulée, durée) et dernières chasses terminées.',
  schema: { type: 'object', properties: {} },
  async run(args, { s }) {
    const active = s.hunts.filter(h => h.status === 'active').sort((a, b) => b.updatedAt - a.updatedAt);
    const done = s.hunts.filter(h => h.status === 'done').sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0)).slice(0, 5);
    return { en_cours: active.map(huntSummary), terminees_recemment: done.map(huntSummary) };
  }
};

/** @type {Tool} */
export const capturesRecentes = {
  name: 'captures_recentes',
  description: 'Derniers shiny capturés par l\'utilisateur, avec jeu, méthode, compteur et date.',
  schema: {
    type: 'object',
    properties: { limite: { type: 'integer', description: 'Nombre de captures (10 par défaut, 50 au plus)' } }
  },
  async run(args, { s }) {
    const limite = clampInt(args.limite, 10, 50);
    const recent = [...s.catches].sort((a, b) => b.timestamp - a.timestamp).slice(0, limite);
    return {
      total_captures: s.catches.length,
      captures: recent.map(c => ({
        pokemon: getPokemon(c.key)?.name || c.key,
        date: c.date || null,
        jeu: GAME_BY_ID[c.game]?.short || null,
        methode: METHOD_BY_ID[c.method]?.name || null,
        compteur: c.count ? countOf(c.count, unitOf(c)) : null,
        taux: c.odds ? `1/${c.odds}` : null,
        ball: BALL_BY_ID[c.ball]?.name || null,
        surnom: c.nickname || undefined,
        provisoire: c.provisional || undefined
      }))
    };
  }
};
