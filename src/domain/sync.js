// Fusion de deux versions des données : synchro entre appareils, import, app ouverte à deux endroits.
/** @import { AppData, Catch, Hunt, PokemonList, Wishlist } from './types.js' */
import { timestampFromIso } from '../lib/format.js';
import { sameJson } from '../lib/json.js';
import { mergeChanges } from '../lib/merge.js';
import { isEmptyData } from './appData.js';
import { goalsOf, settleGoals } from './goals.js';
import { mergeHunt } from './huntMerge.js';

/**
 * Données importées ou reçues. `partial` : format compact (QR code, lien), sans notes ni détails ; `noId` : captures
 * d'un ancien format, qui n'avaient pas d'identifiant ; `skipped` : fiches illisibles, laissées de côté.
 * @typedef {AppData & { settings?: Record<string, any>, partial?: boolean, noId?: string[], skipped?: number }} Incoming
 */
/**
 * Dernière version commune à deux appareils, gardée après chaque synchro. À la fusion suivante, elle dit ce que chacun
 * a ajouté, modifié ou supprimé. Faute de place (ou dans une version précédente de l'app), une liste peut n'y laisser
 * que ses dates : { identifiant: date }.
 * @typedef {object} SyncBase
 * @property {Catch[] | Record<string, Catch | number>} catches
 * @property {Hunt[] | Record<string, number>} hunts
 * @property {PokemonList[] | Record<string, number>} lists
 * @property {Wishlist} wishlist
 */
/** @typedef {{ id: string, updatedAt: number }} Item Capture, chasse ou liste. */

/** À partir de ce nombre de captures ou de chasses retirées d'un coup, on se méfie. */
const MANY = 10;
/**
 * Appareil vidé : plus rien, ou plus aucune capture alors que le cloud en a beaucoup.
 * @param {AppData} here
 * @param {AppData} cloud
 * @returns {boolean}
 */
export const isWiped = (here, cloud) => !isEmptyData(cloud) && (isEmptyData(here) || (!here.catches.length && cloud.catches.length >= MANY));
/**
 * Ce changement fait-il disparaître beaucoup de choses d'un coup ?
 * @param {AppData} before
 * @param {AppData} after
 * @returns {boolean}
 */
export function isBigLoss(before, after) {
  if (isEmptyData(before) || isEmptyData(after)) return !isEmptyData(before);
  const lost = slice => {
    const ids = new Set(after[slice].map(x => x.id));
    return before[slice].filter(x => !ids.has(x.id)).length;
  };
  return lost('catches') + lost('hunts') >= MANY;
}

/**
 * Éléments d'une version commune, par identifiant : l'élément, ou seulement sa date.
 * @template {Item} T
 * @param {T[] | Record<string, T | number> | null | undefined} items
 * @returns {Map<string, T | number>}
 */
export const versionsOf = items => new Map(Array.isArray(items) ? items.map(x => [x.id, x]) : Object.entries(items || {}));
/** Élément changé depuis la version commune ? (Les horloges des appareils diffèrent : une date plus ancienne peut être un changement.) */
export const isChanged = (x, was) => (typeof was === 'number' ? (x.updatedAt || 0) !== was : !sameJson(x, was));
const latest = (mine, theirs) => ((theirs.updatedAt || 0) > (mine.updatedAt || 0) ? theirs : mine);

/** @type {(mine: Catch, theirs: Catch, base: Catch | null) => Catch} */
const mergeCatch = (mine, theirs, base) => (base ? mergeChanges(mine, theirs, base, latest(mine, theirs)) : latest(mine, theirs));

/** @type {(mine: PokemonList, theirs: PokemonList, base: PokemonList | null) => PokemonList} */
const mergeList = (mine, theirs, base) => ({
  ...(base ? mergeChanges(mine, theirs, base, latest(mine, theirs)) : latest(mine, theirs)),
  keys: mergeKeys(mine.keys, theirs.keys, base?.keys)
});

/**
 * Ensembles { clé: true } : une clé présente d'un seul côté y a été ajoutée, ou retirée de l'autre si `base` l'avait.
 * @param {Record<string, boolean>} mine
 * @param {Record<string, boolean>} theirs
 * @param {Record<string, boolean>} [base]
 * @returns {Record<string, boolean>}
 */
export const mergeKeys = (mine, theirs, base = {}) => Object.fromEntries(Object.entries({ ...theirs, ...mine })
  .filter(([k]) => (mine[k] && theirs[k]) || !base[k]));

const MERGE = { catches: mergeCatch, hunts: mergeHunt, lists: mergeList };

/**
 * Deux versions d'un même élément. Changé d'un seul côté : cette version, telle quelle ; des deux : elles sont
 * fusionnées, et le résultat porte une nouvelle date.
 * @template {Item} T
 * @param {'catches' | 'hunts' | 'lists'} slice
 * @param {T} mine
 * @param {T} theirs
 * @param {T | number | undefined} was Version commune, ou seulement sa date.
 * @param {number} now
 * @returns {T}
 */
function mergeItem(slice, mine, theirs, was, now) {
  if (sameJson(mine, theirs)) return mine;
  if (was !== undefined && !isChanged(mine, was)) return theirs;
  if (was !== undefined && !isChanged(theirs, was)) return mine;
  const merged = /** @type {any} */ (MERGE[slice])(mine, theirs, typeof was === 'object' ? was : null, now);
  for (const x of [mine, theirs]) if (sameJson({ ...merged, updatedAt: x.updatedAt }, x)) return x;
  return { ...merged, updatedAt: Math.max(now, (mine.updatedAt || 0) + 1, (theirs.updatedAt || 0) + 1) };
}

/** Chrono d'une chasse et date qui va avec : à lui seul, il ne retient pas une chasse supprimée ailleurs. */
const TIMER = ['startedAt', 'elapsedMs', 'idleMs', 'updatedAt'];
/** De même pour l'objectif confié à une capture (goals.js). Sa date seule compte, elle : c'est une suppression annulée. */
const ENTRUSTED = ['wished', 'updatedAt'];
/** L'élément contient-il quelque chose de plus que la version commune, à garder même s'il a été supprimé ailleurs ? */
function isKept(slice, x, was) {
  if (was === undefined) return true;
  if (typeof was !== 'object') return isChanged(x, was);
  const minor = slice === 'hunts' ? TIMER : slice === 'catches' && !x.wished !== !was.wished ? ENTRUSTED : [];
  return isChanged({ ...x, ...Object.fromEntries(minor.map(f => [f, was[f]])) }, was);
}

/** @type {<T extends Item>(items: T[]) => Map<string, T>} */
const byId = items => new Map(items.map(x => [x.id, x]));

/**
 * Fusionne une liste de captures, de chasses ou de listes. Un élément que l'autre côté n'a plus y a été supprimé s'il
 * est inchangé depuis la version commune ; sinon il est gardé. Un identifiant répété ne donne qu'un élément.
 * @template {Item} T
 * @param {'catches' | 'hunts' | 'lists'} slice
 * @param {T[]} mine
 * @param {T[]} theirs
 * @param {T[] | Record<string, T | number> | null | undefined} base
 * @param {number} now
 * @returns {T[]}
 */
export function mergeItems(slice, mine, theirs, base, now) {
  if (mine === theirs || (base && mine === base)) return theirs;
  if (base && theirs === base) return mine;
  const was = versionsOf(base);
  const here = byId(mine);
  const there = byId(theirs);
  const kept = [...here.values()].filter(m => there.has(m.id) || isKept(slice, m, was.get(m.id)))
    .map(m => (there.has(m.id) ? mergeItem(slice, m, there.get(m.id), was.get(m.id), now) : m));
  const added = [...there.values()].filter(t => !here.has(t.id) && isKept(slice, t, was.get(t.id)));
  // Comme à la création : capture ou chasse nouvelle en tête, liste nouvelle à la fin.
  return slice === 'lists' ? [...kept, ...added] : [...added, ...kept];
}

/** Les captures ont un identifiant depuis cette date ; avant, l'app n'en gardait qu'une par Pokémon. */
const IDS_SINCE = Date.UTC(2026, 9, 1);
const isExact = c => c.timestamp > 0 && c.timestamp < IDS_SINCE && !(c.date && c.timestamp === timestampFromIso(c.date));

/**
 * Captures déjà là sous un autre identifiant, quand rien d'autre ne permet de les reconnaître :
 * - ancien fichier sans identifiants : même Pokémon, même jour (autant de fois qu'il est déjà ici) ; rien à reprendre ;
 * - même ancienne sauvegarde reprise par deux appareils, chacun avec ses identifiants : même Pokémon noté à la même
 *   milliseconde ; la capture prend l'identifiant d'ici, et les deux versions se fusionnent.
 * @param {Catch[]} mine
 * @param {Incoming} incoming
 * @returns {Catch[]}
 */
function withoutTwins(mine, { catches, noId = [] }) {
  const unnamed = new Set(noId);
  const there = new Set(catches.map(c => c.id));
  const here = new Set(mine.map(c => c.id));
  const days = new Map();
  const exact = new Map();
  for (const c of mine) {
    const day = `${c.key}|${c.date}`;
    days.set(day, (days.get(day) || 0) + 1);
    if (isExact(c) && !there.has(c.id)) exact.set(`${c.key}|${c.timestamp}`, c.id);
  }
  return catches.flatMap(c => {
    const day = `${c.key}|${c.date}`;
    if (unnamed.has(c.id) && days.get(day)) {
      days.set(day, days.get(day) - 1);
      return [];
    }
    const twin = !here.has(c.id) && isExact(c) && exact.get(`${c.key}|${c.timestamp}`);
    return [twin ? { ...c, id: twin } : c];
  });
}

const seconds = ms => Math.round((ms || 0) / 1000);
/**
 * Le format compact ne transporte ni les notes ni les détails d'une chasse : ceux de cet appareil restent.
 * @param {Hunt} mine
 * @param {Hunt} theirs
 * @returns {Hunt}
 */
const withDetails = ({ offTimer: _, idleMs: __, ...mine }, theirs) => ({
  ...mine, ...theirs, notes: mine.notes, createdAt: mine.createdAt,
  phases: theirs.phases.map(p => mine.phases.find(x => seconds(x.at) === seconds(p.at)) || p)
});

/** Données lues dans un QR code ou un lien, complétées par ce que cet appareil sait déjà. */
function complete(mine, incoming) {
  const catches = new Map(mine.catches.map(c => [c.id, c]));
  const hunts = new Map(mine.hunts.map(h => [h.id, h]));
  return {
    ...incoming,
    catches: incoming.catches.map(c => catches.get(c.id) || c),
    hunts: incoming.hunts.map(h => (hunts.has(h.id) ? withDetails(hunts.get(h.id), h) : h))
  };
}

/** @type {(mine: AppData, incoming: Incoming) => Incoming} Sans version commune : ce qui est déjà ici y est reconnu. */
function recognized(mine, incoming) {
  const theirs = incoming.partial ? complete(mine, incoming) : incoming;
  return { ...theirs, catches: withoutTwins(mine.catches, theirs) };
}

/**
 * Pokémon voulus dans la version commune. D'une capture, elle n'a parfois gardé que la date : inchangée, la capture l'est aussi.
 * @param {SyncBase | null} base
 * @param {AppData[]} sides
 */
function goalsBefore(base, sides) {
  const was = versionsOf(base?.catches);
  const whole = /** @type {Catch[]} */ ([...was.values()].filter(c => typeof c === 'object'));
  const same = sides.flatMap(s => s.catches).filter(c => was.has(c.id) && was.get(c.id) === c.updatedAt);
  return goalsOf([...whole, ...same], base?.wishlist || {});
}

/** @type {(mine: AppData, theirs: AppData, base: SyncBase | null, now: number) => AppData} */
const merge = (mine, theirs, base, now) => {
  const sides = [mine, theirs];
  const [here, there] = sides.map(s => goalsOf(s.catches, s.wishlist));
  const collection = {
    catches: mergeItems('catches', mine.catches, theirs.catches, base?.catches, now),
    wishlist: mergeKeys(mine.wishlist, theirs.wishlist, base?.wishlist)
  };
  return {
    ...settleGoals(collection, sides, mergeKeys(here, there, goalsBefore(base, sides)), now),
    hunts: mergeItems('hunts', mine.hunts, theirs.hunts, base?.hunts, now),
    lists: mergeItems('lists', mine.lists, theirs.lists, base?.lists, now)
  };
};

/**
 * Fusion des données de cet appareil avec d'autres.
 * @param {AppData} mine
 * @param {Incoming} incoming
 * @param {SyncBase | null} [base] Dernière version commune (synchro) ; sans elle, rien n'est supprimé.
 * @param {number} [now]
 * @returns {AppData}
 */
export const mergeData = (mine, incoming, base = null, now = Date.now()) => merge(mine, base ? incoming : recognized(mine, incoming), base, now);

/** De chaque élément présent des deux côtés, la version la plus ancienne. */
function oldest(mine, theirs) {
  const there = byId(theirs);
  return mine.filter(m => there.has(m.id)).map(m => (latest(m, there.get(m.id)) === m ? there.get(m.id) : m));
}
/**
 * Sauvegarde ou lien fusionné avec les données d'ici : une chasse ou une liste présente des deux côtés garde sa version
 * la plus récente, telle quelle. Une ancienne sauvegarde ne défait donc ni un compteur corrigé, ni une phase supprimée.
 * @param {AppData} mine
 * @param {Incoming} incoming
 * @param {number} [now]
 * @returns {AppData}
 */
export function mergeImport(mine, incoming, now = Date.now()) {
  const theirs = recognized(mine, incoming);
  // Prise pour version commune, la plus ancienne des deux laisse l'autre l'emporter.
  return merge(mine, theirs, { catches: {}, hunts: oldest(mine.hunts, theirs.hunts), lists: oldest(mine.lists, theirs.lists), wishlist: {} }, now);
}
