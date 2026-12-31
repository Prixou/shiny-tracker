// Captures (exemplaires shiny) : création et migration des anciennes sauvegardes.
/** @import { Catch } from './types.js' */
/** @import { CatchDetails } from './catchOrigin.js' */
/** @import { Settings } from './settings.js' */
import { migrateMethod } from '../data/methods.js';
import { oddsAt } from '../data/odds.js';
import { isoFromTimestamp, timestampFromIso, todayIso } from '../lib/format.js';
import { uid } from '../lib/id.js';
import { asCount, asText, asTime, isObject, unknownFields } from '../lib/json.js';
import { computedOdds } from './catchOrigin.js';
import { defaultMethodFor } from './hunt.js';
import { readKey } from './keys.js';
import { isScalar, readChoices, readOptions } from './records.js';

// Détails facultatifs, conservés seulement s'ils sont renseignés. `customOdds` : taux saisi à la main (1/x).
export const CATCH_FIELDS = ['nature', 'ability', 'level', 'alpha', 'mark', 'teraType', 'language', 'inHome', 'provisional', 'verified', 'boxed', 'customOdds'];

// Date inconnue : date vide et horodatage 0 (classée en dernier, ignorée par la courbe des 12 mois et la date de fin estimée).
export const UNKNOWN_DATE = Object.freeze({ date: '', timestamp: 0 });

/**
 * La date de capture est-elle connue ?
 * @param {Partial<Catch>} c
 */
export const hasKnownDate = c => !!c.date;

/**
 * Champs d'une capture ajoutée d'un geste (✓ du Pokédex, bouton de la fiche) selon le réglage « Date des shiny cochés d'un geste ».
 * @param {Partial<Settings>} [settings]
 * @returns {Partial<Catch>}
 */
export const quickAddFields = settings => (settings?.quickAddDate === 'unknown' ? { ...UNKNOWN_DATE } : {});

/**
 * Une capture porte-t-elle autre chose qu'un ajout d'un geste ? Chasse d'origine, rencontres, temps, Ball ou n'importe
 * quel détail de la fiche : tout cela serait perdu en la retirant.
 * @param {CatchDetails} c
 * @returns {boolean}
 */
export const hasDetails = c => !!(c.huntId || c.phaseOf || c.phases || c.count || c.elapsedMs || c.nickname || c.notes || c.gender)
  || c.ball !== 'pokeball' || Object.values(c.opts || {}).some(Boolean) || CATCH_FIELDS.some(f => c[f]);

// Seuil à partir duquel un jour d'ajouts à la main ressemble à un historique saisi d'un coup.
export const BULK_MIN = 10;

/**
 * Jours où beaucoup de shiny ont été ajoutés à la main (hors chasses terminées) : sans doute un historique
 * saisi d'un coup, dont les dates sont fausses. Du jour le plus chargé au moins chargé.
 * @param {Catch[]} catches
 * @param {number} [min]
 * @returns {Array<{ date: string, ids: string[], fromHunts: number }>}
 */
export function bulkAddedDays(catches, min = BULK_MIN) {
  /** @type {Map<string, { manual: string[], fromHunts: number }>} */
  const days = new Map();
  for (const c of catches) {
    if (!c.date) continue;
    const day = days.get(c.date) || { manual: [], fromHunts: 0 };
    if (c.huntId) day.fromHunts++; else day.manual.push(c.id);
    days.set(c.date, day);
  }
  return [...days]
    .filter(([, d]) => d.manual.length >= min)
    .map(([date, d]) => ({ date, ids: d.manual, fromHunts: d.fromHunts }))
    .sort((a, b) => b.ids.length - a.ids.length || b.date.localeCompare(a.date));
}

/**
 * Nouvelle capture : jeu par défaut, méthode du jeu et taux calculé (Charme selon « Mes jeux »).
 * @param {string | number} key Clé du Pokémon.
 * @param {Partial<Catch>} [extra] Champs imposés (jeu, méthode, compteur…).
 * @param {Partial<Settings>} [settings]
 * @param {number} [now]
 * @returns {Catch}
 */
export function createCatch(key, extra = {}, settings = {}, now = Date.now()) {
  const game = extra.game ?? settings.defaultGame ?? 'sv';
  const method = extra.method || defaultMethodFor(game);
  return {
    id: uid(), key: String(key), date: todayIso(), timestamp: now, method, opts: {}, ball: 'pokeball', game,
    count: 0, elapsedMs: 0, odds: computedOdds({ game, method, opts: extra.opts }, settings), luck: null,
    phases: 0, nickname: '', gender: '', notes: '', huntId: null, updatedAt: now, ...extra
  };
}

// « 12/05/2024 » (ancien format fr-FR) → « 2024-05-12 »
const parseDate = (date, ts) => {
  if (typeof date === 'string') {
    const m = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : date;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && timestampFromIso(iso)) return iso;
  }
  return ts ? isoFromTimestamp(ts) : '';
};

/**
 * Capture au format actuel à partir de n'importe quelle version (null si inexploitable).
 * @param {any} rec Capture lue (toutes versions).
 * @param {string} [key] Clé (anciens formats : objet { clé: capture }).
 * @returns {Catch | null}
 */
export function normalizeCatch(rec, key) {
  if (!isObject(rec) || rec.caught === false) return null;
  const k = readKey(rec.key ?? key);
  if (!k) return null;
  const { values, later } = readChoices(rec, { game: '', method: 'wild', ball: 'pokeball' });
  const { method, opts } = migrateMethod(values.method);
  const date = parseDate(rec.date, asTime(rec.timestamp));
  // Sans date ni horodatage : date inconnue (horodatage 0), plutôt que la date du jour.
  const timestamp = asTime(rec.timestamp) || (date ? timestampFromIso(date) : 0);
  /** @type {Catch} */
  const out = {
    id: asText(rec.id) || uid(),
    key: k,
    date,
    timestamp,
    method,
    opts: { ...opts, ...readOptions(rec.opts) },
    ball: values.ball,
    game: values.game,
    count: asCount(rec.count),
    elapsedMs: asCount(rec.elapsedMs) || asCount(rec.elapsedSeconds) * 1000,
    odds: asCount(rec.odds) || asCount(rec.baseOdds),
    luck: Number.isFinite(rec.luck) ? rec.luck : null,
    phases: asCount(rec.phases),
    nickname: asText(rec.nickname),
    gender: ['m', 'f'].includes(rec.gender) ? rec.gender : '',
    notes: asText(rec.notes),
    huntId: asText(rec.huntId) || null,
    updatedAt: asTime(rec.updatedAt) || timestamp
  };
  for (const f of CATCH_FIELDS) if (isScalar(rec[f]) && rec[f] !== '') out[f] = rec[f];
  if (asText(rec.phaseOf)) out.phaseOf = asText(rec.phaseOf);
  if (!out.odds) out.odds = Math.round(oddsAt({ game: out.game || 'other', method: out.method, opts: out.opts }));
  if (Object.keys(later).length) Object.assign(out, { later });
  return { ...unknownFields(rec, out, [...CATCH_FIELDS, 'phaseOf', 'later', 'caught', 'elapsedSeconds', 'baseOdds']), ...out };
}

/**
 * Accepte un tableau de captures (v3) ou un objet { clé: capture } (v1/v2).
 * @param {unknown} input
 * @returns {Catch[]}
 */
export function normalizeCatches(input) {
  if (Array.isArray(input)) return input.map(c => normalizeCatch(c)).filter(Boolean);
  if (input && typeof input === 'object') return Object.entries(input).map(([k, r]) => normalizeCatch(r, k)).filter(Boolean);
  return [];
}

/**
 * Dernière capture de chaque espèce (la plus récente).
 * @param {Catch[]} catches
 * @returns {Record<string, Catch>}
 */
export function latestByKey(catches) {
  const map = {};
  for (const c of catches) if (!map[c.key] || c.timestamp > map[c.key].timestamp) map[c.key] = c;
  return map;
}

/**
 * Tous les exemplaires de chaque espèce, du plus récent au plus ancien.
 * @param {Catch[]} catches
 * @returns {Record<string, Catch[]>}
 */
export function groupByKey(catches) {
  const map = {};
  for (const c of catches) (map[c.key] ||= []).push(c);
  Object.values(map).forEach(arr => arr.sort((a, b) => b.timestamp - a.timestamp));
  return map;
}
