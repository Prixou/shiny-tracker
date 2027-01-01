// Réglages de l'assistant IA. Stockés à part (clé « shp:ai ») : jamais inclus dans les
// sauvegardes, les QR codes ni la synchronisation cloud, pour que la clé API reste sur l'appareil.
const KEY = 'shp:ai';

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    badge: 'Gratuit',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Commence par «\u00a0AIza\u00a0» ou «\u00a0AQ.\u00a0»',
    // Modèle choisi par défaut si la liste des modèles n'a pas pu être lue.
    defaultModel: 'gemini-flash-lite-latest',
    defaultName: 'Gemini Flash-Lite',
    note: 'Clé gratuite créée sur Google AI Studio avec ton compte Google, sans carte bancaire. Quota limité par jour (environ 500 requêtes en Flash-Lite, une vingtaine en Flash). Sur l\'offre gratuite, Google peut utiliser tes questions pour améliorer ses produits, et la recherche web n\'est pas disponible.'
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    badge: 'Payant',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'Commence par «\u00a0sk-ant-\u00a0»',
    defaultModel: 'claude-opus-5-5',
    note: 'Clé API créée sur la console Anthropic, avec des crédits prépayés (séparés de l\'abonnement Claude). Tes questions ne servent pas à entraîner les modèles.'
  }
};

/** Prix d'une recherche web, en dollars. */
export const WEB_SEARCH_PRICE = 0.01;

/**
 * Tarif d'un modèle, en dollars par million de jetons ; `long` : tarif des requêtes de plus de `above` jetons envoyés.
 * @typedef {{ input: number, cacheWrite: number, cacheRead: number, output: number }} Rates
 * @typedef {Rates & { long?: Rates & { above: number } }} Price
 */

/**
 * Modèles connus de l'app : proposés tant que la liste n'a pas été lue avec la clé (`listModels`), et seuls à
 * afficher un coût. Tarifs : platform.claude.com/docs/en/about-claude/pricing.
 * @type {Array<{ id: string, name: string, line: string, price: Price }>}
 */
export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', line: 'opus', price: { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 } },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', line: 'sonnet', price: { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 } },
  {
    id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', line: 'haiku',
    price: { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5, long: { above: 100_000, input: 0.5, cacheWrite: 0.625, cacheRead: 0.05, output: 2.5 } }
  }
];

const DEFAULTS = { provider: 'gemini', keys: {}, models: {}, webSearch: true };

export function loadAiConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    return { ...DEFAULTS, ...(raw || {}), keys: { ...(raw?.keys || {}) }, models: { ...(raw?.models || {}) } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveAiConfig(cfg) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    // Stockage indisponible (navigation privée) : la configuration reste en mémoire.
  }
}

/**
 * Clé collée, sans les espaces ni les caractères invisibles souvent copiés avec elle. `odd` : un caractère qu'une clé ne
 * contient jamais (« … », apostrophe courbe) ; elle ne pourrait même pas être envoyée.
 * @param {string} text
 * @returns {{ key: string, odd?: string }}
 */
export function readApiKey(text) {
  const key = text.replace(/[\s\p{Cc}\p{Cf}]/gu, '');
  return { key, odd: key.match(/[^!-~]/u)?.[0] };
}

export const activeModel = cfg => cfg.models[cfg.provider] || PROVIDERS[cfg.provider].defaultModel;

// Familles de modèles Claude, dans l'ordre d'affichage.
const LINES = { opus: 'Pour les questions difficiles', sonnet: 'Équilibré', haiku: 'Le plus économique' };
const lineRank = line => { const i = Object.keys(LINES).indexOf(line); return i < 0 ? Infinity : i; };
const dollars = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });

/**
 * Modèles Claude proposés dans les réglages : le plus récent de chaque famille, parmi ceux que l'API donne
 * (`cfg.claudeModels`, du plus récent au plus ancien) ou que l'app connaît. Le modèle choisi y reste toujours, même
 * remplacé par un plus récent.
 * @param {{ models: Record<string, string>, claudeModels?: Array<{ id: string, name: string, line: string }> }} cfg
 * @returns {Array<{ id: string, name: string, desc: string }>}
 */
export function claudeChoices(cfg) {
  const list = cfg.claudeModels?.length ? cfg.claudeModels : CLAUDE_MODELS;
  const newest = list.filter((m, i) => list.findIndex(o => o.line === m.line) === i);
  const current = cfg.models.claude || PROVIDERS.claude.defaultModel;
  const chosen = [...list, ...CLAUDE_MODELS].find(m => m.id === current) || { id: current, name: current, line: '' };
  return [...new Set([...newest, chosen])].sort((a, b) => lineRank(a.line) - lineRank(b.line)).map(m => {
    const price = CLAUDE_MODELS.find(k => k.id === m.id)?.price;
    const newer = !newest.includes(m) && newest.some(o => o.line === m.line);
    return {
      id: m.id,
      name: m.name,
      desc: [
        LINES[m.line],
        price ? `${dollars(price.input)}\u00a0$ par million de jetons envoyés, ${dollars(price.output)}\u00a0$ reçus` : 'tarif sur la console Anthropic',
        newer && 'un modèle plus récent existe'
      ].filter(Boolean).join(' · ')
    };
  });
}

/**
 * Nom affiché du modèle choisi.
 * @param {any} cfg
 * @returns {string}
 */
export const modelName = cfg => {
  const id = activeModel(cfg);
  const { defaultModel, defaultName } = PROVIDERS.gemini;
  const known = cfg.provider === 'claude' ? claudeChoices(cfg) : [...(cfg.geminiModels || []), { id: defaultModel, name: defaultName }];
  return known.find(m => m.id === id)?.name || id;
};

export const isConfigured = cfg => !!cfg.keys[cfg.provider];
// La recherche web n'est proposée qu'avec Claude (l'offre gratuite de Gemini ne la permet pas avec ses outils).
export const webSearchOn = cfg => cfg.provider === 'claude' && cfg.webSearch !== false;
