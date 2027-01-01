// Outils de conseil de chasse : meilleures options, jeux, priorités avant la Banque.
/** @import { Game } from '../../../data/games.js' */
/** @import { Method } from '../../../data/methods.js' */
/** @import { Pokemon } from '../../../data/pokedex.js' */
/** @import { BankPriority } from '../../../domain/bank.js' */
/** @import { EncounterData } from '../../../domain/types.js' */
/** @import { HuntOption } from './options.js' */
/** @import { Tool } from './types.js' */
import { GAME_BY_ID } from '../../../data/games.js';
import { gameMethods } from '../../../data/methods.js';
import { charmAvailable, oddsAt } from '../../../data/odds.js';
import { isAvailableIn } from '../../../data/pokedex.js';
import { bestOptions } from '../../../domain/bestOptions.js';
import { optionPlaces } from '../../../domain/options/places.js';
import { bestOptionsPrefs, huntPrefs, myGamesSet } from '../../../domain/settings.js';
import { BANK_DEADLINE_SHORT, EXCLUSIVE_NOTES, bankDaysLeft, bankOpen, bankSteps, homeTransfer } from '../../../domain/bank.js';
import { whyNoHunt } from '../../../domain/tips.js';
import { fmtOdds } from '../../../lib/format.js';
import { spreadSteps } from '../../../lib/steps.js';
import { loadEncounters } from '../../encounters.js';
import { clampInt } from './validate.js';
import { resolveOne } from './lookup.js';
import { aboutForm, charmCounts, huntedSpecies, optionLabel, preEvolution, rateText, ratesOf } from './options.js';
import { resolveGame } from './resolve.js';

// Jeux, puis lieux de chaque jeu, détaillés au plus : la réponse dit toujours ce qu'elle laisse de côté.
const GAMES_SHOWN = 8;
const PLACES_SHOWN = 8;

/** @param {HuntOption} o @param {Pokemon} species @param {EncounterData} data */
function describeOption(o, species, data) {
  const g = GAME_BY_ID[o.game];
  const from = preEvolution(o);
  return {
    jeu: g?.name || o.game,
    jeu_id: o.game,
    plateforme: g?.platform,
    versions: o.versions || undefined,
    pokemon_a_chasser: from?.name,
    methode: o.label,
    methode_id: o.cfg.method,
    ...ratesOf(o),
    lieux: optionPlaces(o, from || species, data).slice(0, PLACES_SHOWN),
    autres_lieux: Math.max(0, o.locations.length - PLACES_SHOWN) || undefined,
    remarque: o.note || undefined,
    autres_methodes: o.more?.length ? o.more.map(x => `${optionLabel(x)} (${rateText(x)})`) : undefined,
    charme_chroma_compte: charmCounts(o.cfg),
    transfert_home: homeTransfer(o.game)
  };
}

/**
 * Ce qu'il faut savoir en plus des options.
 * @param {Pokemon} p
 * @param {Pokemon} species
 * @param {EncounterData} data
 * @param {{ mine: HuntOption[], others: HuntOption[] }} options
 * @returns {string | undefined}
 */
function aboutOptions(p, species, data, { mine, others }) {
  if (p.isShinyLocked) return whyNoHunt(p);
  return [
    aboutForm(p, species, data, [...mine, ...others]),
    !mine.length && (others.length ? 'Aucune option dans ses jeux.'
      : whyNoHunt(species) || 'Hors Pokémon GO, l\'app ne connaît aucune façon de le chasser : reste une distribution, ou l\'évolution d\'un autre shiny.')
  ].filter(Boolean).join(' ') || undefined;
}

/** @type {Tool} */
export const meilleuresOptions = {
  name: 'meilleures_options',
  description: 'Meilleures façons d\'obtenir un Pokémon en shiny, classées par taux, avec le jeu, la méthode, le taux, les lieux et si le Pokémon pourra aller dans Pokémon HOME. « pokemon_a_chasser » : sa pré-évolution, plus simple à trouver, à faire évoluer ensuite. Un lieu suivi de « 30 % (la nuit) » ou « 4 % (cartouche Rouge Feu) » : sa chance d\'apparition dans la meilleure condition, et cette condition, à toujours préciser (sinon il y est plus rare, ou absent). « autres_jeux », « autres_lieux » : ce que la réponse ne détaille pas (la fiche du Pokémon montre tout). Ce sont les données de référence de l\'app : base tes conseils dessus.',
  schema: {
    type: 'object',
    properties: { pokemon: { type: 'string', description: 'Clé interne (de chercher_pokemon) ou nom' } },
    required: ['pokemon']
  },
  async run(args, { s }) {
    const p = resolveOne(args.pokemon);
    const species = huntedSpecies(p);
    const data = await loadEncounters();
    /** @type {{ main: HuntOption[], extra: HuntOption[], others: HuntOption[], sure?: HuntOption[] }} */
    const { main, extra, others: elsewhere, sure } = bestOptions(species, data, bestOptionsPrefs(s.settings));
    // Méga-Évolution, Gigamax : seulement dans les jeux où la transformation existe.
    const fits = o => species === p || isAvailableIn(p, o.game);
    const mine = main.filter(fits);
    const others = elsewhere.filter(fits);
    const describe = o => describeOption(o, species, data);
    return {
      pokemon: p.name,
      cle: p.key,
      shiny_capture: !!s.shinies[p.key],
      shiny_assure: sure?.length ? sure.map(o => ({
        jeu: GAME_BY_ID[o.game]?.name || o.game, jeu_id: o.game, versions: o.versions || undefined, lieux: o.locations, comment: o.note || undefined
      })) : undefined,
      options: mine.slice(0, GAMES_SHOWN).map(describe),
      autres_jeux: mine.length > GAMES_SHOWN ? mine.slice(GAMES_SHOWN).map(o => `${GAME_BY_ID[o.game].short} (${rateText(o)})`) : undefined,
      options_dans_des_jeux_non_possedes: myGamesSet(s.settings) ? others.slice(0, 5).map(describe) : undefined,
      pokemon_go: extra.map(describe),
      a_savoir: aboutOptions(p, species, data, { mine, others })
    };
  }
};

/** Effet du Charme Chroma sur une méthode (rien à dire si le jeu n'en a pas). @param {Game} g @param {Method} m */
function charmEffect(g, m) {
  if (!g.charm) return undefined;
  if (!charmAvailable(g.id, m.id)) return 'sans effet';
  return charmAvailable(g.id, m.id, { gift: true }) ? 'compte' : 'compte, sauf pour un Pokémon offert (starter, cadeau, fossile)';
}

/** @type {Tool} */
export const infosJeu = {
  name: 'infos_jeu',
  description: 'Méthodes de chasse disponibles dans un jeu (identifiant et nom ; « masquee » : l\'utilisateur ne veut pas qu\'on la lui propose), taux de base, Charme Chroma, conseil et possibilité de transfert vers Pokémon HOME.',
  schema: {
    type: 'object',
    properties: { jeu: { type: 'string', description: 'Jeu (identifiant ou nom)' } },
    required: ['jeu']
  },
  async run(args, { s }) {
    const g = resolveGame(args.jeu);
    const { hidden } = bestOptionsPrefs(s.settings);
    return {
      jeu: g.name,
      jeu_id: g.id,
      plateforme: g.platform,
      generation: g.gen,
      taux_de_base: `1/${g.base}`,
      charme_chroma: g.charm ? `+${g.charm} tirage(s)` : 'non disponible',
      methodes: gameMethods(g.id).filter(m => m.id !== 'other').map(m => ({
        id: m.id, nom: m.name, taux_de_depart: fmtOdds(oddsAt({ game: g.id, method: m.id, charm: false, opts: {} }, 0)),
        charme_chroma: charmEffect(g, m),
        masquee: hidden.has(m.id) || undefined
      })),
      conseil: g.tip || undefined,
      transfert_home: homeTransfer(g.id)
    };
  }
};

/** @type {Tool} */
export const prioritesBanque = {
  name: 'priorites_banque',
  description: 'Shiny manquants à chasser en priorité sur DS/3DS avant la fermeture de la Banque Pokémon : ceux qu\'on ne peut avoir que sur DS/3DS, puis ceux qui y sont bien plus faciles que sur Switch (selon les jeux de l\'utilisateur).',
  schema: {
    type: 'object',
    properties: { limite: { type: 'integer', description: 'Nombre maximum par catégorie (15 par défaut, 50 au plus)' } }
  },
  async run(args, { s }) {
    if (!bankOpen()) {
      return { fermee: true, message: `La Banque Pokémon a fermé le ${BANK_DEADLINE_SHORT} : il n'y a plus rien à chasser avant. Un shiny DS, 3DS ou Console virtuelle ne peut plus aller dans Pokémon HOME, il reste dans son jeu.` };
    }
    const limite = clampInt(args.limite, 15, 50);
    const data = await loadEncounters();
    // Calcul long, réparti pour que l'écran ne se fige pas pendant la réponse.
    const { only, easier } = await spreadSteps(bankSteps(data, { shinies: s.shinies, prefs: huntPrefs(s.settings) }));
    /** @param {BankPriority & { best: HuntOption, masked?: boolean }} e */
    const fmt = e => ({
      pokemon: e.p.name,
      cle: e.p.key,
      objectif: !!s.wishlist[e.p.key] || undefined,
      a_chasser: preEvolution(e.best)?.name,
      meilleur_ds_3ds: `${GAME_BY_ID[e.best.game]?.short} · ${e.best.label} · ${rateText(e.best)}`,
      jeu_id: e.best.game,
      versions: e.best.versions || undefined,
      methode_id: e.best.cfg.method,
      methode_masquee: e.masked || undefined,
      jeu_non_possede: e.notOwned || undefined,
      meilleur_switch: e.switchBest ? `${GAME_BY_ID[e.switchBest.game]?.short} · ${rateText(e.switchBest)}`
        : e.switchElsewhere ? `aucun dans ses jeux (possible dans ${GAME_BY_ID[e.switchElsewhere.game]?.short} · ${rateText(e.switchElsewhere)})` : 'aucun jeu Switch',
      gain: Number.isFinite(e.gain) ? `×${Math.round(e.gain * 10) / 10}` : e.switchElsewhere ? 'seul moyen dans ses jeux' : 'seul moyen',
      remarque: (!e.switchBest && !e.switchElsewhere && EXCLUSIVE_NOTES[e.p.key]) || undefined
    });
    return {
      jours_restants: bankDaysLeft(),
      seulement_ds_3ds: { total: only.length, pokemon: only.slice(0, limite).map(fmt) },
      bien_plus_faciles: { total: easier.length, pokemon: easier.slice(0, limite).map(fmt) },
      a_savoir: '« a_chasser » : pré-évolution à chasser, puis à faire évoluer. « versions » : les seules versions du jeu où il se trouve. Calcul fait avec les données de lieux de l\'app : certains Pokémon peuvent aussi s\'obtenir sur Switch autrement (évènement, distribution…).'
    };
  }
};
