// Recherche et descriptions partagées par les outils de l'assistant.
/** @import { Pokemon } from '../../../data/pokedex.js' */
import { BASE_FORMS, fullName } from '../../../data/formNames.js';
import { MAIN_DEX, POKEDEX, getPokemon, gamesFor } from '../../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID, unitOf } from '../../../data/methods.js';
import { REGION_BY_ID, TYPE_BY_ID } from '../../../data/constants.js';
import { huntTotal, huntOdds, huntChance, huntElapsed } from '../../../domain/hunt.js';
import { closestNames, searchPokemon } from '../../../domain/search.js';
import { normalize } from '../../../lib/text.js';
import { countOf, fmtOdds, formatDuration } from '../../../lib/format.js';

export const regionName = id => REGION_BY_ID[id]?.name || id;
export const typeNames = types => types.map(t => TYPE_BY_ID[t]?.name || t);

const SEX_WORDS = /** @type {Map<string, 'm' | 'f'>} */ (new Map([['♀', 'f'], ['femelle', 'f'], ['female', 'f'], ['♂', 'm'], ['male', 'm']]));

/**
 * Nom et sexe dits ensemble : « Gardevoir femelle » donne « gardevoir » et « f ».
 * @param {string} query
 * @returns {{ name: string, sex: 'm' | 'f' | undefined }}
 */
export function splitSex(query) {
  const words = normalize(query).replace(/[♀♂]/g, ' $&').split(' ');
  return { name: words.filter(w => !SEX_WORDS.has(w)).join(' '), sex: SEX_WORDS.get(words.find(w => SEX_WORDS.has(w))) };
}

/**
 * Pokémon désignés par leur clé, leur numéro (l'espèce d'abord) ou leur nom exact : français, anglais, ou officiel pour une
 * forme de base (« Salarsen Forme Aigüe »).
 * @param {string} q
 * @param {Pokemon[]} pool
 * @returns {Pokemon[]}
 */
function named(q, pool) {
  const direct = getPokemon(q);
  if (direct) return [direct];
  if (/^#?\d+$/.test(q)) return pool.filter(p => p.id === Number(q.replace('#', '')));
  const n = normalize(q);
  const found = pool.filter(p => normalize(p.name) === n || normalize(p.enName) === n);
  // « Zarbi ? » et « Zarbi ! » ne se distinguent de « Zarbi » que par leur ponctuation.
  const typed = s => s.toLowerCase().replace(/\s/g, '');
  const same = found.filter(p => typed(p.name) === typed(q));
  if (found.length) return same.length ? same : found;
  return pool.filter(p => normalize(fullName(p)) === n);
}

/**
 * @param {string} query
 * @param {Pokemon[]} pool
 * @returns {{ found: Pokemon[], sure: boolean }} `sure` : le premier est celui demandé, les autres ne sont que ses formes.
 */
function look(query, pool) {
  const q = String(query ?? '').trim();
  if (!q) return { found: [], sure: false };
  const exact = named(q, pool);
  if (exact.length) return { found: exact, sure: true };
  const found = searchPokemon(pool, q);
  // Une Méga-Évolution ou une Gigamax se nomme : sans ce mot, « Nigirigon courbé » est Nigirigon.
  const plain = found.filter(p => p.variantKind !== 'mega' && p.variantKind !== 'gmax');
  // Peu de femelles ont leur propre fiche : pour les autres, le sexe ne change pas le Pokémon.
  const { name, sex } = splitSex(q);
  return found.length || !sex ? { found, sure: plain.length === 1 && plain[0] === found[0] } : look(name, pool);
}

/** Retrouve un Pokémon à partir d'un nom (FR ou EN), d'un numéro ou d'une clé interne. */
export const findPokemon = (query, { all = false } = {}) => look(query, all ? POKEDEX : MAIN_DEX).found.slice(0, 5);

/** Pokémon cités au plus quand un nom peut en désigner plusieurs. */
const MAX_CITED = 6;
/** « 29 (Nidoran♀), 32 (Nidoran♂) » : les premiers de la liste, puis combien il en reste. @param {Pokemon[]} list */
export const cite = list => list.slice(0, MAX_CITED).map(p => `${p.key} (${fullName(p)})`).join(', ')
  + (list.length > MAX_CITED ? ` et ${countOf(list.length - MAX_CITED, 'autres')}` : '');

/** Que faire d'un nom que l'app ne connaît pas. @param {string} query */
export function adviseName(query) {
  const close = closestNames(POKEDEX, splitSex(query).name);
  return close.length ? `Noms proches : ${cite(close)}.` : 'Essaie son nom anglais, son numéro ou le début de son nom.';
}

/**
 * Un seul Pokémon, ou une erreur explicite pour le modèle : introuvable, ou plusieurs à départager.
 * @param {string} query
 * @returns {Pokemon}
 */
export function resolveOne(query) {
  const { found, sure } = look(query, POKEDEX);
  if (!found.length) throw new Error(`Pokémon introuvable : « ${query} ». ${adviseName(query)}`);
  if (sure || found.length === 1) return found[0];
  throw new Error(`Pokémon à préciser : « ${query} » peut être ${cite(found)}. Demande lequel à l'utilisateur s'il ne l'a pas dit.`);
}

/**
 * Pokémon et son sexe, dit dans le nom ou à part. La femelle a parfois sa fiche : « Pikachu », femelle, est « 25-f ».
 * @param {string} query
 * @param {'m' | 'f'} [said]
 * @returns {{ p: Pokemon, sex: 'm' | 'f' | undefined }}
 */
export function resolveWithSex(query, said) {
  const sex = said || splitSex(query).sex;
  // « Nidoran » : seul le sexe dit lequel des deux.
  const vague = said && look(query, POKEDEX).found.length > 1;
  const p = resolveOne(vague ? `${query} ${said === 'f' ? '♀' : '♂'}` : query);
  const own = sex === 'f' ? `${p.key}-f` : sex === 'm' && p.variantKind === 'gender' ? p.baseId : p.key;
  return { p: getPokemon(own) || p, sex };
}

/** Fiche courte d'un Pokémon, avec l'état de la collection. */
export function describePokemon(p, s) {
  const copies = s.catchesByKey[p.key]?.length || 0;
  return {
    cle: p.key,
    nom: p.name,
    nom_anglais: p.enName,
    forme: BASE_FORMS[p.key],
    numero: p.id,
    types: typeNames(p.types),
    region: regionName(p.region),
    generation: p.gen,
    categorie: p.isMythical ? 'fabuleux' : p.isLegendary ? 'légendaire' : p.isStarter ? 'starter' : null,
    shiny_capture: copies > 0,
    exemplaires: copies,
    dans_mes_objectifs: !!s.wishlist[p.key],
    shiny_lock_partout: p.isShinyLocked,
    jeux: gamesFor(p).filter(g => !isLockedIn(p, g.id)).map(g => g.short)
  };
}

/** Résumé d'une chasse pour le modèle. */
export function huntSummary(h) {
  const p = getPokemon(h.targetId);
  return {
    pokemon: p?.name || h.targetId,
    cle: h.targetId,
    jeu: GAME_BY_ID[h.game]?.short || h.game,
    methode: METHOD_BY_ID[h.method]?.name || h.method,
    compteur: countOf(huntTotal(h), unitOf(h)),
    taux_actuel: fmtOdds(huntOdds(h)),
    chance_cumulee: `${Math.round(huntChance(h) * 1000) / 10} %`,
    duree: formatDuration(huntElapsed(h)),
    phases: h.phases.length
  };
}
