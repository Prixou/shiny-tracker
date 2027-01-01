// Explications de la fiche et de l'assistant : pourquoi un Pokémon ne se chasse pas (Shiny Lock, distribution, Méga-Évolution…),
// et ce que l'app ne peut pas garantir d'une forme.
/** @import { BestOption, EncounterData } from './types.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { GAME_BY_ID, GAMES } from '../data/games.js';
import { getPokemon } from '../data/pokedex.js';
import { CHANGES_FORM, WILD_FORM } from '../data/variantPlaces.js';
import { frSpaces, joinNames } from '../lib/format.js';
import { knowsPlaces } from './places.js';

// Récompenses shiny de Pokémon HOME (application mobile) : Pokédex à compléter pour les recevoir.
/** @type {Record<number, string>} */
const HOME_REWARDS = {
  490: 'le Pokédex de Sinnoh de Diamant Étincelant / Perle Scintillante',
  647: 'les Pokédex de Galar, d\'Isolarmure et de Couronneige (Épée / Bouclier)',
  648: 'les Pokédex de Paldea, de Septentria et de l\'Institut Myrtille (Écarlate / Violet)',
  721: 'les trois Pokédex de Légendes Pokémon : Z-A',
  808: 'le Pokédex de Kanto de Let\'s Go, Pikachu / Évoli',
  905: 'le Pokédex de Hisui de Légendes Pokémon : Arceus'
};

const DEOXYS_SPEED = 'Seul Émeraude le donne sous cette forme, avec un Ticketaurora qui n\'est plus distribué. Chasse Deoxys dans Rouge Feu / Vert Feuille, '
  + 'puis envoie-le dans Écarlate / Violet par Pokémon HOME : la Météorite, aux enchères de Porto Marinada (extension Le Disque Indigo), change sa forme.';

/** @param {Pokemon} p */
function reason(p) {
  const species = getPokemon(String(p.baseId))?.name;
  if (p.variantKind === 'mega') return `Une Méga-Évolution garde la couleur du Pokémon : il te faut un ${species} shiny.`;
  if (p.variantKind === 'gmax') return `Une forme Gigamax garde la couleur du Pokémon : il te faut un ${species} shiny capable de Gigamaxer.`;
  const reward = !p.isForm && HOME_REWARDS[p.baseId]
    ? `Offert shiny par Pokémon HOME (application mobile, Cadeaux Mystère) quand tu complètes ${HOME_REWARDS[p.baseId]}. Son Dresseur est « HOME » : il ne porte pas ton ID.`
    : null;
  if (p.key === 'v-deoxys-speed') return DEOXYS_SPEED;
  if (p.isShinyLocked) return `Shiny Lock : aucun jeu ne permet de le chasser. ${reward || 'Seule une distribution officielle peut le donner chromatique.'}`;
  if (reward) return reward;
  if (p.isMythical) return 'Fabuleux : shiny seulement par distribution officielle ou dans Pokémon GO (évènements).';
  return null;
}

/**
 * Pourquoi ce Pokémon ne se chasse pas, et comment l'obtenir quand même (null : aucune raison connue).
 * @param {Pokemon | null | undefined} p
 * @returns {string | null}
 */
export function whyNoHunt(p) {
  const text = p && reason(p);
  return text ? frSpaces(text) : null;
}

/**
 * À savoir avant de chasser une forme : un jeu n'a que l'une de ses sœurs, elle se change après la capture, ou l'app ne connaît que
 * les lieux de son espèce (null : rien à signaler).
 * @param {Pokemon} p
 * @param {EncounterData | null} data
 * @param {Array<BestOption & { more?: BestOption[] }>} options Les options montrées.
 * @param {string} [gameId] Le seul jeu dont il est question (une chasse) ; absent : tous (la fiche).
 * @returns {string | null}
 */
export function formCaution(p, data, options, gameId) {
  const wild = Object.entries(WILD_FORM[p.key] || {}).filter(([g]) => !gameId || g === gameId);
  if (wild.length) return `Dans ${joinNames(wild.map(([g]) => GAME_BY_ID[g].short))}, on rencontre ${getPokemon(wild[0][1]).name}, pas cette forme.`;
  if (p.variantKind !== 'form') return null;
  if (CHANGES_FORM.has(p.baseId)) return frSpaces('Sa forme se change après la capture : chasse l\'espèce, puis change-la.');
  /** @param {BestOption} o */
  const isDoubtful = o => {
    const hunted = o.via ? getPokemon(o.via) : p;
    return o.locations.length > 0 && hunted.variantKind === 'form' && !CHANGES_FORM.has(hunted.baseId) && !knowsPlaces(data, hunted, o.game);
  };
  const games = GAMES.filter(g => options.some(o => o.game === g.id && [o, ...(o.more || [])].some(isDoubtful)));
  return games.length ? frSpaces(`Lieux de l'espèce dans ${joinNames(games.map(g => g.short))} : cette forme n'y apparaît pas forcément.`) : null;
}
