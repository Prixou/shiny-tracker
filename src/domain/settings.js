// Réglages de l'utilisateur, dont « Mes jeux » : jeux possédés et Charme Chroma jeu par jeu.
import { GAME_BY_ID } from '../data/games.js';

/**
 * Réglages de l'utilisateur (propres à l'appareil, non synchronisés).
 * @typedef {object} Settings
 * @property {boolean} haptics Vibrations.
 * @property {boolean} keepAwake Écran allumé pendant une chasse.
 * @property {boolean} autoPause Chronos en pause quand l'app passe en arrière-plan.
 * @property {boolean} charm Charme Chroma par défaut (jeux non précisés dans « Mes jeux »).
 * @property {string} defaultGame
 * @property {3 | 4 | 5} density Taille de la grille du Pokédex.
 * @property {boolean} colorUncaught
 * @property {boolean} hideLocked
 * @property {boolean} showVariants
 * @property {boolean} animatedSprites
 * @property {boolean} confirmUncatch
 * @property {boolean} sound
 * @property {string[]} myGames Jeux possédés (vide : non renseigné, tous les jeux comptent).
 * @property {Record<string, boolean>} charmGames Charme Chroma jeu par jeu.
 * @property {'today' | 'unknown'} quickAddDate Date des shiny cochés d'un geste (✓ du Pokédex, bouton de la fiche).
 * @property {number} boxFirst Numéro de la première boîte HOME du living dex.
 * @property {'after' | 'end'} boxForms Formes régionales rangées juste après l'espèce, ou à la fin.
 * @property {string[]} hiddenMethods Méthodes de chasse à ne jamais proposer (meilleures options, « Ce soir », Banque…).
 */

/** @type {Settings} */
export const DEFAULT_SETTINGS = {
  haptics: true,
  keepAwake: true,
  autoPause: true,
  charm: false,
  defaultGame: 'sv',
  density: 4,
  colorUncaught: false,
  hideLocked: false,
  showVariants: false,
  animatedSprites: false,
  confirmUncatch: true,
  sound: false,
  // Jeux possédés (vide = non renseigné) et Charme Chroma jeu par jeu.
  myGames: [],
  charmGames: {},
  // « unknown » pour saisir son historique sans fausser les dates.
  quickAddDate: 'today',
  // Boîtes HOME du living dex.
  boxFirst: 1,
  boxForms: 'after',
  // Méthodes qu'on ne veut pas se voir proposer (ex. : Poké Radar).
  hiddenMethods: []
};

/**
 * Préférences des meilleures options : jeux possédés et Charme Chroma compté.
 * @typedef {object} BestOptionsPrefs
 * @property {(gameId: string) => boolean} [owns]
 * @property {(gameId: string) => boolean} [charmFor]
 * @property {Set<string>} [hidden] Méthodes à ne pas proposer : la meilleure option passe à la suivante.
 */

/**
 * Vrai si l'utilisateur a indiqué au moins un jeu possédé.
 * @param {Partial<Settings> | null | undefined} settings
 * @returns {Set<string> | null}
 */
export const myGamesSet = settings => (settings?.myGames?.length ? new Set(settings.myGames) : null);

/**
 * L'utilisateur possède-t-il ce jeu ? Sans réglage, tous les jeux comptent.
 * @param {Partial<Settings> | null | undefined} settings
 * @param {string} gameId
 * @returns {boolean}
 */
export const ownsGame = (settings, gameId) => {
  const set = myGamesSet(settings);
  return !set || set.has(gameId);
};

/**
 * A-t-il le Charme Chroma dans ce jeu ? Réglage du jeu, sinon réglage général.
 * @param {Partial<Settings> | null | undefined} settings
 * @param {string} gameId
 * @returns {boolean}
 */
export const hasCharm = (settings, gameId) => {
  if (!(GAME_BY_ID[gameId]?.charm > 0)) return false;
  const own = settings?.charmGames?.[gameId];
  return own ?? !!settings?.charm;
};

/** @type {WeakMap<Partial<Settings>, BestOptionsPrefs>} */
const prefsOf = new WeakMap();
/**
 * Préférences passées au calcul des meilleures options. Mêmes réglages : même objet, pour que les écrans partagent
 * les options déjà calculées (bestOptions.js).
 * @param {Partial<Settings> | null | undefined} settings
 * @returns {BestOptionsPrefs}
 */
export function bestOptionsPrefs(settings) {
  const known = settings && prefsOf.get(settings);
  if (known) return known;
  const mine = myGamesSet(settings);
  const prefs = {
    owns: gameId => !mine || mine.has(gameId),
    // « Mes jeux » rempli : le Charme que tu as vraiment, comme pour une nouvelle chasse. Sinon : le meilleur taux atteignable.
    charmFor: gameId => (mine ? hasCharm(settings, gameId) : settings?.charmGames?.[gameId] ?? true),
    hidden: new Set(settings?.hiddenMethods || [])
  };
  if (settings) prefsOf.set(settings, prefs);
  return prefs;
}

/** @type {WeakMap<Partial<Settings>, BestOptionsPrefs>} */
const huntPrefsOf = new WeakMap();
/**
 * Les mêmes, pour préparer une chasse : le Charme n'est compté que dans les jeux où l'utilisateur l'a.
 * @param {Partial<Settings> | null | undefined} settings
 * @returns {BestOptionsPrefs}
 */
export function huntPrefs(settings) {
  const shown = bestOptionsPrefs(settings);
  if (myGamesSet(settings)) return shown;
  const known = settings && huntPrefsOf.get(settings);
  if (known) return known;
  const prefs = { ...shown, charmFor: gameId => hasCharm(settings, gameId) };
  if (settings) huntPrefsOf.set(settings, prefs);
  return prefs;
}
