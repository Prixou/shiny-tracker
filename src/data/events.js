// Agenda des évènements des jeux, mis à jour à la main (aucune source officielle exploitable par l'app).
// Chaque évènement est recoupé : deux sources, dont l'officielle quand elle existe. Sinon : `approx`.
import { frSpaces } from '../lib/format.js';

/**
 * Pokémon offert, à noter dans la collection une fois reçu.
 * @typedef {object} EventGift
 * @property {string} key Clé du Pokémon.
 * @property {string} game Jeu noté dans la capture (« other » pour un cadeau de Pokémon HOME).
 * @property {string} [note] Condition ou détail, affiché sous son nom.
 * @property {string} [ball] Poké Ball, si elle est connue.
 * @property {number} [level] Niveau, s'il est connu.
 */

/**
 * Évènement de l'agenda. Dates en UTC : « AAAA-MM-JJ » pour des journées entières ou une heure non
 * annoncée, date et heure ISO sinon.
 * @typedef {object} GameEvent
 * @property {string} id Unique.
 * @property {string} game
 * @property {'raid' | 'outbreak' | 'distribution' | 'code' | 'release' | 'deadline' | 'tournament'} type
 * @property {string} title
 * @property {string} start
 * @property {string | null} end null : aucune date de fin connue.
 * @property {string} desc
 * @property {string} url
 * @property {'gift' | 'boost'} [shiny] Shiny offert, ou taux shiny boosté.
 * @property {number} [stars] Étoiles du raid.
 * @property {boolean} [home] Cadeau de l'app mobile Pokémon HOME.
 * @property {string[]} [codes]
 * @property {EventGift[]} [gifts] Shiny offerts.
 * @property {string[]} [pokemon] Clés des autres Pokémon concernés.
 * @property {{ keys: string[], cfg: import('../domain/types.js').OddsConfig }} [hunt] Chasse proposée pendant l'évènement.
 * @property {boolean} [approx] Informations à confirmer.
 * @property {boolean} [important]
 * @property {boolean} [plan] Bouton vers le plan de la Banque.
 */

export const EVENTS_UPDATED = '2026-12-31';

export const EVENT_TYPES = {
  raid: { label: 'Raid', icon: '💎' },
  outbreak: { label: 'Apparitions massives', icon: '✨' },
  distribution: { label: 'Distribution', icon: '🎁' },
  code: { label: 'Code', icon: '🔑' },
  release: { label: 'Sortie', icon: '📦' },
  deadline: { label: 'Échéance', icon: '⏳' },
  tournament: { label: 'Compétition', icon: '🏆' }
};

// Où recevoir un cadeau dans Légendes Z-A (libellés du jeu).
const ZA_GIFTS = 'Menu principal (X), « Jeu en ligne », « Cadeaux Mystère »';
const ZA_BY_CODE = `${ZA_GIFTS}, puis « Via un code ou un mot de passe ».`;
const ZA_BY_INTERNET = `${ZA_GIFTS}, puis « Via Internet ».`;

/** @type {GameEvent[]} */
const LIST = [
  // Shiny offerts
  {
    id: 'za-shiny-xerneas', game: 'za', type: 'distribution', shiny: 'gift',
    title: 'Xerneas chromatique offert',
    start: '2026-11-12', end: '2027-01-07', codes: ['CELEBRATE30TH'],
    desc: `${ZA_BY_CODE} Une fois par sauvegarde. L'heure de fin n'est pas annoncée : n'attends pas le dernier jour.`,
    url: 'https://www.pokemon.com/fr/actualites/obtenez-xerneas-chromatique-dans-legendes-pokemon-z-a-en-tant-que-cadeau-mystere',
    gifts: [{ key: '716', game: 'za', note: 'Niveau 100, en Mémoire Ball', ball: 'memoireball', level: 100 }]
  },
  {
    id: 'za-shiny-yveltal', game: 'za', type: 'distribution', shiny: 'gift',
    title: 'Yveltal chromatique offert',
    start: '2026-12-10', end: '2027-02-04', codes: ['ENJ0YH0L1DAYS'],
    desc: `${ZA_BY_CODE} Une fois par sauvegarde. Dans le code, les deux 0 et le 1 sont des chiffres.`,
    url: 'https://www.pokemon.com/fr/actualites/obtenez-yveltal-chromatique-dans-legendes-pokemon-z-a-en-tant-que-cadeau-mystere',
    gifts: [{ key: '717', game: 'za', note: 'Niveau 100, en Mémoire Ball', ball: 'memoireball', level: 100 }]
  },
  {
    // Début : dernier ajout (Volcanion). Les autres sont offerts depuis octobre 2024 à février 2025.
    id: 'home-shiny-gifts', game: 'other', type: 'distribution', shiny: 'gift', home: true,
    title: 'Six Pokémon chromatiques offerts par Pokémon HOME',
    start: '2026-04-27', end: null,
    desc: 'Dans l\'app mobile, une fois par compte. Dépose dans HOME tous les Pokémon des Pokédex indiqués, venus de ce jeu (pas forcément tous en même temps), puis confirme dans l\'onglet « Jeux ». Le cadeau t\'attend dans « Cadeaux Mystère ».',
    url: 'https://www.pokekalos.fr/jeux/autres/home/articles-les-pokemon-offerts-1776.html',
    gifts: [
      { key: '721', game: 'other', note: 'Z-A : Pokédex d\'Illumis, Extra Dex et Méga-Dex' },
      { key: '905', game: 'other', note: 'Légendes Arceus : Pokédex de Hisui' },
      { key: '490', game: 'other', note: 'Diamant Étincelant / Perle Scintillante : Pokédex de Sinnoh' },
      { key: '647', game: 'other', note: 'Épée / Bouclier : Pokédex de Galar, d\'Isolarmure et de Couronneige' },
      { key: '808', game: 'other', note: 'Let\'s Go : Pokédex de Kanto' },
      { key: '648', game: 'other', note: 'Écarlate / Violet : Pokédex de Paldea, de Septentria et de Myrtille' }
    ]
  },

  // En cours et à venir
  {
    id: 'sv-raids-paradox', game: 'sv', type: 'raid', stars: 5,
    title: 'Raids de Serpente-Eau et Vert-de-Fer',
    start: '2026-12-04', end: '2027-01-07',
    desc: 'Serpente-Eau (Téra Eau) dans Écarlate, Vert-de-Fer (Téra Psy) dans Violet. Une seule capture par sauvegarde, jamais chromatique.',
    url: 'https://www.pokebip.com/news/7667/ecarlate-et-violet-retour-de-serpente-eau-et-vert-de-fer',
    pokemon: ['1009', '1010']
  },
  {
    id: 'za-vivillon-pokeball', game: 'za', type: 'distribution',
    title: 'Prismillon Motif Poké Ball',
    start: '2026-11-06T06:00:00Z', end: '2027-02-26T01:59:00Z',
    desc: `${ZA_BY_INTERNET} Une fois par sauvegarde. Niveau 66, non chromatique.`,
    url: 'https://www.pokemon.com/fr/actualites/obtenez-un-prismillon-motif-poke-ball-dans-legendes-pokemon-z-a',
    pokemon: ['v-vivillon-poke-ball']
  },
  {
    id: 'bank-closing', game: 'other', type: 'deadline', important: true,
    title: 'Fermeture de la Banque Pokémon et de Poké Transfert',
    start: '2026-08-13T00:00:00Z', end: '2027-02-26T03:00:00Z',
    desc: 'Après, plus aucun transfert depuis la 3DS, la DS ou la Console virtuelle vers Pokémon HOME. Il faut l\'abonnement Premium de HOME pour transférer. La Banque ne s\'installe plus sur une 3DS qui ne l\'a jamais eue : garde-la sur la tienne.',
    url: 'https://support.pokemon.com/hc/en-us/articles/52629477077012-Pok%C3%A9mon-Bank-and-Pok%C3%A9mon-HOME', plan: true
  },
  {
    id: 'champions-reg-md', game: 'champions', type: 'tournament',
    title: 'Pokémon Champions : règlement M-D des combats classés',
    start: '2026-12-02T02:00:00Z', end: '2027-03-03T01:59:00Z',
    desc: 'Le règlement du moment autorise 24 Pokémon et 4 Méga-Évolutions de plus que le précédent.',
    url: 'https://www.pokemon.com/us/news/regulation-set-m-d-is-now-live-in-pokemon-champions'
  },
  {
    id: 'za-code-prepar1ng', game: 'za', type: 'code',
    title: 'Un code pour des objets de soin et des Hyper Balls',
    start: '2025-12-04', end: '2027-03-31', codes: ['PREPAR1NG'],
    desc: `10 Hyper Balls, 5 Rappels Max et 10 Guérisons, une fois par sauvegarde. ${ZA_BY_CODE} Le 1 est un chiffre.`,
    url: 'https://www.pokekalos.fr/jeux/switch/lpza/articles-distributions-internet-6134.html'
  },
  {
    id: 'home-frlg-celebi', game: 'frlg', type: 'distribution', home: true,
    title: 'Celebi offert pour le Pokédex de Kanto',
    start: '2026-10-07', end: null,
    desc: 'HOME accepte les Pokémon de Rouge Feu / Vert Feuille sur Switch (aller simple). Dépose les 150 Pokémon de Kanto (sans Mew) pour recevoir Celebi dans l\'app mobile. Rien ne dit qu\'il soit chromatique. Dans le jeu, vaincre la Ligue donne aussi le Ticketmystik (Lugia, Ho-Oh) et le Ticket Aurora (Deoxys).',
    url: 'https://www.nintendolife.com/news/2026/10/pokemon-home-firered-and-leafgreen-compatibility-update-now-live-version-4-1-0',
    pokemon: ['251']
  },
  {
    id: 'sv-codes-cosmetic', game: 'sv', type: 'code', approx: true,
    title: 'Codes Cadeaux Mystère : tenues et coques de Motismart',
    start: '2026-01-01', end: null,
    codes: ['STRACKSU1T', 'VTRACKSU1T', 'SB00KC0VER', 'VB00KC0VER', 'NE0R0T0MC0VER'],
    desc: 'Uniquement décoratif. Les codes en S sont pour Écarlate, ceux en V pour Violet. Aucune date de fin annoncée, mais les guides de décembre 2026 ne sont pas d\'accord sur ceux qui marchent encore : essaie-les.',
    url: 'https://www.dexerto.com/pokemon/pokemon-scarlet-violet-mystery-gift-codes-rewards-1906520/'
  },
  {
    id: 'za-mega-garchomp-z', game: 'za', type: 'distribution',
    title: 'Méga-Carchacrok Z (Méga-Dimension)',
    start: '2026-02-27', end: null,
    desc: `${ZA_BY_INTERNET} Une faille particulière s'ouvre : bats Méga-Carchacrok Z pour obtenir la Carchacrokite Z. Il faut l'extension Méga-Dimension et une première aventure extradimensionnelle terminée.`,
    url: 'https://legends.pokemon.com/fr-fr/news/mega-garchomp-z',
    pokemon: ['v-garchomp-mega-z']
  },
  {
    id: 'champions-global-challenge-4', game: 'champions', type: 'tournament',
    title: 'Pokémon Champions : Défi Mondial IV (2027)',
    start: '2027-01-29T02:00:00Z', end: '2027-02-01T01:59:00Z',
    desc: 'Compétition en ligne au règlement M-D. Inscriptions dans le jeu à partir du 22 janvier (Combats, Compétitions en ligne).',
    url: 'https://victoryroad.pro/2027-global-challenge-iv/'
  },

  // Passés
  {
    id: 'sv-powerhouse-reruns', game: 'sv', type: 'raid', stars: 7,
    title: 'Raids surpuissants : Carchacrok, Trioxhydre, Muplodocus, Ékaïser, Lanssorien, Glaivodo',
    start: '2026-10-23', end: '2026-12-03',
    desc: 'Une espèce par semaine, avec l\'Insigne Surpuissant. Jamais chromatiques.',
    url: 'https://bulbapedia.bulbagarden.net/wiki/Tera_Raid_Battle_events',
    pokemon: ['445', '635', '706', '784', '887', '998']
  },
  {
    id: 'za-switch2-edition', game: 'za', type: 'release',
    title: 'Z-A et Méga-Dimension en boîte sur Switch\u00a02',
    start: '2026-10-29', end: '2026-10-29',
    desc: 'Le jeu et l\'extension sur une seule cartouche, avec un code pour 100 Hyper Balls, valable une seule fois.',
    url: 'https://www.nintendolife.com/news/2026/09/pokemon-legends-z-a-is-getting-a-new-switch-2-physical-release-next-month'
  },
  {
    id: 'champions-october-challenge', game: 'champions', type: 'tournament',
    title: 'Pokémon Champions : compétition mensuelle d\'octobre',
    start: '2026-10-16T02:00:00Z', end: '2026-10-26T01:59:00Z',
    desc: 'Inscriptions du 16 au 26 octobre, combats du 23 au 26 (simples, 3 Pokémon, règlement M-C). Récompense : Palarticho.',
    url: 'https://pocketmonsters.net/news/9608'
  },
  {
    id: 'sv-tyranitar-7', game: 'sv', type: 'raid', stars: 7,
    title: 'Raid surpuissant : Tyranocif (Téra Spectre)',
    start: '2026-10-02', end: '2026-10-08',
    desc: 'Tyranocif porte l\'Insigne Surpuissant. Jamais chromatique.',
    url: 'https://www.serebii.net/scarletviolet/teraraidbattleevents.shtml',
    pokemon: ['248']
  },
  {
    id: 'sv-glimmet-outbreak', game: 'sv', type: 'outbreak', shiny: 'boost',
    title: 'Apparitions massives de Germéclat et Floréclat',
    start: '2026-08-07', end: '2026-08-13',
    desc: '+0,5 % de chance shiny, en plus du sandwich et du Charme. Dans une chasse, c\'est l\'option « Évènement shiny boosté ».',
    url: 'https://www.serebii.net/scarletviolet/massoutbreakevent/glimmetandglimmoraoutbreaks.shtml',
    hunt: { keys: ['969', '970'], cfg: { game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling: 3, eventBoost: true } } }
  }
];

/** Évènements, textes à la typographie française (espaces insécables). */
export const EVENTS = LIST.map(e => ({
  ...e,
  title: frSpaces(e.title),
  desc: frSpaces(e.desc),
  ...(e.gifts ? { gifts: e.gifts.map(g => (g.note ? { ...g, note: frSpaces(g.note) } : g)) } : {})
}));

/**
 * Instant de fin en millisecondes (Infinity si inconnu). Une date sans heure compte toute la journée.
 * @param {Pick<GameEvent, 'end'>} e
 * @returns {number}
 */
export const eventEnd = e => (!e.end ? Infinity : Date.parse(e.end.length === 10 ? `${e.end}T23:59:59Z` : e.end));

/**
 * Statut d'un évènement à un instant donné.
 * @param {Pick<GameEvent, 'start' | 'end'>} e
 * @param {number} [now]
 * @returns {'live' | 'soon' | 'past'}
 */
export function eventStatus(e, now = Date.now()) {
  if (now > eventEnd(e)) return 'past';
  return now < Date.parse(e.start) ? 'soon' : 'live';
}
