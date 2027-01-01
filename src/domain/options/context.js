// Brique commune des options de chasse : lieux du Pokémon, règles de blocage, taux et versions.
/** @import { BestOption, EncounterData, OddsConfig } from '../types.js' */
/** @import { BestOptionsPrefs } from '../settings.js' */
/** @import { Pokemon } from '../../data/pokedex.js' */
/** @import { Place } from '../places.js' */
import { femaleNote, femaleShare, femaleVersions } from '../../data/females.js';
import { alwaysShiny, neverShiny } from '../../data/fixed.js';
import { formDraw } from '../../data/formDraws.js';
import { isLockedIn } from '../../data/games.js';
import { METHOD_BY_ID } from '../../data/methods.js';
import { oddsAt } from '../../data/odds.js';
import { isAvailableIn } from '../../data/pokedex.js';
import { formNoteIn } from '../../data/variantPlaces.js';
import { frSpaces } from '../../lib/format.js';
import { placeKey, placeNames, placesOf, versionNames, versionsOf } from '../places.js';

/**
 * Description d'une option à ajouter.
 * @typedef {object} OptionInfo
 * @property {string} label
 * @property {Place[]} [places] Lieux concernés (noms et versions en sont déduits).
 * @property {string[]} [locations] Noms de lieux, à la place de ceux de `places`.
 * @property {string[] | null} [versions]
 * @property {string | null} [note]
 * @property {number} [chain] Chaîne retenue pour le taux affiché (par défaut : la meilleure).
 * @property {number} [share] Un individu sur combien convient (genre, évolution au hasard).
 * @property {number} [perHour] Essais par heure, quand ils sont bien plus lents que d'habitude avec cette méthode.
 * @property {boolean} [guaranteed]
 * @property {boolean} [aside]
 */

/**
 * Contexte d'un calcul d'options pour un Pokémon.
 * @typedef {object} OptionContext
 * @property {Pokemon} p
 * @property {string} key Clé des lieux : espèce ou forme régionale.
 * @property {EncounterData} data
 * @property {Set<string>} hidden Méthodes masquées par l'utilisateur.
 * @property {BestOption[]} options
 * @property {string[]} games Jeux où l'on connaît des lieux.
 * @property {(game: string, test?: (mode: string) => boolean) => Place[]} at Lieux chassables (sans les rencontres jamais ou toujours shiny).
 * @property {(game: string, cfg: Partial<OddsConfig> & { method: string }, info: OptionInfo) => void} add
 */

/** Filtre de modes de rencontre : `modes('walk', 'surf')`. */
export const modes = (...list) => mode => list.includes(mode);

/**
 * @param {Pokemon} p
 * @param {EncounterData} data
 * @param {BestOptionsPrefs} prefs
 * @returns {OptionContext}
 */
export function optionContext(p, data, prefs) {
  const places = placesOf(data, p);
  const key = placeKey(p);
  const charmFor = prefs.charmFor || (() => true);
  /** @type {BestOption[]} */
  const options = [];
  return {
    p, key, data, options,
    hidden: prefs.hidden || new Set(),
    games: Object.keys(places),
    at: (game, test = () => true) => (places[game] || []).filter(x => test(x.mode) && !neverShiny(game, x.mode, key) && !alwaysShiny(game, x.mode, key, x.name)),
    add: (game, cfg, { label, places: found = [], locations, versions, note = null, chain, ...flags }) => {
      if (isLockedIn(p, game) || !isAvailableIn(p, game)) return;
      const full = { game, opts: {}, ...cfg, charm: cfg.charm ?? charmFor(game) };
      const imposed = femaleVersions(p, full);
      if (imposed === 0) return; // toujours un mâle
      const only = imposed ? versionNames(game, imposed) : versions || (found.length ? versionsOf(game, found) : null);
      const females = femaleShare(p, full);
      const draw = formDraw(p, full);
      const share = (flags.share || 1) * females * (draw?.share || 1);
      const text = [note, formNoteIn(p, game), draw?.note, females > 1 && femaleNote(females)].filter(Boolean).join(' ');
      options.push({
        game, cfg: full, odds: oddsAt(full, chain ?? METHOD_BY_ID[full.method]?.chain ?? 0), label: frSpaces(label),
        locations: locations || placeNames(game, found), note: frSpaces(text) || null, ...(only ? { versions: only } : {}), ...flags,
        ...(share > 1 ? { share } : {})
      });
    }
  };
}
