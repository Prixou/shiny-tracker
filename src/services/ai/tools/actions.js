// Modifications proposées par l'assistant : une carte « Appliquer » s'affiche, l'utilisateur décide.
/** @import { PokemonList } from '../../../domain/types.js' */
/** @import { Tool } from './types.js' */
import { clip, normalize } from '../../../lib/text.js';
import { resolveOne } from './lookup.js';
import { pick } from './resolve.js';
import { cardLabel } from './validate.js';

const MAX_POKEMON = 200;
// Un emoji en entier : drapeau, ou symbole suivi de sa couleur ou d'autres symboles liés (❤️‍🔥, 👨‍👩‍👧). Coupé, il deviendrait
// illisible.
const EMOJI = /\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic})*/u;
const ACTIONS = ['ajouter_objectifs', 'retirer_objectifs', 'creer_liste', 'ajouter_a_liste', 'retirer_de_liste', 'pause_chasse'];

/** La liste qui porte ce nom, à la casse et aux accents près. @param {string} name @param {PokemonList[]} lists */
const listNamed = (name, lists) => lists.find(l => l.name === name) || lists.find(l => normalize(l.name) && normalize(l.name) === normalize(name));

/**
 * Liste citée par le modèle ; sans nom, la seule qui existe.
 * @param {string} name
 * @param {PokemonList[]} lists
 * @returns {PokemonList}
 */
function resolveList(name, lists) {
  if (!lists.length) throw new Error('L\'utilisateur n\'a aucune liste : utilise creer_liste.');
  if (name) return listNamed(name, lists) || pick(name, lists.map(l => ({ item: l, id: l.name, label: l.emoji, names: [l.name] })), { unknown: 'Liste introuvable', vague: 'Liste à préciser' });
  if (lists.length > 1) throw new Error(`Liste à préciser dans « liste » : ${lists.map(l => l.name).join(', ')}.`);
  return lists[0];
}

/** @type {Tool} */
export const proposerAction = {
  name: 'proposer_action',
  description: 'Propose une modification des données de l\'utilisateur. Une carte « Appliquer » s\'affiche : rien n\'est fait tant qu\'il n\'a pas appuyé dessus, donc ne dis jamais que c\'est fait. Actions : ajouter_objectifs, retirer_objectifs, creer_liste (avec nom et Pokémon), ajouter_a_liste, retirer_de_liste, pause_chasse (arrête le chronomètre de la chasse d\'un Pokémon).',
  schema: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ACTIONS, description: 'Type de modification' },
      pokemon: { type: 'array', items: { type: 'string' }, description: `Clés internes ou noms des Pokémon concernés (${MAX_POKEMON} au plus)` },
      liste: { type: 'string', description: 'Nom de la liste (creer_liste, ajouter_a_liste, retirer_de_liste)' },
      emoji: { type: 'string', description: 'Emoji de la nouvelle liste (facultatif)' },
      resume: { type: 'string', description: 'Une phrase courte affichée sur la carte' }
    },
    required: ['action']
  },
  async run(args, { s, onAction }) {
    const asked = args.pokemon || [];
    if (asked.length > MAX_POKEMON) throw new Error(`${MAX_POKEMON} Pokémon au plus par carte, ${asked.length} reçus : prépare plusieurs cartes.`);
    const pokemon = asked.map(q => resolveOne(String(q)));
    const keys = [...new Set(pokemon.map(p => p.key))];
    const listName = (args.liste || '').trim();
    const needKeys = () => { if (!keys.length) throw new Error('Indique au moins un Pokémon dans « pokemon ».'); };
    let action;
    switch (args.action) {
      case 'ajouter_objectifs':
      case 'retirer_objectifs': {
        needKeys();
        action = { kind: args.action, keys };
        break;
      }
      case 'creer_liste': {
        if (!listName) throw new Error('Indique le nom de la liste dans « liste ».');
        const name = clip(listName, 40);
        const twin = listNamed(name, s.lists);
        if (twin) throw new Error(`La liste « ${twin.name} » existe déjà : utilise ajouter_a_liste, ou un autre nom.`);
        action = { kind: 'creer_liste', keys, name, emoji: args.emoji?.match(EMOJI)?.[0] || '📌' };
        break;
      }
      case 'ajouter_a_liste':
      case 'retirer_de_liste': {
        needKeys();
        const list = resolveList(listName, s.lists);
        action = { kind: args.action, keys, listId: list.id, name: list.name, emoji: list.emoji };
        break;
      }
      case 'pause_chasse': {
        needKeys();
        // Plusieurs chasses du même Pokémon : celle dont le chronomètre tourne.
        const hunts = s.hunts.filter(h => h.status === 'active' && h.targetId === keys[0]);
        const hunt = hunts.find(h => h.startedAt) || hunts[0];
        if (!hunt) throw new Error('Aucune chasse en cours pour ce Pokémon.');
        if (!hunt.startedAt) return { deja_en_pause: true, message: 'Le chronomètre de cette chasse est déjà arrêté.' };
        action = { kind: 'pause_chasse', keys: [hunt.targetId], huntId: hunt.id };
        break;
      }
      default:
        throw new Error('Action inconnue.');
    }
    onAction({ type: 'change', ...action, label: cardLabel(args.resume) });
    return {
      en_attente: true,
      nombre: keys.length,
      pokemon: [...new Set(pokemon.map(p => p.name))].slice(0, 12),
      message: 'Carte affichée. L\'utilisateur doit appuyer sur « Appliquer » : ne dis pas que c\'est déjà fait.'
    };
  }
};
