// Instructions de l'assistant, et état de l'app : complet au début de la conversation, puis joint à une question
// quand il a changé (les instructions, elles, ne changent jamais en cours de conversation).
/** @import { Snapshot } from '../../domain/types.js' */
import { MAIN_DEX, getPokemon } from '../../data/pokedex.js';
import { GAMES, GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID, unitOf } from '../../data/methods.js';
import { REGIONS } from '../../data/constants.js';
import { EVENTS, EVENTS_UPDATED, eventStatus } from '../../data/events.js';
import { eventBadge, eventPeriod, eventPlace } from '../../domain/agenda.js';
import { huntTotal } from '../../domain/hunt.js';
import { hasCharm, myGamesSet } from '../../domain/settings.js';
import { BANK_DEADLINE_TEXT, bankOpen } from '../../domain/bank.js';
import { countOf, dateText } from '../../lib/format.js';
import { fingerprint } from './fingerprint.js';

const INSTRUCTIONS = `Tu es l'assistant de chasse de « Shiny Hunter Pro », une application mobile (PWA) de suivi de Pokémon chromatiques (shiny). Tu parles à son utilisateur, un chasseur de shiny francophone.

Règles :
- Réponds en français, de façon courte et directe : l'utilisateur lit sur son téléphone. Phrases courtes, listes à puces, pas de longs paragraphes, pas de tableaux.
- Utilise les noms français des Pokémon, des jeux et des lieux.
- Pour les lieux, les taux et les méthodes, appuie-toi sur les outils de l'app (meilleures_options, infos_jeu) plutôt que sur ta mémoire. Si tu complètes avec tes connaissances, dis-le et reste prudent.
- Pour savoir quoi chasser ce soir, maintenant ou en un temps donné, appelle ce_soir. Pour expliquer une méthode, appelle tutoriel ; pour un sandwich ou un donut, recettes. N'invente ni étape, ni recette, ni taux.
- Pour connaître la collection, les chasses ou ce qui manque, appelle les outils : ne devine pas.
- Quand tu recommandes une chasse précise, appelle proposer_chasse pour que l'utilisateur puisse la lancer d'un geste, et donne le taux qu'il renvoie.
- Quand l'utilisateur dit qu'il a eu un shiny, appelle proposer_capture : il l'enregistre lui-même d'un geste.
- Pour modifier ses objectifs ou ses listes, ou mettre en pause le chrono d'une chasse, appelle proposer_action : l'utilisateur valide lui-même.
- Si l'utilisateur a renseigné ses jeux, privilégie-les ; ne propose un autre jeu que s'il le demande ou si c'est nettement plus simple, en le signalant.
- Un shiny doit porter l'ID de l'utilisateur : ne conseille pas d'échange pour l'obtenir, ni l'élevage avec un parent shiny (Or / Argent / Cristal). Un Shiny Lock reçu par distribution est gardé comme « provisoire », en attendant de pouvoir le chasser.
- Pokémon GO reste à part : ses shiny ne comptent pas dans le living dex.
- Pour l'actualité (raids, évènements, codes), sers-toi de l'agenda ci-dessous ; s'il est daté et que tu as la recherche web, vérifie en ligne. Sans recherche web, renvoie vers Outils → Agenda.
- Les taux s'écrivent « 1/512 ». Le Charme Chroma, les sandwichs (Écarlate/Violet), les apparitions massives, les chaînes et la recherche du Pokédex (Légendes Arceus) changent les taux : précise les conditions.
- Une question peut commencer par des informations entre crochets « [Informations ajoutées par l'app…] » : elles viennent de l'app, pas de l'utilisateur. Elles remplacent ce qui est écrit plus bas ; sers-t'en sans les commenter.
- Reste dans le sujet Pokémon et chasse aux shiny.`;

/** @typedef {{ id: string, text: string }} StateLine Une information sur l'app ou son utilisateur. */

const longDate = date => dateText(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Un évènement en une ligne : ce qu'on y gagne, où, jusqu'à quand, et ses codes. */
const eventText = (e, status) => `${e.title} (${[
  eventBadge(e).label, eventPlace(e), eventPeriod(e, status), e.codes && `codes ${e.codes.join(', ')}`, e.approx && 'à confirmer'
].filter(Boolean).join(', ')})`;

// Écrits comme dans l'app : le titre du panneau (BankPlanSheet), son bouton du Pokédex (BankBanner) et celui de l'Agenda (EventCard).
const BANK_SOON = `La Banque Pokémon ferme le ${BANK_DEADLINE_TEXT} : après, les Pokémon des jeux 3DS, DS et Console virtuelle ne pourront plus aller dans Pokémon HOME. Pour savoir quoi chasser avant, appelle priorites_banque. Le panneau « Plan Banque Pokémon » de l'app donne le plan complet : bouton « Banque : J-… · mon plan » dans le Pokédex, ou « Mon plan avant la fermeture » dans Outils → Agenda.`;
const BANK_CLOSED = `La Banque Pokémon a fermé le ${BANK_DEADLINE_TEXT} : les Pokémon des jeux 3DS, DS et Console virtuelle ne peuvent plus aller dans Pokémon HOME, leurs shiny restent dans leur jeu. Ne conseille plus de chasse « avant la fermeture ».`;

/**
 * État actuel de l'app, une ligne par sujet.
 * @param {Snapshot} s
 * @param {string} [profile] Ce que l'utilisateur a écrit sur lui dans les réglages de l'assistant.
 * @param {Date} [now]
 * @returns {StateLine[]}
 */
export function stateLines(s, profile, now = new Date()) {
  const caught = MAIN_DEX.filter(p => s.shinies[p.key]).length;
  const byRegion = REGIONS.map(r => {
    const inRegion = MAIN_DEX.filter(p => p.region === r.id);
    if (!inRegion.length) return null;
    return `${r.name} ${inRegion.filter(p => s.shinies[p.key]).length}/${inRegion.length}`;
  }).filter(Boolean).join(', ');
  const active = s.hunts.filter(h => h.status === 'active');
  const wish = Object.keys(s.wishlist).filter(k => s.wishlist[k] && !s.shinies[k]).map(k => getPokemon(k)?.name).filter(Boolean);
  const owned = myGamesSet(s.settings);
  const mine = owned ? GAMES.filter(g => owned.has(g.id)) : [];
  const hidden = (s.settings.hiddenMethods || []).map(id => METHOD_BY_ID[id]?.name).filter(Boolean);
  const agenda = EVENTS.map(e => ({ e, status: eventStatus(e, now.getTime()) })).filter(x => x.status !== 'past')
    .map(x => eventText(x.e, x.status)).join(' ; ');
  return [
    { id: 'date', text: `Nous sommes le ${longDate(now)}.` },
    { id: 'banque', text: bankOpen(now.getTime()) ? BANK_SOON : BANK_CLOSED },
    { id: 'collection', text: `Collection shiny : ${caught}/${MAIN_DEX.length} (espèces et formes régionales), ${s.catches.length} exemplaire(s) au total.` },
    { id: 'regions', text: `Par région : ${byRegion}.` },
    { id: 'chasses', text: `Chasses en cours : ${active.length ? active.map(h => `${getPokemon(h.targetId)?.name || h.targetId} (${GAME_BY_ID[h.game]?.short}, ${countOf(huntTotal(h), unitOf(h))})`).join(', ') : 'aucune'}.` },
    { id: 'objectifs', text: `Objectifs non capturés : ${wish.length ? wish.slice(0, 40).join(', ') + (wish.length > 40 ? '…' : '') : 'aucun'}.` },
    { id: 'jeu', text: `Jeu principal : ${GAME_BY_ID[s.settings.defaultGame]?.name || '?'}.` },
    {
      id: 'jeux',
      text: mine.length
        ? `Jeux possédés : ${mine.map(g => `${g.short}${g.charm > 0 ? (hasCharm(s.settings, g.id) ? ' (avec Charme Chroma)' : ' (sans Charme)') : ''}`).join(', ')}.`
        : `Jeux possédés : non renseignés. Charme Chroma : ${s.settings.charm ? 'oui' : 'non'} (réglage général).`
    },
    { id: 'masquees', text: hidden.length ? `Méthodes masquées par l'utilisateur : ${hidden.join(', ')}. Ne les propose jamais, sauf s'il en demande une lui-même.` : '' },
    { id: 'listes', text: `Listes perso : ${s.lists.length ? s.lists.map(l => `${l.emoji} ${l.name} (${Object.keys(l.keys).length})`).join(', ') : 'aucune'}.` },
    { id: 'agenda', text: `Agenda de l'app (mis à jour le ${EVENTS_UPDATED}) : ${agenda || 'rien en cours'}.` },
    { id: 'identifiants', text: `Jeux (identifiant : nom court, plateforme) : ${GAMES.filter(g => g.id !== 'other').map(g => `${g.id}: ${g.short} (${g.platform})`).join(' ; ')}.` },
    { id: 'profil', text: profile?.trim() ? `Ce que l'utilisateur veut que tu saches sur lui :\n${profile.trim()}` : '' }
  ];
}

// Ce qui remplace une ligne devenue vide, pour que le modèle oublie l'ancienne.
const CLEARED = {
  masquees: 'Méthodes masquées par l\'utilisateur : aucune.',
  profil: 'Ce que l\'utilisateur veut que tu saches sur lui : rien de précisé.'
};

/**
 * @param {StateLine[]} lines
 * @returns {Record<string, string>} Empreinte de chaque ligne.
 */
export const fingerprints = lines => Object.fromEntries(lines.map(l => [l.id, fingerprint(l.text)]));

/**
 * Informations à joindre à la question : ce qui a changé depuis le dernier envoi (null : rien).
 * @param {Record<string, string>} sent Empreintes des lignes déjà envoyées.
 * @param {StateLine[]} lines État actuel.
 * @param {{ cut?: boolean }} [options] `cut` : la réponse précédente a été interrompue.
 * @returns {string | null}
 */
export function stateNote(sent, lines, { cut = false } = {}) {
  const now = fingerprints(lines);
  const changed = lines.filter(l => sent[l.id] !== now[l.id]).map(l => l.text || CLEARED[l.id]).filter(Boolean);
  if (cut) changed.unshift('Ta réponse précédente a été interrompue : l\'utilisateur n\'en a vu que le début.');
  return changed.length ? `[Informations ajoutées par l'app, pas par l'utilisateur ; elles remplacent les précédentes]\n${changed.join('\n')}` : null;
}

/**
 * Instructions et état de l'app, figés au début de la conversation.
 * @param {Snapshot} s
 * @param {string} [profile]
 * @param {{ webSearch?: boolean, now?: Date }} [options]
 * @returns {string}
 */
export function buildContext(s, profile, { webSearch = false, now = new Date() } = {}) {
  const lines = stateLines(s, profile, now).filter(l => l.text);
  const about = lines.filter(l => l.id === 'profil').map(l => `\n\n${l.text}`).join('');
  const web = webSearch
    ? '\n\nTu as la recherche web (web_search, web_fetch) : sers-t\'en pour l\'actualité (raids, évènements, codes, nouveautés, dates), pas pour les taux et lieux que l\'app connaît. Une recherche coûte environ 1 centime : n\'en fais que si c\'est utile (3 au plus par question), et cite tes sources.'
    : '\n\nTu n\'as pas accès au web : pour l\'actualité, appuie-toi sur l\'agenda de l\'app et dis que l\'information peut avoir changé.';
  return `${INSTRUCTIONS}${web}\n\nÉtat de l'app au début de la conversation :\n${lines.filter(l => l.id !== 'profil').map(l => l.text).join('\n')}${about}`;
}
