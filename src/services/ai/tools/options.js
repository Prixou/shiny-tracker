// Façons de chasser un Pokémon, vues par les outils : celles que l'app conseille, et le Pokémon qu'elles font chasser.
/** @import { BestOption, EncounterData, OddsConfig } from '../../../domain/types.js' */
/** @import { BestOptionsPrefs } from '../../../domain/settings.js' */
/** @import { Pokemon } from '../../../data/pokedex.js' */
import { isWildMode } from '../../../data/encounterMethods.js';
import { charmAvailable } from '../../../data/odds.js';
import { getPokemon } from '../../../data/pokedex.js';
import { actionOdds, bestOptions, huntOptions, perAction } from '../../../domain/bestOptions.js';
import { hasOwnPlaces, placesOf } from '../../../domain/places.js';
import { fmtOdds } from '../../../lib/format.js';

/**
 * Option de l'app, avec ce qu'elle peut préciser : `via`, la pré-évolution à chasser puis à faire évoluer ; `aside`, une
 * rencontre au hasard, jamais conseillée ; `versions`, les seules versions où elle existe ; `more`, les autres méthodes du jeu.
 * @typedef {BestOption & { via?: string, aside?: boolean, versions?: string[] | null, more?: HuntOption[] }} HuntOption
 */

/** @type {Set<string>} */
const NOTHING_HIDDEN = new Set();

/**
 * Méga-Évolution et Gigamax : on chasse l'espèce, puis on la transforme.
 * @param {Pokemon} p
 * @returns {Pokemon}
 */
export const huntedSpecies = p => (p.variantKind === 'mega' || p.variantKind === 'gmax' ? getPokemon(p.baseId) || p : p);

/**
 * Ce que l'app ne peut pas garantir d'une variante : ses options sont celles de l'espèce, sauf si ses lieux sont connus.
 * @param {Pokemon} p
 * @param {Pokemon} species
 * @returns {string | null}
 */
export function aboutForm(p, species) {
  if (species !== p) return `${p.name} garde la couleur du Pokémon transformé : il faut un ${species.name} shiny${p.variantKind === 'gmax' ? ' capable de Gigamaxer' : ''}.`;
  return p.variantKind === 'form' && !hasOwnPlaces(p) ? 'Lieux et taux de l\'espèce : cette forme n\'apparaît pas forcément partout.' : null;
}

/**
 * La pré-évolution que cette option fait chasser (null : le Pokémon lui-même).
 * @param {HuntOption | null | undefined} o
 * @returns {Pokemon | null}
 */
export const preEvolution = o => (o?.via && getPokemon(o.via)) || null;

/**
 * Taux d'une option. Une horde montre cinq Pokémon : `taux` vaut pour chacun, `taux_par_rencontre` pour la horde entière.
 * @param {HuntOption} o
 * @returns {{ taux: string, pokemon_par_rencontre?: number, taux_par_rencontre?: string }}
 */
export const ratesOf = o => ({
  taux: fmtOdds(o.odds),
  ...(perAction(o) > 1 ? { pokemon_par_rencontre: perAction(o), taux_par_rencontre: fmtOdds(actionOdds(o)) } : {})
});

/** Le même taux que sur les écrans : « 1/512 », « 1/820 par horde ». @param {HuntOption} o */
export const rateText = o => `${fmtOdds(actionOdds(o))}${perAction(o) > 1 ? ' par horde' : ''}`;

/** Le Charme Chroma change-t-il le taux de cette chasse ? Jamais pour un Pokémon offert, par exemple. @param {OddsConfig} cfg */
export const charmCounts = cfg => !!cfg.charm && charmAvailable(cfg.game, cfg.method, cfg.opts);

/** « Poké Radar (chaîne 40), X seulement ». @param {HuntOption} o */
export const optionLabel = o => [o.label, o.versions && `${o.versions.join(' / ')} seulement`].filter(Boolean).join(', ');

// Méthodes qui dépendent de l'heure, de la saison, de la météo… : au Poké Radar, dans les herbes seulement ; une chaîne d'appels
// à l'aide commence par une rencontre ordinaire.
/** @type {Record<string, (mode: string) => boolean>} */
const CONDITIONAL = { wild: isWildMode, radar: mode => mode === 'walk', sos: mode => isWildMode(mode) && !mode.startsWith('sos') };

/**
 * Lieux d'une option. Là où sa meilleure chance d'apparition demande une condition, les deux sont dites comme sur la Carte :
 * « Route 29 · 30 % (la nuit) », « Forêt Vestigion (Platine) · 4 % (cartouche Rouge Feu) ».
 * @param {HuntOption} o
 * @param {Pokemon} hunted
 * @param {EncounterData} data
 * @returns {string[]}
 */
export function placesText(o, hunted, data) {
  const concerned = CONDITIONAL[o.cfg.method];
  const rows = concerned ? (placesOf(data, hunted)[o.game] || []).filter(x => concerned(x.mode)) : [];
  return o.locations.map(name => {
    const here = rows.filter(x => name === x.name || name.startsWith(`${x.name} (`));
    if (!here.length || here.some(x => !x.when)) return name;
    const top = here.reduce((a, b) => (b.chance > a.chance ? b : a));
    return `${name} · ${top.chance} % (${top.when})`;
  });
}

/** Une seule option par méthode, la première. @param {HuntOption[]} list */
const oncePerMethod = list => list.filter((o, i) => list.findIndex(x => x.cfg.method === o.cfg.method) === i);

/**
 * Façons de chasser un Pokémon dans un jeu.
 * @param {Pokemon} p
 * @param {string} game
 * @param {EncounterData} data
 * @param {BestOptionsPrefs} prefs
 * @returns {{ advised: HuntOption[], known: HuntOption[], elsewhere: HuntOption[] }} `advised` : méthodes que l'app peut
 *   conseiller, sa préférée d'abord ; `known` : toutes celles qu'elle connaît, même masquées ou au hasard ; `elsewhere` : la
 *   meilleure option de chaque autre jeu, ceux de l'utilisateur d'abord.
 */
export function optionsIn(p, game, data, prefs) {
  const ranked = hidden => {
    const { main, others, extra } = bestOptions(p, data, { ...prefs, hidden, owns: id => id === game || prefs.owns(id) });
    return /** @type {HuntOption[]} */ ([...main, ...others, ...extra]);
  };
  const inGame = list => list.filter(o => o.game === game).flatMap(o => [o, ...(o.more || [])]);
  const shown = ranked(prefs.hidden);
  /** @type {HuntOption[]} */
  const all = huntOptions(p, data, { ...prefs, hidden: NOTHING_HIDDEN }, { all: true });
  const known = [...inGame(ranked(NOTHING_HIDDEN)), ...inGame(all).sort((a, b) => Number(!!a.aside) - Number(!!b.aside) || a.odds - b.odds)];
  return {
    advised: oncePerMethod([...inGame(shown), ...known.filter(o => !o.aside && !prefs.hidden.has(o.cfg.method))]),
    known,
    elsewhere: shown.filter(o => o.game !== game)
  };
}
