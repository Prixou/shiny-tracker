// Évolutions que le numéro d'espèce ne dit pas : lignées des formes régionales, évolutions propres à une région,
// par échange, ou œufs qui demandent un encens. La pré-évolution des espèces est dans pokedex.json (`f`).

/**
 * Pré-évolution directe (clé) des formes régionales, des espèces issues d'une forme régionale et des formes dont la pré-évolution
 * ne porte pas le même nom (les autres se déduisent : parentKeyOf, pokedex.js).
 * @type {Record<string, string>}
 */
export const FORM_PARENTS = {
  '20-alola': '19-alola', '26-alola': '25', '28-alola': '27-alola', '38-alola': '37-alola', '51-alola': '50-alola',
  '53-alola': '52-alola', '75-alola': '74-alola', '76-alola': '75-alola', '89-alola': '88-alola', '103-alola': '102', '105-alola': '104',
  '78-galar': '77-galar', '80-galar': '79-galar', '199-galar': '79-galar', '110-galar': '109', '122-galar': '439',
  '264-galar': '263-galar', '555-galar': '554-galar',
  862: '264-galar', 863: '52-galar', 864: '222-galar', 865: '83-galar', 866: '122-galar', 867: '562-galar',
  '59-hisui': '58-hisui', '101-hisui': '100-hisui', '157-hisui': '156', '503-hisui': '502', '549-hisui': '548', '571-hisui': '570-hisui',
  '628-hisui': '627', '705-hisui': '704', '706-hisui': '705-hisui', '713-hisui': '712', '724-hisui': '723',
  903: '215-hisui', 904: '211-hisui', 980: '194-paldea',
  'v-lycanroc-dusk': 'v-rockruff-own-tempo', 'v-sinistcha-masterpiece': 'v-poltchageist-artisan'
};

/** Évolutions réservées à une forme de la pré-évolution. @type {Record<string, string>} */
export const EVOLVING_FORM = { 902: 'v-basculin-white-striped' };

const ALOLA = ['sm', 'usum'];
const HISUI = ['pla'];
/**
 * Évolutions possibles seulement dans ces jeux : ailleurs, la pré-évolution donne la forme classique
 * (et dans ces jeux, elle ne donne plus la forme classique), ou l'objet nécessaire n'existe pas.
 * @type {Record<string, string[]>}
 */
export const EVOLVES_ONLY_IN = {
  '26-alola': ALOLA, '103-alola': ALOLA, '105-alola': ALOLA,
  '110-galar': ['swsh'], '122-galar': ['swsh'],
  '157-hisui': HISUI, '503-hisui': HISUI, '549-hisui': HISUI, '628-hisui': HISUI, '705-hisui': HISUI, '713-hisui': HISUI, '724-hisui': HISUI,
  899: HISUI, 900: HISUI, 901: HISUI
};

/** Évolutions impossibles dans un jeu qui connaît pourtant l'espèce : lieu ou système absent (roche mousse, champ magnétique, horloge…). */
export const NO_EVOLUTION = { frlg: [196, 197, 350], hgss: [462, 470, 471, 476] };

// Formes classiques remplacées par l'évolution régionale dans les jeux de sa région : [espèce, jeux]. Pas dans Ultra-Soleil / Ultra-Lune,
// où l'on évolue aussi dans l'Ultra-Dimension : la forme classique y reste possible (IN_GAME).
const REPLACED = Object.entries(EVOLVES_ONLY_IN).filter(([key]) => key.includes('-'))
  .map(([key, games]) => ({ id: Number(key.split('-')[0]), games: games.filter(g => g !== 'usum') }));

/**
 * Peut-on obtenir ce Pokémon par évolution dans ce jeu ? (Il doit aussi y exister : isAvailableIn.)
 * @param {string} key Clé de l'évolution.
 * @param {string} gameId
 * @returns {boolean}
 */
export function evolvesIn(key, gameId) {
  if (NO_EVOLUTION[gameId]?.includes(Number(key))) return false;
  if (EVOLVES_ONLY_IN[key]) return EVOLVES_ONLY_IN[key].includes(gameId);
  return !REPLACED.some(r => r.id === Number(key) && r.games.includes(gameId));
}

const TRADES = new Set(['65', '68', '76', '76-alola', '94', '186', '199', '208', '212', '230', '233', '350', '367', '368', '464', '466', '467', '474',
  '477', '526', '534', '589', '617', '683', '685', '709', '711']);
/**
 * Jeux où l'échange n'est pas nécessaire : Légendes Arceus (Fil de Liaison, pour tous ; Légendes Z-A ne l'a pas), et pour Milobellus
 * ceux où l'on monte sa Beauté. D'après les tables d'évolution de PKHeX.
 */
const NO_TRADE_NEEDED = new Set(['pla']);
const BEAUTY_GAMES = new Set(['rse', 'dpp', 'hgss', 'oras', 'bdsp']);
/**
 * Cette évolution demande-t-elle un échange dans ce jeu ?
 * @param {string} key
 * @param {string} gameId
 * @returns {boolean}
 */
export const evolvesByTrade = (key, gameId) => TRADES.has(key) && !NO_TRADE_NEEDED.has(gameId) && !(key === '350' && BEAUTY_GAMES.has(gameId));

const CLOAK = { share: 2, gender: 'f', note: 'Seule une femelle évolue ainsi (1 sur 2). Cheniti prend la cape du lieu de son dernier combat, et Cheniselle la garde.' };
/**
 * Évolutions qui demandent un genre (`gender`), une nature, un moment de la journée ou un tirage fixé dès la rencontre : un individu
 * sur `share` convient. Une forme absente d'ici suit la règle de son espèce.
 * @type {Record<string, { share: number, note: string, gender?: string }>}
 */
const SOME_ONLY = {
  'v-wormadam-sandy': CLOAK, 'v-wormadam-trash': CLOAK,
  'v-dudunsparce-three-segment': { share: 100, note: 'Un Insolourdo sur 100 seulement devient une Forme Triple : c\'est fixé d\'avance.' },
  'v-maushold-family-of-three': { share: 100, note: 'Un Compagnol sur 100 seulement devient une Famille de Trois : c\'est fixé d\'avance.' },
  'v-toxtricity-low-key': { share: 1, note: 'La nature de Toxizap décide : 12 natures sur 25 donnent la Forme Grave.' },
  745: { share: 1, note: 'Rocabot ne devient Diurne que le jour : la nuit, il prend la Forme Nocturne.' },
  'v-lycanroc-midnight': { share: 1, note: 'Rocabot ne devient Nocturne que la nuit : le jour, il prend la Forme Diurne.' },
  'v-lycanroc-dusk': { share: 1, note: 'Rocabot Tempo Perso n\'évolue qu\'au crépuscule.' },
  266: { share: 2, note: 'Un Chenipotte sur 2 devient Armulys : c\'est fixé d\'avance.' },
  268: { share: 2, note: 'Un Chenipotte sur 2 devient Blindalys : c\'est fixé d\'avance.' },
  413: { share: 2, gender: 'f', note: 'Seule une femelle évolue ainsi (1 sur 2).' },
  414: { share: 2, gender: 'm', note: 'Seul un mâle évolue ainsi (1 sur 2).' },
  416: { share: 8, gender: 'f', note: 'Seule une femelle évolue (1 sur 8).' },
  475: { share: 2, gender: 'm', note: 'Seul un mâle évolue ainsi (1 sur 2).' },
  478: { share: 2, gender: 'f', note: 'Seule une femelle évolue ainsi (1 sur 2).' },
  758: { share: 8, gender: 'f', note: 'Seule une femelle évolue (1 sur 8).' }
};
const SUN = 'Rocabot ne devient Diurne que le jour, dans Soleil ou Ultra-Soleil.';
const MOON = 'Rocabot ne devient Nocturne que la nuit, dans Lune ou Ultra-Lune.';
/** @param {string} from @param {string} species */
const ultraSpace = (from, species) => ({ usum: `Fais évoluer ${from} dans l'Ultra-Dimension : ailleurs dans ce jeu, il devient ${species} d'Alola.` });
/**
 * Condition propre à un jeu, à la place de la précédente. Écarlate / Violet : les Bargantua de Paldea (Motif Rouge ou Bleu)
 * n'évoluent pas en Paragruel.
 * @type {Record<string, Record<string, string>>}
 */
const IN_GAME = {
  26: ultraSpace('Pikachu', 'Raichu'), 103: ultraSpace('Noeunoeuf', 'Noadkoko'), 105: ultraSpace('Osselait', 'Ossatueur'),
  902: { sv: 'Seul un Bargantua à Motif Blanc évolue : dans ce jeu, il vient de Septentria.' },
  745: { sm: SUN, usum: SUN }, 'v-lycanroc-midnight': { sm: MOON, usum: MOON }
};

/**
 * Le Pokémon ordinaire de ce jeu peut-il évoluer ainsi ? (Non : il faut une autre de ses formes, EVOLVING_FORM.)
 * @param {string} key Clé de l'évolution.
 * @param {string} gameId
 * @returns {boolean}
 */
export const wildEvolvesIn = (key, gameId) => key !== '902' || gameId === 'pla';

/**
 * Condition à connaître avant de chasser une pré-évolution (null : aucune).
 * @param {string} key Clé de l'évolution.
 * @param {string} gameId
 * @param {string} [form] La forme cherchée, si elle a sa propre règle.
 * @returns {string | null}
 */
export const evolutionNote = (key, gameId, form = key) => {
  const own = SOME_ONLY[form] || IN_GAME[form] ? form : key;
  return IN_GAME[own]?.[gameId] || SOME_ONLY[own]?.note || null;
};

/** Un individu sur combien peut évoluer ainsi ? @param {string} key @param {string} [form] La forme cherchée. */
export const evolutionShare = (key, form = key) => (SOME_ONLY[form] || SOME_ONLY[key])?.share || 1;

/** Un individu de ce genre peut-il évoluer ainsi ? ('' : genre inconnu.) @param {string} key @param {string} gender */
export const evolvesAs = (key, gender) => !gender || !SOME_ONLY[key]?.gender || SOME_ONLY[key].gender === gender;

/** Bébés dont l'œuf demande un encens jusqu'à la Gen 8 (sans lui, c'est l'évolution qui éclot). */
export const INCENSE_BABIES = new Set(['298', '360', '406', '433', '438', '439', '440', '446', '458']);
