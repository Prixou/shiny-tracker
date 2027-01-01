// « J'ai eu Évoli en 312 œufs » : l'assistant prépare la capture, une carte l'enregistre d'un geste.
/** @import { Tool } from './types.js' */
import { isAvailableIn } from '../../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID, activeOptions, unitOf } from '../../../data/methods.js';
import { isDynamic, oddsContext } from '../../../data/odds.js';
import { UNKNOWN_DATE } from '../../../domain/catch.js';
import { countedOdds, sameOdds } from '../../../domain/catchOrigin.js';
import { ancestorsOf } from '../../../domain/family.js';
import { huntTotal } from '../../../domain/hunt.js';
import { canHuntWith, huntMethodIn, huntWarning } from '../../../domain/newHunt.js';
import { localForm } from '../../../domain/places.js';
import { isProvisionalGift } from '../../../domain/provisional.js';
import { countOf, fmtOdds, formatDate, isoFromTimestamp, timestampFromIso, todayIso } from '../../../lib/format.js';
import { clip } from '../../../lib/text.js';
import { loadEncounters } from '../../encounters.js';
import { resolveWithSex, splitSex } from './lookup.js';
import { resolveMethodOptions } from './methodOptions.js';
import { resolveBall, resolveGame, resolveMethod } from './resolve.js';

/** Impossible ainsi dans ce jeu, même en faisant évoluer ensuite une de ses pré-évolutions ? */
const cannotHunt = (p, cfg, data) => [p, ...ancestorsOf(p)].every(q => canHuntWith(q, cfg, data) === false);

/** Date dictée (aujourd'hui par défaut), avec l'horodatage qui classe la capture. */
function readDate(value) {
  const text = (value || '').trim();
  if (/^inconnue?$/i.test(text)) return { ...UNKNOWN_DATE };
  if (!text || text === todayIso()) return { date: todayIso(), timestamp: Date.now() };
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(text) ? timestampFromIso(text) : NaN;
  if (Number.isNaN(timestamp) || isoFromTimestamp(timestamp) !== text) throw new Error(`Argument « date » : « ${value} » n'est pas une date (AAAA-MM-JJ attendu, ou « inconnue »).`);
  if (text > todayIso()) throw new Error(`Argument « date » : ${text} est dans le futur.`);
  return { date: text, timestamp };
}

/** Nombre entier dicté (0 : non précisé). */
function readNumber(name, value) {
  const n = Math.round(Number(value) || 0);
  if (n < 0) throw new Error(`Argument « ${name} » : nombre positif attendu.`);
  return n;
}

const SEXES = { m: 'mâle', f: 'femelle' };

/** @type {Tool} */
export const proposerCapture = {
  name: 'proposer_capture',
  description: 'Prépare l\'enregistrement d\'un shiny que l\'utilisateur dit avoir obtenu : une carte « Enregistrer la capture » s\'affiche, rien n\'est écrit tant qu\'il n\'a pas appuyé dessus. Ne remplis que ce qu\'il a dit : ce qui manque prend les valeurs habituelles de l\'app, rappelées dans la réponse (« non_precise »).',
  schema: {
    type: 'object',
    properties: {
      pokemon: { type: 'string', description: 'Clé interne ou nom' },
      jeu: { type: 'string', description: 'Jeu (identifiant ou nom)' },
      methode: { type: 'string', description: 'Méthode de chasse (identifiant ou nom), « distribution » pour un cadeau reçu, « autre » si aucune ne convient' },
      reglages: { type: 'array', items: { type: 'string' }, description: 'Réglages de la méthode qu\'il a dits, un par élément : « Apparition massive », « Brillance Nv. 3 » (sandwich ou donut), « Parfum », « Cadeau » (starter, fossile), « Recherche Parfaite »… Le Charme Chroma est déjà compté d\'après « Mes jeux »' },
      rencontres: { type: 'integer', description: 'Nombre de rencontres, d\'œufs, de resets ou de KO' },
      taux: { type: 'integer', description: 'Taux, seulement s\'il le donne lui-même : 512 pour « 1/512 » (sinon, l\'app le calcule)' },
      sexe: { type: 'string', enum: Object.values(SEXES), description: 'Sexe du Pokémon' },
      ball: { type: 'string', description: 'Nom français de la Ball' },
      date: { type: 'string', description: 'Date AAAA-MM-JJ, ou « inconnue » (aujourd\'hui par défaut)' },
      surnom: { type: 'string', description: 'Surnom du Pokémon' }
    },
    required: ['pokemon']
  },
  async run(args, { s, onAction }) {
    const { p, sex } = resolveWithSex(args.pokemon, splitSex(args.sexe).sex);
    const g = resolveGame(args.jeu || s.settings.defaultGame || 'sv');
    const data = await loadEncounters().catch(() => null);
    const method = args.methode ? resolveMethod(args.methode, g, { other: true }).id : huntMethodIn(p, g.id, { data, settings: s.settings });
    const opts = resolveMethodOptions(args.reglages || [], g, METHOD_BY_ID[method], args.methode);
    const count = readNumber('rencontres', args.rencontres);
    const auto = countedOdds({ game: g.id, method, opts, count }, s.settings);
    const rate = readNumber('taux', args.taux);
    const odds = rate || auto.odds;
    const gift = method === 'event';
    const provisional = gift && isProvisionalGift(p, g.id);
    const extra = {
      game: g.id,
      method,
      opts,
      odds,
      ...(sameOdds(odds, auto.odds) ? { luck: auto.luck } : { customOdds: odds }),
      // « Pikachu ♀ » : la fiche dit déjà le sexe.
      ...(sex && !/[♀♂]/.test(p.name) ? { gender: sex } : {}),
      ...(provisional ? { provisional } : {}),
      ...readDate(args.date),
      ...(count ? { count } : {}),
      ...(args.ball ? { ball: resolveBall(args.ball, g).id } : {}),
      ...(args.surnom?.trim() ? { nickname: clip(args.surnom.trim(), 40) } : {})
    };

    const hunts = s.hunts.filter(h => h.status === 'active' && h.targetId === p.key);
    const hunt = hunts.find(h => h.game === g.id) || hunts[0];
    const warnings = [];
    const local = canHuntWith(p, { game: g.id, method }, data) ? null : localForm(p, g.id);
    const impossible = !gift && cannotHunt(p, { game: g.id, method }, data);
    if (isLockedIn(p, g.id) && !gift) warnings.push(`${p.name} est Shiny Lock dans ${g.short} d'après l'app : vérifie le jeu, ou dis s'il vient d'une distribution.`);
    else if (local) warnings.push(`Dans ${g.short}, on rencontre ${local.name}, pas cette forme : vérifie la forme ou le jeu.`);
    else if (g.dexes && !isAvailableIn(p, g.id)) warnings.push(`${p.name} n'est pas dans ${g.short} d'après l'app : vérifie le jeu.`);
    else if (impossible) warnings.push(`${huntWarning(p, { game: g.id, method }, data)} Vérifie la méthode.`);
    if (extra.date && s.catches.some(c => c.key === p.key && c.game === g.id && c.date === extra.date)) {
      warnings.push(`Déjà enregistré ${extra.date === todayIso() ? 'aujourd\'hui' : `le ${formatDate(extra.date)}`} dans ce jeu.`);
    }
    if (hunt) {
      const counted = countOf(huntTotal(hunt), unitOf(hunt));
      warnings.push(hunt.game === g.id
        ? `Une chasse est en cours pour ${p.name} (${counted}) : le bouton « Shiny trouvé ! » de la chasse garde son compteur et son temps.`
        : `Ta chasse en cours pour ${p.name} est dans ${GAME_BY_ID[hunt.game]?.short} (${counted}) : vérifie le jeu.`);
    }
    if ((args.methode || args.reglages?.length) && !count && !rate && isDynamic(oddsContext(extra))) {
      warnings.push('Sans compteur (chaîne, KO), c\'est le taux de départ qui est noté.');
    }

    onAction({ type: 'capture', key: p.key, extra, warnings, label: null });
    const missing = Object.entries({ jeu: args.jeu, methode: args.methode, rencontres: args.rencontres, ball: args.ball, date: args.date }).filter(([, v]) => v == null || v === '').map(([k]) => k);
    return {
      en_attente: true,
      pokemon: p.name,
      jeu: g.short,
      methode: METHOD_BY_ID[method]?.name,
      reglages: activeOptions(extra).join(', ') || undefined,
      taux: gift ? undefined : fmtOdds(odds),
      sexe: SEXES[sex],
      rencontres: count || null,
      date: extra.date || 'inconnue',
      provisoire: provisional || undefined,
      exemplaires_deja_enregistres: s.catchesByKey[p.key]?.length || 0,
      non_precise: missing.length ? missing : undefined,
      alertes: warnings.length ? warnings : undefined,
      message: 'Carte affichée. L\'utilisateur doit appuyer sur « Enregistrer » : ne dis pas que c\'est déjà fait. S\'il manque un détail important, demande-le.'
    };
  }
};
