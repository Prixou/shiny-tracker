// Mise en forme des nombres, taux, durées et dates (affichage en français).

/** Espace insécable : « 50 % » ou « 4 h » ne se coupent jamais en fin de ligne. */
export const NBSP = '\u00a0';

/**
 * Pose les espaces insécables du français, devant « : ; ! ? % » » et après « « », pour qu'un signe
 * ne passe jamais seul à la ligne. Dans le JSX, écrire directement `&nbsp;`.
 * @param {string} text
 * @returns {string}
 */
export const frSpaces = text => text.replace(/ (?=[:;!?%»])/g, NBSP).replace(/« /g, `«${NBSP}`);
/**
 * Pose ces espaces dans les champs de texte d'une ligne de table : la table s'écrit alors avec des espaces ordinaires.
 * @template {object} T
 * @param {T} row
 * @param {...(keyof T & string)} fields
 * @returns {T}
 */
export function frFields(row, ...fields) {
  const out = { ...row };
  for (const f of fields) {
    const text = out[f];
    if (typeof text === 'string') out[f] = /** @type {any} */ (frSpaces(text));
  }
  return out;
}

/**
 * Mot accordé au nombre, 0 et 1 au singulier : « 1 Pokémon possible », « 12 Pokémon possibles ».
 * @param {number} n
 * @param {string} one
 * @param {string} many
 * @returns {string}
 */
export const plural = (n, one, many) => (n >= 2 ? many : one);

export const fmtNumber = n => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));

/**
 * Énumération : « tes jeux, tes Charmes Chroma et tes méthodes masquées ».
 * @param {string[]} names
 * @returns {string}
 */
export const joinNames = names => [names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(' et ');

/** Unité accordée : « 1 reset », « 96 resets ». */
export const unitFor = (n, unit = 'rencontres') => (n > 1 ? unit : unit.replace(/s$/, ''));
export const countOf = (n, unit = 'rencontres') => `${fmtNumber(n)} ${unitFor(n, unit)}`;
/** Première lettre en majuscule : « œufs » → « Œufs ». */
export const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);
/** « de » devant une unité ou un jeu, élidé s'il le faut : « de resets », « d'œufs », « d'ÉV ». */
export const ofUnit = unit => (/^[aàâæeéèêiîoôœu]/i.test(unit) ? `d'${unit}` : `de ${unit}`);
/** La phrase et son point final, que l'abréviation d'un jeu donne parfois déjà : « dans Champ. ». */
export const withPoint = text => (text.endsWith('.') ? text : `${text}.`);

/** Taux « 1/512 » ; avec une décimale quand il est très élevé (« 1/2,8 »). */
export const fmtOdds = odds => `1/${odds > 1 && odds < 10 ? (Math.round(odds * 10) / 10).toLocaleString('fr-FR') : Math.round(odds || 0)}`;

export const fmtRatio = r => (r > 0 && r < 0.01 ? `<${NBSP}0,01×` : `${r.toFixed(2).replace('.', ',')}×`);

export const fmtPercent = (p, digits = 1) => {
  const v = p * 100;
  if (v > 0 && v < 0.1) return `<${NBSP}0,1${NBSP}%`;
  if (v > 99.9 && v < 100) return `>${NBSP}99,9${NBSP}%`;
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })}${NBSP}%`;
};

/** Niveaux d'une rencontre : « Nv. 5 », « Nv. 2–4 », jamais coupés en fin de ligne (U+2060 colle le tiret à la suite). */
export const fmtLevels = (min, max) => `Nv.${NBSP}${min === max ? min : `${min}–\u2060${max}`}`;

export const padId = id => `#${String(id).padStart(4, '0')}`;

export const formatDuration = (ms, { short = false } = {}) => {
  const total = Math.max(0, Math.floor((ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (short) {
    if (h >= 100) return `${h} h`;
    if (h > 0) return `${h} h ${String(m).padStart(2, '0')}`;
    if (m > 0) return `${m} min`;
    return `${s} s`;
  }
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/**
 * Heure de la journée, à l'heure du téléphone : « 4 h », « 2 h 59 », « 16 h 41 ».
 * @param {number | string | Date} at
 * @returns {string}
 */
export const formatTime = at => {
  const d = new Date(at);
  const minutes = d.getMinutes();
  return `${d.getHours()}${NBSP}h${minutes ? `${NBSP}${String(minutes).padStart(2, '0')}` : ''}`;
};

/** Date locale « AAAA-MM-JJ » d'un horodatage (et non la date UTC de toISOString). */
export const isoFromTimestamp = ts => {
  const d = new Date(ts || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const todayIso = () => isoFromTimestamp(Date.now());

/** Horodatage de midi (heure locale) d'une date « AAAA-MM-JJ ». */
export const timestampFromIso = iso => new Date(`${iso}T12:00:00`).getTime();

/** Jours du calendrier (heure locale) entre `now` et `target` : demain = 1, même à 23 h. */
export const daysUntil = (target, now = Date.now()) => Math.round((timestampFromIso(isoFromTimestamp(target)) - timestampFromIso(isoFromTimestamp(now))) / 86400000);

/**
 * Date écrite en toutes lettres : « 12 mars 2027 », « vendredi 1er janvier » (le navigateur écrit « 1 janvier »).
 * @param {number | string | Date} at
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export const dateText = (at, options) => new Date(at).toLocaleDateString('fr-FR', options)
  .replace(/(^|\s)1(?=\s\p{L})/u, (_, before) => `${before}1er`);

export const formatDate = iso => {
  if (!iso) return 'Date inconnue';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return dateText(d, { day: 'numeric', month: 'short', year: 'numeric' });
};

export const monthLabel = key => {
  const [y, m] = key.split('-').map(Number);
  return capitalize(new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
};
