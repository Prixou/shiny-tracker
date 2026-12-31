// Évolutions que le numéro d'espèce ne dit pas : lignées des formes régionales, évolutions propres à une région,
// par échange, ou œufs qui demandent un encens. La pré-évolution des espèces est dans pokedex.json (`f`).

/**
 * Pré-évolution directe (clé) des formes régionales, des espèces issues d'une forme régionale et des formes qui n'ont pas les
 * mêmes lieux que l'espèce (variantPlaces.js).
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
  903: '215-hisui', 904: '211-hisui', 980: '194-paldea', 'v-gastrodon-east': 'v-shellos-east'
};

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

// Formes classiques remplacées par l'évolution régionale dans les jeux de sa région : [espèce, jeux].
const REPLACED = Object.entries(EVOLVES_ONLY_IN).filter(([key]) => key.includes('-')).map(([key, games]) => ({ id: Number(key.split('-')[0]), games }));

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

const TRADES = new Set(['65', '68', '76', '76-alola', '94', '186', '199', '208', '212', '230', '233', '367', '368', '464', '466', '467', '474', '477',
  '526', '534', '589', '617', '683', '685', '709', '711']);
// Un objet y remplace l'échange (Fil de Liaison).
const NO_TRADE_NEEDED = new Set(['pla', 'za']);
/**
 * Cette évolution demande-t-elle un échange dans ce jeu ?
 * @param {string} key
 * @param {string} gameId
 * @returns {boolean}
 */
export const evolvesByTrade = (key, gameId) => TRADES.has(key) && !NO_TRADE_NEEDED.has(gameId);

/**
 * Évolutions réservées à un genre : un individu sur `share` convient.
 * @type {Record<string, { share: number, note: string }>}
 */
const ONE_GENDER = {
  413: { share: 2, note: 'Seule une femelle évolue ainsi (1 sur 2).' }, 414: { share: 2, note: 'Seul un mâle évolue ainsi (1 sur 2).' },
  416: { share: 8, note: 'Seule une femelle évolue (1 sur 8).' }, 475: { share: 2, note: 'Seul un mâle évolue ainsi (1 sur 2).' },
  478: { share: 2, note: 'Seule une femelle évolue ainsi (1 sur 2).' }, 758: { share: 8, note: 'Seule une femelle évolue (1 sur 8).' }
};
// Écarlate / Violet : les Bargantua sauvages (Motif Rouge ou Bleu) n'évoluent pas en Paragruel.
const WHITE_BASCULIN = 'Seul un Bargantua à Motif Blanc évolue : dans ce jeu, il ne vient que des raids de Septentria.';

/**
 * Le Pokémon sauvage de ce jeu peut-il évoluer ainsi ? (Non : il faut une forme qu'on n'y croise pas dans la nature.)
 * @param {string} key Clé de l'évolution.
 * @param {string} gameId
 * @returns {boolean}
 */
export const wildEvolvesIn = (key, gameId) => key !== '902' || gameId === 'pla';

/**
 * Condition à connaître avant de chasser une pré-évolution (null : aucune).
 * @param {string} key Clé de l'évolution.
 * @param {string} gameId
 * @returns {string | null}
 */
export const evolutionNote = (key, gameId) => (key === '902' && gameId === 'sv' ? WHITE_BASCULIN : ONE_GENDER[key]?.note || null);

/** Un individu sur combien peut évoluer ainsi (genre) ? */
export const evolutionShare = key => ONE_GENDER[key]?.share || 1;

/** Bébés dont l'œuf demande un encens jusqu'à la Gen 8 (sans lui, c'est l'évolution qui éclot). */
export const INCENSE_BABIES = new Set(['298', '360', '406', '433', '438', '439', '440', '446', '458']);
