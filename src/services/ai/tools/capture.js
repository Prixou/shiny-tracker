// « J'ai eu Évoli en 312 œufs » : l'assistant prépare la capture, une carte l'enregistre d'un geste.
/** @import { Tool } from './types.js' */
import { isAvailableIn } from '../../../data/pokedex.js';
import { isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID } from '../../../data/methods.js';
import { UNKNOWN_DATE } from '../../../domain/catch.js';
import { huntTotal } from '../../../domain/hunt.js';
import { huntMethodIn } from '../../../domain/newHunt.js';
import { isProvisionalGift } from '../../../domain/provisional.js';
import { countOf, formatDate, isoFromTimestamp, timestampFromIso, todayIso } from '../../../lib/format.js';
import { loadEncounters } from '../../encounters.js';
import { resolveOne } from './lookup.js';
import { resolveBall, resolveGame, resolveMethod } from './resolve.js';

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
      rencontres: { type: 'integer', description: 'Nombre de rencontres, d\'œufs ou de resets' },
      ball: { type: 'string', description: 'Nom français de la Ball' },
      date: { type: 'string', description: 'Date AAAA-MM-JJ, ou « inconnue » (aujourd\'hui par défaut)' },
      surnom: { type: 'string', description: 'Surnom du Pokémon' }
    },
    required: ['pokemon']
  },
  async run(args, { s, onAction }) {
    const p = resolveOne(args.pokemon);
    const g = resolveGame(args.jeu || s.settings.defaultGame || 'sv');
    const method = args.methode ? resolveMethod(args.methode, g, { other: true }).id
      : huntMethodIn(p, g.id, { data: await loadEncounters().catch(() => null), settings: s.settings });
    const count = Math.round(Number(args.rencontres) || 0);
    if (count < 0) throw new Error('Argument « rencontres » : nombre positif attendu.');
    const gift = method === 'event';
    const provisional = gift && isProvisionalGift(p, g.id);
    const extra = {
      game: g.id,
      method,
      ...(provisional ? { provisional } : {}),
      ...readDate(args.date),
      ...(count ? { count } : {}),
      ...(args.ball ? { ball: resolveBall(args.ball, g).id } : {}),
      ...(args.surnom?.trim() ? { nickname: args.surnom.trim().slice(0, 40) } : {})
    };

    const hunt = s.hunts.find(h => h.status === 'active' && h.targetId === p.key);
    const warnings = [];
    if (isLockedIn(p, g.id) && !gift) warnings.push(`${p.name} est Shiny Lock dans ${g.short} d'après l'app : vérifie le jeu, ou dis s'il vient d'une distribution.`);
    else if (g.dexes && !isAvailableIn(p, g.id)) warnings.push(`${p.name} n'est pas dans ${g.short} d'après l'app : vérifie le jeu.`);
    if (extra.date && s.catches.some(c => c.key === p.key && c.game === g.id && c.date === extra.date)) {
      warnings.push(`Déjà enregistré ${extra.date === todayIso() ? 'aujourd\'hui' : `le ${formatDate(extra.date)}`} dans ce jeu.`);
    }
    if (hunt) warnings.push(`Une chasse est en cours pour ${p.name} (${countOf(huntTotal(hunt))}) : le bouton « Shiny trouvé ! » de la chasse garde ses rencontres et son temps.`);

    onAction({ type: 'capture', key: p.key, extra, warnings, label: null });
    const missing = Object.entries({ jeu: args.jeu, methode: args.methode, rencontres: args.rencontres, ball: args.ball, date: args.date }).filter(([, v]) => v == null || v === '').map(([k]) => k);
    return {
      en_attente: true,
      pokemon: p.name,
      jeu: g.short,
      methode: METHOD_BY_ID[method]?.name,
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
