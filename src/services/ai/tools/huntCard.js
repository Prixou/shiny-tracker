// Chasse proposée par l'assistant : une carte « Chasser », avec un taux et une méthode que l'app connaît.
/** @import { Game } from '../../../data/games.js' */
/** @import { Pokemon } from '../../../data/pokedex.js' */
/** @import { EncounterData } from '../../../domain/types.js' */
/** @import { HuntOption } from './options.js' */
/** @import { Tool } from './types.js' */
import { isAvailableIn } from '../../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID } from '../../../data/methods.js';
import { oddsAt } from '../../../data/odds.js';
import { huntedSpecies, whereItTransforms } from '../../../domain/family.js';
import { canHuntWith, huntWarning, whyNoReset } from '../../../domain/newHunt.js';
import { localForm } from '../../../domain/places.js';
import { hasCharm, huntPrefs } from '../../../domain/settings.js';
import { huntNotes } from '../../../domain/shares.js';
import { capitalize, withPoint } from '../../../lib/format.js';
import { loadEncounters } from '../../encounters.js';
import { resolveOne } from './lookup.js';
import { aboutForm, charmCounts, optionLabel, optionsIn, preEvolution, rateText, ratesOf } from './options.js';
import { methodsText, resolveGame, resolveMethod, resolveVersion } from './resolve.js';
import { cardLabel } from './validate.js';

/** @type {{ advised: HuntOption[], known: HuntOption[], elsewhere: HuntOption[] }} */
const NO_OPTIONS = { advised: [], known: [], elsewhere: [] };
const optionText = o => `${o.game} · ${o.cfg.method} (${optionLabel(o)}, ${rateText(o)})`;

/** Le jeu a une autre forme à la place de celle-ci, et sa clé ('' : non). @param {Pokemon} p @param {Game} g */
function otherForm(p, g) {
  const local = localForm(p, g.id);
  return local ? `Dans ${g.short}, on rencontre ${local.name} (${local.key}), pas cette forme.` : '';
}

/**
 * Pourquoi l'app ne conseille aucune méthode dans ce jeu.
 * @param {Pokemon} p
 * @param {Game} g
 * @param {HuntOption[]} known
 * @param {Set<string>} hidden
 * @param {EncounterData | null} data
 */
function whyNone(p, g, known, hidden, data) {
  if (known.some(o => hidden.has(o.cfg.method))) return `Pour ${p.name} dans ${g.short}, l'app ne connaît que des méthodes masquées par l'utilisateur.`;
  const local = otherForm(p, g);
  if (local) return local;
  if (known.length) return `Dans ${g.short}, ${p.name} ne se rencontre qu'au hasard, sans pouvoir le viser : ${known[0].label}.`;
  const blocked = whyNoReset(p, g.id, data);
  if (blocked) return capitalize(blocked);
  const list = methodsText(g);
  return `${withPoint(`L'app ne connaît pas de méthode pour ${p.name} dans ${g.short}`)}${list ? ` Précise « methode » : ${list}.` : ''}`;
}

/** @type {Tool} */
export const proposerChasse = {
  name: 'proposer_chasse',
  description: 'Affiche sous ta réponse une carte avec un bouton pour lancer cette chasse dans l\'app (l\'utilisateur confirme lui-même). Utilise-la quand tu recommandes une chasse précise. Sans méthode, la meilleure de ce jeu est prise, avec ses réglages (sandwich, apparition massive…). Lis la réponse : elle donne la méthode et le taux affichés sur la carte, « pokemon_a_chasser » si la carte vise sa pré-évolution (plus simple, à faire évoluer ensuite), « versions » s\'il n\'est que dans l\'une des versions du jeu, et « confirmee : false » si l\'app ne peut pas vérifier que ce Pokémon s\'obtient ainsi (dis-le alors à l\'utilisateur).',
  schema: {
    type: 'object',
    properties: {
      pokemon: { type: 'string', description: 'Clé interne ou nom du Pokémon voulu' },
      jeu: { type: 'string', description: 'Jeu (identifiant ou nom)' },
      methode: { type: 'string', description: 'Méthode (identifiant ou nom, facultatif)' },
      demande_explicite: { type: 'boolean', description: 'Vrai seulement si l\'utilisateur demande lui-même une méthode qu\'il a masquée' },
      resume: { type: 'string', description: 'Une phrase courte affichée sur la carte' }
    },
    required: ['pokemon', 'jeu']
  },
  async run(args, { s, onAction }) {
    const p = resolveOne(args.pokemon);
    const g = resolveGame(args.jeu);
    const method = args.methode ? resolveMethod(args.methode, g) : null;
    const prefs = huntPrefs(s.settings);
    const data = await loadEncounters().catch(() => null);
    const species = huntedSpecies(p);
    const { advised, known, elsewhere } = data ? optionsIn(species, g.id, data, prefs) : NO_OPTIONS;

    const possible = [advised, elsewhere].map(list => whereItTransforms(p, list)).find(list => list.length) || [];
    const others = possible.length ? ` Possible : ${possible.slice(0, 6).map(optionText).join(' ; ')}.` : '';
    if (isLockedIn(species, g.id)) throw new Error(withPoint(`${p.name} est Shiny Lock dans ${g.short}`) + others);
    // Ce que l'app sait chasser y est forcément ; sinon, elle se fie aux Pokédex du jeu.
    if (g.dexes && !isAvailableIn(p, g.id) && !(species === p && known.length)) {
      const absent = otherForm(p, g) || `${p.name} n'est pas disponible dans ${g.short} d'après les données de l'app.`;
      throw new Error(absent + others);
    }

    if (method && prefs.hidden.has(method.id) && !args.demande_explicite) {
      throw new Error(`L'utilisateur a masqué « ${method.name} » dans ses réglages : ne la propose que s'il la demande lui-même (demande_explicite).${others}`);
    }
    const ways = method ? known.filter(o => o.cfg.method === method.id) : advised;
    // Version nommée (« Violet ») : une façon de le chasser qui n'existe que dans l'autre passe après.
    const version = resolveVersion(args.jeu, g);
    const elsewhereOnly = o => !!version && !!o.versions && !o.versions.includes(version);
    const option = ways.find(o => !elsewhereOnly(o)) || ways[0];
    if (!option && !method) throw new Error(whyNone(p, g, known, prefs.hidden, data) + others);
    // Même règle que « Nouvelle chasse » ; null : l'app ne connaît pas tous les Pokémon de cette méthode (cadeaux, évènements…).
    const possibleHere = option ? true : canHuntWith(p, { game: g.id, method: method.id }, data);
    if (possibleHere === false) {
      const why = (!method.eggs && otherForm(p, g)) || (method.id === 'reset' ? huntWarning(p, { game: g.id, method: method.id }, data)
        : method.eggs && !species.canBreed ? withPoint(`${p.name} ne se reproduit pas : « ${method.name} » est impossible dans ${g.short}`)
          : `${p.name} ne se chasse pas avec « ${method.name} » dans ${g.short} d'après les données de l'app.`);
      throw new Error(why + others);
    }

    const cfg = option?.cfg || { game: g.id, method: method.id, opts: {}, charm: hasCharm(s.settings, g.id) };
    const shown = METHOD_BY_ID[cfg.method];
    const confirmed = !!possibleHere;
    const from = preEvolution(option);
    const target = from || p;
    const versions = option?.versions || undefined;
    onAction({ type: 'hunt', key: target.key, ...(from ? { evolveTo: species.key } : {}), cfg, way: option?.label, versions, label: cardLabel(args.resume), confirmed });
    return {
      ok: true,
      carte: `Carte « Chasser ${target.name} en ${g.short} » affichée.`,
      pokemon_a_chasser: from?.name,
      jeu: GAME_BY_ID[cfg.game].short,
      jeu_id: cfg.game,
      versions,
      methode: shown.name,
      methode_id: cfg.method,
      reglages: option?.label,
      // Méthode que l'app ne classe pas (œufs sans Masuda…) : les phrases de « Nouvelle chasse ».
      remarque: (option ? option.note : huntNotes(species, cfg).join(' ')) || undefined,
      ...ratesOf(/** @type {HuntOption} */ ({ cfg, odds: oddsAt(cfg, shown.chain || 0) })),
      charme_chroma_compte: charmCounts(cfg),
      confirmee: confirmed,
      a_savoir: [
        ways.length && elsewhereOnly(ways[0]) && `${p.name} : ${optionLabel(ways[0])}, pas dans ${version}. Dis-le à l'utilisateur.`,
        !confirmed && `La possibilité d'avoir ${p.name} ainsi n'est pas confirmée par l'app : dis-le à l'utilisateur.`,
        from && `C'est ${from.name} qu'il faut chasser, puis faire évoluer en ${species.name} : dis-le à l'utilisateur.`,
        aboutForm(p, species, data, option ? [option] : [], g.id)
      ].filter(Boolean).join(' ') || undefined
    };
  }
};
