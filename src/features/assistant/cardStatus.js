// Suivi des cartes de l'assistant : appliquées d'un geste, puis annulées (↶) ou rétablies (↷) comme toute action.
/** @import { AppState, AppStore } from '../../state/store.js' */
/** @import { ToolAction } from '../../services/ai/tools/types.js' */

/**
 * Applique une carte.
 * @param {AppStore} store
 * @param {() => unknown} run Fait la modification ; renvoie l'identifiant de ce qu'elle crée (liste, capture).
 * @returns {{ status: 'done', undoId?: string, madeId?: string }} `undoId` : entrée d'annulation, s'il y en a une.
 */
export function applyCard(store, run) {
  const before = store.getState().undoStack.at(-1);
  const made = run();
  const top = store.getState().undoStack.at(-1);
  return { status: 'done', undoId: top === before ? undefined : top.id, madeId: typeof made === 'string' ? made : undefined };
}

/** Ce que fait la carte est-il en place dans les données ? */
function inPlace(action, s) {
  const listed = () => s.lists.find(l => l.id === action.listId)?.keys;
  switch (action.type === 'capture' ? 'capture' : action.kind) {
    case 'capture': return s.catches.some(c => c.id === action.madeId);
    case 'creer_liste': return s.lists.some(l => l.id === action.madeId);
    case 'ajouter_objectifs': return action.keys.every(k => s.wishlist[k]);
    case 'retirer_objectifs': return !action.keys.some(k => s.wishlist[k]);
    case 'ajouter_a_liste': return action.keys.every(k => listed()?.[k]);
    case 'retirer_de_liste': return !!listed() && !action.keys.some(k => listed()[k]);
    default: return false;
  }
}

/**
 * Remet les cartes à jour quand l'utilisateur annule ou rétablit une action.
 * @template {{ items: Array<{ actions?: ToolAction[] }> }} T
 * @param {T | null} chat
 * @param {Pick<AppState, 'undoStack' | 'redoStack'>} prev État avant le changement.
 * @param {AppState} s
 * @returns {T | null}
 */
export function followUndo(chat, prev, s) {
  if (!chat || s.undoStack === prev.undoStack) return chat;
  const undone = s.undoStack.length < prev.undoStack.length ? prev.undoStack.at(-1).id : null;
  let changed = false;
  const follow = action => {
    if (undone && action.status === 'done' && action.undoId === undone) {
      changed = true;
      return { ...action, status: 'undone' };
    }
    if (action.status === 'undone' && inPlace(action, s)) {
      changed = true;
      return { ...action, status: 'done', undoId: s.undoStack.at(-1)?.id };
    }
    return action;
  };
  const items = chat.items.map(item => (item.actions?.length ? { ...item, actions: item.actions.map(follow) } : item));
  return changed ? { ...chat, items } : chat;
}

/**
 * Note ce que l'utilisateur a fait d'une carte.
 * @template {{ items: Array<{ actions?: ToolAction[] }> }} T
 * @param {T | null} chat
 * @param {number} itemIndex
 * @param {number} actionIndex
 * @param {Partial<ToolAction>} patch
 * @returns {T | null}
 */
export function patchAction(chat, itemIndex, actionIndex, patch) {
  if (!chat?.items[itemIndex]?.actions?.[actionIndex]) return chat;
  return {
    ...chat,
    items: chat.items.map((item, i) => (i === itemIndex
      ? { ...item, actions: item.actions.map((a, j) => (j === actionIndex ? { ...a, ...patch } : a)) }
      : item))
  };
}
