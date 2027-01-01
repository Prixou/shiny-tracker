// Rencontres uniques et cadeaux à part : jamais shiny, à l'ID d'un autre Dresseur, shiny à coup sûr, ou réservés à un objet.
// D'après les tables de PKHeX. Les espèces toujours bloquées dans un jeu sont dans games.js (GAME_LOCKS).

/**
 * Rencontres au bout d'un cadeau distribué à l'époque seulement : le shiny y était possible au taux normal, mais plus
 * personne ne peut y aller sans l'avoir gardé. Jeu → ce qu'il faut, et pour quels Pokémon.
 * @type {Record<string, { gift: string, keys: string[] }>}
 */
const OLD_GIFTS = {
  // Mew, Lugia, Ho-Oh, Latias et Latios de l'Île du Sud, Deoxys.
  rse: { gift: 'ticket', keys: ['151', '249', '250', '380', '381', '386'] },
  // Ruines Sinjoh : Dialga, Palkia ou Giratina, offert à qui vient avec un Arceus d'évènement.
  hgss: { gift: 'Arceus d\'évènement', keys: ['483', '484', '487'] },
  // Platine : Carte Membre (Darkrai) et Lettre Chen (Shaymin).
  dpp: { gift: 'objet', keys: ['491', '492'] }
};
/**
 * Ce qu'il faut pour cette rencontre, et qui n'est plus distribué (null : rien de tel).
 * @param {string} gameId
 * @param {string} mode
 * @param {string} key
 * @returns {string | null}
 */
export const oldGift = (gameId, mode, key) => (mode === 'static' && OLD_GIFTS[gameId]?.keys.includes(key) ? OLD_GIFTS[gameId].gift : null);

/**
 * Piafabec et Caratroc : leurs valeurs sont tirées au hasard en 2G, mais ils portent le nom et l'ID d'un autre Dresseur.
 * @type {Record<string, string[]>}
 */
const OTHERS_GIFTS = { gsc: ['21', '213'] };
/**
 * Ce cadeau vient-il d'un autre Dresseur ? Même shiny, il porterait son ID, pas celui du joueur.
 * @param {string} gameId
 * @param {string} mode
 * @param {string} key
 * @returns {boolean}
 */
export const isOthersGift = (gameId, mode, key) => mode === 'gift' && !!OTHERS_GIFTS[gameId]?.includes(key);

/**
 * Lignes jamais shiny, alors que l'espèce se trouve autrement dans le jeu : jeu → mode de rencontre → clés
 * (« * » : toutes celles de ce mode).
 * @type {Record<string, Record<string, string[] | '*'>>}
 */
const NEVER_SHINY = {
  hgss: { gift: ['21', '213'] },
  bw: { gift: ['570'], static: ['571'] },
  b2w2: { gift: ['133', '570', '585'] },
  xy: { static: ['143'], gift: ['448'] },
  oras: { gift: ['25'] },
  sm: { static: ['746'] },
  usum: {
    static: ['92', '97', '101', '127', '425', '592', '760', '769'],
    gift: ['20-alola', '105-alola', '735', '738', '743', '752', '754', '758', '777', '778', '784']
  },
  letsgo: { gift: ['25', '133'] },
  swsh: { gift: '*', 'gift-egg': '*', static: ['79-galar'] }
};

/**
 * Cette rencontre est-elle à ne jamais chasser : toujours non shiny, à un autre Dresseur, ou hors d'atteinte (`oldGift`) ?
 * @param {string} gameId
 * @param {string} mode
 * @param {string} key
 * @returns {boolean}
 */
export const neverShiny = (gameId, mode, key) => {
  const keys = NEVER_SHINY[gameId]?.[mode];
  return keys === '*' || !!keys?.includes(key) || isOthersGift(gameId, mode, key) || !!oldGift(gameId, mode, key);
};

/**
 * Shiny assuré : un seul exemplaire par partie, toujours chromatique et à ton ID.
 * @typedef {object} GuaranteedShiny
 * @property {string} key
 * @property {string} game
 * @property {number} [version] Rang de la version (absent : toutes).
 * @property {string} place
 * @property {string} how Comment l'obtenir.
 */

/** @type {GuaranteedShiny[]} */
export const GUARANTEED = [
  { key: '130', game: 'gsc', place: 'Lac Colère', how: 'Le Léviator rouge du Lac Colère (histoire). Le vaincre ne suffit pas : capture-le.' },
  { key: '130', game: 'hgss', place: 'Lac Colère', how: 'Le Léviator rouge du Lac Colère (histoire). Le vaincre ne suffit pas : capture-le.' },
  { key: '147', game: 'b2w2', version: 1, place: 'Amaillide', how: 'Offert par Guajava chez Goyah, à Amaillide, après l\'avoir battu dans la Forêt Blanche.' },
  { key: '443', game: 'b2w2', version: 0, place: 'Amaillide', how: 'Offert par Guajava chez Goyah, à Amaillide, après l\'avoir battu dans la Ville Noire.' },
  { key: '612', game: 'b2w2', place: 'Réserve Naturelle', how: 'Vois tous les Pokémon du Pokédex d\'Unys (sauf Victini, Keldeo, Meloetta et Genesect) : Keteleeria te donne le Permis de la Réserve Naturelle, où l\'avion de Parsemille t\'emmène.' },
  { key: '77', game: 'pla', place: 'Val Ferrache', how: 'Mission secondaire 19 « Un étrange Ponyta » (Yota), après le premier Pokémon noble.' },
  { key: '179', game: 'za', place: 'Zone sauvage nº 1', how: 'Mission secondaire nº 17 « Un Wattouat chromatique... ? » (Molly), après la mission principale 8.' },
  { key: '446', game: 'sv', place: 'Septemplion', how: 'Le Masque Turquoise : termine toutes les vagues de la Chasse aux Monstres en difficile, puis reparle à l\'accueil.' }
];
/**
 * Cette rencontre fixe (ou ce cadeau) est-elle le shiny assuré ? Rien à chasser : il est toujours chromatique.
 * @param {string} gameId
 * @param {string} mode
 * @param {string} key
 * @param {string} place
 * @returns {boolean}
 */
export const alwaysShiny = (gameId, mode, key, place) => (mode === 'static' || mode === 'gift')
  && GUARANTEED.some(g => g.key === key && g.game === gameId && g.place === place);

/**
 * Pokémon ordinaires des Ultra-Brèches d'Ultra-Soleil / Ultra-Lune, par couleur de brèche : l'un des cinq, au hasard.
 * (Les légendaires et Ultra-Chimères s'y chassent en Soft Reset.)
 * @type {Record<string, string[]>}
 */
export const WORMHOLES = {
  rouge: ['277', '334', '469', '561', '581'],
  jaune: ['219', '308', '450', '460', '558'],
  verte: ['274', '326', '452', '531', '695'],
  bleue: ['195', '271', '419', '618', '689']
};
/** Couleur de la brèche qui mène à ce Pokémon (undefined : aucune). @param {string} key @returns {string | undefined} */
export const wormholeColor = key => Object.keys(WORMHOLES).find(color => WORMHOLES[color].includes(key));

/**
 * L'Œuf Bizarre de la Pension dans Cristal : l'espèce et le chromatisme sont tirés ensemble. Taux (1/x) par bébé.
 * @type {Record<string, number>}
 */
export const ODD_EGG = { 172: 100, 173: 100 / 3, 174: 100 / 3, 236: 100, 238: 50, 239: 50, 240: 50 };

const MYSTIC = { item: 'le Ticketmystik', note: 'Le Ticketmystik est donné après le Panthéon sur Switch. Sur GBA, seulement si tu l\'as reçu à l\'époque.' };
const EON = { item: 'le Passe Éon', note: 'Il faut le Passe Éon (distribué en 2014-2015, puis par StreetPass).' };
/**
 * Rencontres fixes qui demandent un objet à part : jeu → clé. `lost` : il ne s'obtient plus. La fiche garde la rencontre pour qui
 * l'a déjà, mais l'app ne la suggère pas (Ce soir, tirage, exemplaires à remplacer).
 * @type {Record<string, Record<string, { item: string, note: string, lost?: boolean }>>}
 */
export const KEY_ITEMS = {
  gsc: { 251: { item: 'la GS Ball', note: 'La GS Ball est donnée après la Ligue dans la version 3DS. Sur cartouche, elle n\'a été distribuée qu\'au Japon.' } },
  frlg: {
    249: MYSTIC, 250: MYSTIC,
    386: { item: 'le Ticketaurora', note: 'Le Ticketaurora est donné après le Panthéon sur Switch. Sur GBA, seulement si tu l\'as reçu à l\'époque.' }
  },
  bw: { 555: { item: 'un Bonbon Rage', note: 'Donne un Bonbon Rage à l\'un des Darumacho immobiles pour l\'affronter.' } },
  oras: { 380: EON, 381: EON },
  bdsp: {
    491: { item: 'la Carte Membre', note: 'Seulement si tu as déjà la Carte Membre, distribuée en avril 2022.', lost: true },
    492: { item: 'la Lettre Chen', note: 'Seulement si tu as déjà la Lettre Chen, distribuée en février et mars 2022.', lost: true },
    493: { item: 'la Flûte Azur', note: 'La Flûte Azur demande une sauvegarde de Légendes Arceus avec l\'histoire terminée.' }
  }
};
/** Cette rencontre demande-t-elle un objet qui ne s'obtient plus ? @param {string} gameId @param {string} key @returns {boolean} */
export const needsLostItem = (gameId, key) => !!KEY_ITEMS[gameId]?.[key]?.lost;
