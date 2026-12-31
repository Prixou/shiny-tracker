// Explication affichée quand aucune chasse n'existe pour un Pokémon (Shiny Lock, distribution, Méga-Évolution…).
/** @import { Pokemon } from '../data/pokedex.js' */
import { getPokemon } from '../data/pokedex.js';
import { frSpaces } from '../lib/format.js';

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

/** @param {Pokemon} p */
function reason(p) {
  const species = getPokemon(String(p.baseId))?.name;
  if (p.variantKind === 'mega') return `Une Méga-Évolution garde la couleur du Pokémon : il te faut un ${species} shiny.`;
  if (p.variantKind === 'gmax') return `Une forme Gigamax garde la couleur du Pokémon : il te faut un ${species} shiny capable de Gigamaxer.`;
  const reward = !p.isForm && HOME_REWARDS[p.baseId]
    ? `Offert shiny par Pokémon HOME (application mobile, Cadeaux Mystère) quand tu complètes ${HOME_REWARDS[p.baseId]}. Son Dresseur est « HOME » : il ne porte pas ton ID.`
    : null;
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
