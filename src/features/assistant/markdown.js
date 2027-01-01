// Texte d'une réponse → blocs à afficher (voir RichText.jsx). Seule une petite partie de Markdown est reconnue ; le
// HTML reste du texte, et seules les adresses https:// deviennent des liens.
import { frSpaces } from '../../lib/format.js';

/**
 * @typedef {{ type: 'text' | 'code', text: string } | { type: 'bold' | 'italic', parts: Part[] } | { type: 'link', url: string, parts: Part[] }} Part
 * @typedef {{ value: number | null, blocks: Block[] }} Item `value` : numéro à afficher.
 * @typedef {{ type: 'text' | 'title', parts: Part[] }
 *   | { type: 'list', ordered: boolean, items: Item[] }
 *   | { type: 'table', head: Part[][], rows: Part[][][] }
 *   | { type: 'quote', blocks: Block[] }
 *   | { type: 'code', text: string }
 *   | { type: 'rule' }} Block
 */

/**
 * Adresse https:// valide, ou null.
 * @param {string} address
 * @returns {URL | null}
 */
export function safeUrl(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/* ---------- Dans une ligne : gras, italique, code, liens ---------- */

const INLINE = new RegExp([
  /\\([\\`*_[\]()#>|~+.!-])/, // 1 : caractère échappé
  /`([^`]+)`/, // 2 : code
  /\*\*(\S(?:.*?\S)??)\*\*(?!\*)/, // 3 : gras
  /!?\[([^\]]+)\]\(([^\s()]+(?:\([^\s()]*\)[^\s()]*)*)(?:\s+"[^"]*")?\)/, // 4, 5 : lien
  /(^|[^\w*])\*(?![\s*])([^*]*[^\s*])\*(?![\w*])/, // 6, 7 : italique
  /(^|\W)_(?![\s_])([^_]*[^\s_])_(?!\w)/, // 8, 9 : italique
  /https:\/\/[^\s<>]+/ // adresse seule
].map(r => r.source).join('|'), 'g');

/** Adresse sans la ponctuation de la phrase : « (voir https://a.fr/b). » → « https://a.fr/b ». */
function trimAddress(address) {
  let end = address.length;
  for (; end > 0; end--) {
    const text = address.slice(0, end);
    const last = text.at(-1);
    if (last === ')' ? text.split(')').length <= text.split('(').length : !/[.,;:!?*_'"»\]]/.test(last)) break;
  }
  return address.slice(0, end);
}

/** Adresse telle qu'on la lit : « www.pokepedia.fr/Évoli », pas « …/%C3%89voli ». @param {URL} url */
function readable(url) {
  let text = url.href;
  try {
    const decoded = decodeURI(text);
    // Un caractère invisible ou qui inverse le sens de lecture reste encodé : l'adresse affichée ne doit pas tromper.
    if (!/[\p{C}\u2028\u2029]/u.test(decoded)) text = decoded;
  } catch { /* « %E9 » et autres codes invalides : tels quels */ }
  return text.replace(/^https:\/\/([^/@]*@)?/, '').replace(/\/$/, '');
}

/**
 * @param {string} text
 * @param {boolean} [inLink] Texte d'un lien : une adresse n'y devient pas un second lien.
 * @returns {Part[]}
 */
function parseInline(text, inLink = false) {
  /** @type {Part[]} */
  const parts = [];
  const plain = t => {
    if (!t) return;
    const last = parts.at(-1);
    if (last?.type === 'text') last.text += frSpaces(t); else parts.push({ type: 'text', text: frSpaces(t) });
  };
  const re = new RegExp(INLINE);
  let from = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    plain(text.slice(from, m.index));
    const [all, escaped, code, bold, label, address, before1, italic1, before2, italic2] = m;
    if (escaped) plain(escaped);
    else if (code) parts.push({ type: 'code', text: code });
    else if (bold) parts.push({ type: 'bold', parts: parseInline(bold, inLink) });
    else if (label) {
      const url = safeUrl(address);
      if (url) parts.push({ type: 'link', url: url.href, parts: parseInline(label, true) });
      else plain(`${label} (${address})`);
    } else if (italic1 || italic2) {
      plain(before1 || before2);
      parts.push({ type: 'italic', parts: parseInline(italic1 || italic2, inLink) });
    } else {
      const kept = trimAddress(all);
      const url = inLink ? null : safeUrl(kept);
      if (url) parts.push({ type: 'link', url: url.href, parts: [{ type: 'text', text: readable(url) }] });
      else plain(kept);
      re.lastIndex = m.index + kept.length;
    }
    from = re.lastIndex;
  }
  plain(text.slice(from));
  return parts;
}

/* ---------- Lignes : paragraphes, listes, tableaux… ---------- */

const RULE = /^([-*_])(?:\s*\1){2,}$/;
const LIST_ITEM = /^(?:[-*•+]|(\d{1,3})[.)])(?:\s+(.*))?$/;
const TITLE = /^#{1,6}\s+(.*?)\s*#*$/;
const QUOTE = /^(?:>\s?)+(.*)$/;
const FENCE = /^(```+|~~~+)/;
const TABLE_RULE = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;

const indentOf = line => line.match(/^\s*/)[0].replace(/\t/g, '    ').length;
const cells = line => line.trim().replace(/\\\|/g, '\0').replace(/^\||\|$/g, '').split('|').map(c => parseInline(c.replace(/\0/g, '|').trim()));

/**
 * @param {string} text
 * @returns {Block[]}
 */
export function parseMarkdown(text) {
  /** @type {Block[]} */
  const root = [];
  // Éléments de liste ouverts, du plus haut au plus profond. Une ligne appartient au dernier dont elle dépasse le
  // retrait d'au moins deux espaces ; une ligne vide n'en ferme aucun.
  /** @type {Array<{ indent: number, blocks: Block[] }>} */
  let open = [];
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const indent = indentOf(lines[i]);
    open = open.filter(item => indent >= item.indent + 2);
    const blocks = open.at(-1)?.blocks || root;

    const fence = line.match(FENCE)?.[1];
    if (fence) {
      const code = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence)) code.push(lines[i].slice(Math.min(indent, indentOf(lines[i]))));
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }
    if (RULE.test(line)) { blocks.push({ type: 'rule' }); continue; }

    const item = line.match(LIST_ITEM);
    if (item) {
      const written = item[1] ? Number(item[1]) : null;
      let list = blocks.at(-1);
      if (list?.type !== 'list' || list.ordered !== (written !== null)) {
        list = { type: 'list', ordered: written !== null, items: [] };
        blocks.push(list);
      }
      // « 1. » répété à chaque ligne se compte (1, 2, 3) ; sinon, le numéro du modèle est gardé.
      const last = /** @type {any} */ (list.items.at(-1));
      const content = item[2] ? [{ type: /** @type {const} */ ('text'), parts: parseInline(item[2]) }] : [];
      const added = { value: written !== null && last?.written === written ? last.value + 1 : written, written, blocks: content };
      list.items.push(added);
      open.push({ indent, blocks: added.blocks });
      continue;
    }

    if (line.includes('|') && lines[i + 1]?.includes('|') && TABLE_RULE.test(lines[i + 1].trim())) {
      const rows = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
      i--;
      blocks.push({ type: 'table', head: cells(line), rows });
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted = [];
      for (; i < lines.length && QUOTE.test(lines[i].trim()); i++) quoted.push(lines[i].trim().match(QUOTE)[1]);
      i--;
      blocks.push({ type: 'quote', blocks: parseMarkdown(quoted.join('\n')) });
      continue;
    }

    const title = line.match(TITLE);
    blocks.push(title ? { type: 'title', parts: parseInline(title[1]) } : { type: 'text', parts: parseInline(line) });
  }
  return root;
}
