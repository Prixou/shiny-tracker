// Options communes à plusieurs jeux : œufs, cadeaux, rencontres fixes, rencontres sauvages à pleine chance, shinies assurés.
/** @import { BestOption, EncounterData } from '../types.js' */
/** @import { OptionContext } from './context.js' */
/** @import { Pokemon } from '../../data/pokedex.js' */
import { encounterMethodName, GIFT_MODES, isWildMode, RESET_MODES } from '../../data/encounterMethods.js';
import { INCENSE_BABIES } from '../../data/evolutions.js';
import { GUARANTEED, KEY_ITEMS, ODD_EGG } from '../../data/fixed.js';
import { GAMES, GAME_BY_ID } from '../../data/games.js';
import { CHANGES_FORM, formNoteIn, WILD_FORM } from '../../data/variantPlaces.js';
import { ancestorsOf, eggOf, evolutionPath, evolutionsOf, needsEverstone } from '../family.js';
import { placeKey, placesOf } from '../places.js';
import { modes, optionContext } from './context.js';
import { isWormhole } from './classic.js';

/**
 * Ce qu'il faut savoir avant de faire éclore : évolution (et part des individus qui conviennent), encens, Pierre Stase…
 * @param {Pokemon} egg
 * @param {OptionContext} ctx
 * @param {string} gameId
 * @returns {{ note: string | null, share?: number }}
 */
function eggInfo(egg, { p, key, data }, gameId) {
  const notes = [];
  const path = egg.key !== key ? evolutionPath(egg, p, gameId) : null;
  // La forme qui doit éclore, si elle se garde (« Vivaldaim Hiver » pour Haydaim Hiver).
  const same = [p, ...ancestorsOf(p)].find(q => placeKey(q) === egg.key && q.variantKind === 'form' && !CHANGES_FORM.has(q.baseId));
  if (egg.key !== key) {
    notes.push(`L'œuf donne ${(same || egg).name} : fais-le évoluer${path?.trade ? ' (échange nécessaire)' : ''}.`, ...(path?.notes || []));
  } else if (INCENSE_BABIES.has(key) && GAME_BY_ID[gameId].gen < 9) notes.push('Donne un encens au parent, sinon c\'est son évolution qui éclot.');
  if (key === '489') notes.push('Le parent est forcément un Manaphy.');
  if (needsEverstone(egg, gameId)) {
    const found = Object.keys(placesOf(data, egg)).includes(gameId);
    notes.push(`${found ? 'Donne' : 'Fais venir un parent de cette forme par Pokémon HOME et donne-lui'} ${found ? 'une Pierre Stase au parent' : 'une Pierre Stase'} pour garder cette forme.`);
  }
  // Une espèce dont ce jeu n'a que l'autre forme à l'état sauvage (Tritosor Orient) : son œuf la donnerait aussi.
  const foreign = [p, ...ancestorsOf(p), ...evolutionsOf(p)].some(q => WILD_FORM[q.key]?.[gameId]);
  if ((same || foreign) && !formNoteIn(p, gameId)) notes.push('Prends un parent de cette forme.');
  return { note: notes.join(' ') || null, ...(path?.share > 1 ? { share: path.share } : {}) };
}

/** Œufs : Masuda là où elle existe, sinon œufs ordinaires. @param {OptionContext} ctx */
export function eggOptions(ctx) {
  for (const g of GAMES) {
    const masuda = g.methods.includes('masuda') && !ctx.hidden.has('masuda');
    if (!masuda && !g.methods.includes('egg')) continue;
    const egg = eggOf(ctx.p, g.id);
    if (!egg) continue;
    ctx.add(g.id, { method: masuda ? 'masuda' : 'egg' }, {
      label: masuda ? 'Méthode Masuda (Métamorph étranger)' : 'Œufs de la Pension', ...eggInfo(egg, ctx, g.id)
    });
  }
  const odd = ODD_EGG[ctx.key];
  if (odd) {
    ctx.add('gsc', { method: 'reset', opts: { gift: true }, customOdds: odd }, {
      label: 'Œuf Bizarre de la Pension', locations: ['Route 34'], versions: ['Cristal'], perHour: EGG_RESETS,
      note: 'Un seul par partie, mais très souvent shiny : sauvegarde avant de l\'accepter. Son contenu est tiré à ce moment-là, le taux compte l\'espèce et le chromatisme.'
    });
  }
}

const ROAMING = {
  gsc: 'Errant : son chromatisme est fixé à la première rencontre. Sauvegarde juste avant.',
  other: 'Errant : son chromatisme est fixé quand il se met à errer. Sauvegarde juste avant de le libérer.'
};

// Un œuf offert doit éclore avant de recommencer.
const EGG_RESETS = 5;
/** Libellé, note et rythme d'un Pokémon offert. */
function giftInfo({ p }, game, mode) {
  if (mode === 'fossil') return { label: game === 'bdsp' ? 'Fossile des Grands Souterrains' : 'Fossile ranimé (Soft Reset)', note: 'Sauvegarde avant de le faire ranimer.' };
  if (mode === 'gift-egg') return { label: 'Œuf offert (Soft Reset)', perHour: EGG_RESETS, note: 'L\'œuf est fixé quand tu le reçois : sauvegarde avant, fais-le éclore, recommence.' };
  const starter = p.isStarter && p.baseId !== 25 && p.baseId !== 133;
  return { label: starter ? 'Starter ou cadeau (Soft Reset)' : 'Cadeau (Soft Reset)', note: 'Sauvegarde avant de le recevoir.' };
}

/** Cadeaux, rencontres fixes et rencontres sauvages à pleine chance. @param {OptionContext} ctx */
export function plainOptions(ctx) {
  const { key, at, add } = ctx;
  for (const game of ctx.games) {
    const g = GAME_BY_ID[game];
    if (!g || g.id === 'za' || g.id === 'pla') continue; // méthodes propres au jeu (options/switch.js)
    if (g.methods.includes('reset')) {
      for (const mode of GIFT_MODES) {
        const places = at(game, modes(mode));
        if (places.length && !(game === 'gsc' && mode === 'gift-egg')) add(game, { method: 'reset', opts: { gift: true } }, { ...giftInfo(ctx, game, mode), places });
      }
      const fixed = at(game, m => RESET_MODES.has(m)).filter(x => !isWormhole(key, x));
      if (fixed.length) {
        const scan = fixed.every(x => x.mode === 'island-scan');
        const roaming = fixed.every(x => x.mode.startsWith('roaming'));
        const needs = KEY_ITEMS[game]?.[key];
        add(game, { method: 'reset' }, {
          label: scan ? 'Scan des îles (Soft Reset)' : `Soft Reset (${needs ? `avec ${needs.item}` : 'rencontre unique'})`, places: fixed,
          note: needs?.note || (scan ? 'Un par jour, selon l\'île et le jour de la semaine : sauvegarde avant de l\'affronter.' : roaming ? ROAMING[game] || ROAMING.other : null)
        });
      }
    }
    const wild = at(game, m => isWildMode(m) && !['horde', 'dexnav', 'sv-wild', 'underground'].includes(m)).filter(x => !x.name.startsWith('Safari des Amis'));
    // Let's Go : les oiseaux légendaires en vol ont leur propre option (options/switch.js).
    if (wild.length && g.methods.includes('wild') && !(game === 'letsgo' && ctx.p.isLegendary)) {
      const names = [...new Set(wild.map(x => encounterMethodName(x.mode)))];
      add(game, { method: 'wild', opts: game === 'letsgo' ? { lure: true } : {} }, {
        label: game === 'letsgo' ? 'Rencontre sauvage avec Parfum' : 'Rencontre sauvage (pleine chance)', places: wild,
        note: names.length === 1 && !wild.some(x => x.mode === 'walk' || x.mode === 'overworld') ? `${names[0]}.` : null
      });
    }
  }
}

/**
 * Shinies assurés de ce Pokémon (un seul par partie).
 * @param {Pokemon} p
 * @param {EncounterData} data
 * @returns {BestOption[]}
 */
export function guaranteedOptions(p, data) {
  const gifts = GUARANTEED.filter(x => x.key === placeKey(p));
  if (!gifts.length) return [];
  const { add, options } = optionContext(p, data, {});
  for (const g of gifts) {
    add(g.game, { method: 'event', charm: false }, {
      label: 'Shiny assuré', locations: [g.place], note: g.how, guaranteed: true,
      versions: g.version != null ? [GAME_BY_ID[g.game].versions[g.version]] : null
    });
  }
  return options;
}
