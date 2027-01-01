// Mesures d'ergonomie de l'écran affiché : le panneau du dessus s'il y en a un, sinon toute la page.

const TOP = `(() => { const d = document.querySelectorAll('[role="dialog"]'); return d[d.length - 1] || document.body; })()`;

/** Boutons, liens et champs dont la zone à toucher fait moins de 44 px (une case à cocher compte avec son libellé). */
export const smallTargets = page => page.evaluate(top => {
  const found = [];
  for (const el of eval(top).querySelectorAll('button, a[href], input, select, textarea, [role="switch"], [role="tab"]')) {
    const zone = el.matches('[type="checkbox"], [type="radio"]') ? el.closest('label') || el : el;
    const { width, height } = zone.getBoundingClientRect();
    if (width === 0 || (width >= 43.5 && height >= 43.5)) continue;
    found.push(`${Math.round(width)} × ${Math.round(height)} px : ${(el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 50)}`);
  }
  return found;
}, TOP);

/** Textes dont le contraste avec leur fond est sous 4,5:1 (3:1 pour les grands), transparences et dégradés compris. */
export const paleTexts = page => page.evaluate(top => {
  const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const rgba = color => {
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = color;
    cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  /** `front` posé sur un fond opaque. */
  const over = (front, back) => [0, 1, 2].map(i => front[i] * front[3] + back[i] * (1 - front[3])).concat(1);
  const light = c => {
    const [r, g, b] = c.map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  /** Fonds possibles d'un élément (chaque couleur d'un dégradé). */
  const backgrounds = el => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      const colors = s.webkitBackgroundClip === 'text' ? null : s.backgroundImage.match(/(?:rgba?|oklch|oklab|color|hsla?)\([^()]*\)/g);
      if (colors) layers.push(colors.map(rgba));
      const plain = rgba(s.backgroundColor);
      if (plain[3] > 0) layers.push([plain]);
      if (plain[3] === 1) break;
    }
    return layers.reverse().reduce((backs, layer) => backs.flatMap(b => layer.map(c => over(c, b))), [[2, 6, 23, 1]]);
  };
  const found = new Set();
  const texts = document.createTreeWalker(eval(top), NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode.textContent.trim();
    const el = texts.currentNode.parentElement;
    if (!/[\p{L}\p{N}]/u.test(text) || !el.getClientRects().length || el.closest('option, script, style, :disabled')) continue;
    const s = getComputedStyle(el);
    const color = rgba(s.color);
    for (let e = el; e; e = e.parentElement) color[3] *= Number(getComputedStyle(e).opacity);
    if (color[3] < 0.05) continue; // texte en dégradé, ou pas encore apparu
    const size = parseFloat(s.fontSize);
    const enough = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    const worst = Math.min(...backgrounds(el).map(b => contrast(over(color, b), b)));
    if (worst < enough) found.add(`${worst.toFixed(2)} : ${text.slice(0, 50)}`);
  }
  return [...found];
}, TOP);

/** Icônes écrasées par le texte d'à côté : elles ne sont plus carrées. */
export const squashedIcons = page => page.evaluate(top => [...eval(top).querySelectorAll('svg.lucide')]
  .map(icon => ({ icon, box: icon.getBoundingClientRect() })).filter(({ box }) => box.width < box.height * 0.8)
  .map(({ icon, box }) => `${Math.round(box.width)} × ${Math.round(box.height)} px : ${icon.parentElement.textContent.trim().slice(0, 50)}`), TOP);

/** Nombres cachés, même en partie, par les points de suspension d'un texte trop long (seul le reste du texte peut l'être). */
export const cutNumbers = locator => locator.evaluate(root => {
  const found = [];
  for (const el of root.querySelectorAll('.truncate')) {
    if (el.scrollWidth <= el.clientWidth) continue;
    const edge = el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).fontSize); // place des points de suspension
    const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      for (const { index, 0: digits } of texts.currentNode.data.matchAll(/\d(?:[\d\s]*\d)?/g)) {
        const range = document.createRange();
        range.setStart(texts.currentNode, index);
        range.setEnd(texts.currentNode, index + digits.length);
        if (range.getBoundingClientRect().right > edge) found.push(`${digits} dans « ${el.textContent} »`);
      }
    }
  }
  return found;
});

/** Titres qui sautent un niveau (h1 puis h3) : le lecteur d'écran, qui passe de titre en titre, croit en avoir manqué un. */
export const headingJumps = page => page.evaluate(top => {
  const zone = eval(top);
  const above = zone === document.body ? 0 : 1; // un panneau vient sous le h1 de la page
  return [...zone.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(title => title.getClientRects().length)
    .map(title => ({ level: Number(title.tagName[1]), text: title.textContent }))
    .filter(({ level }, i, all) => level > (all[i - 1]?.level ?? above) + 1).map(({ level, text }) => `h${level} : ${text}`);
}, TOP);

/** Textes dont une partie est cachée, en largeur ou en hauteur. */
export const cutTexts = locator => locator.evaluateAll(els => els
  .filter(el => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight).map(el => el.textContent));

/** Mots coupés en deux, d'une ligne à l'autre, dans ces textes. */
export const brokenWords = locator => locator.evaluateAll(els => els.flatMap(el => {
  const broken = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) for (const { 0: word, index } of texts.currentNode.data.matchAll(/[\p{L}\p{N}]+/gu)) {
    range.setStart(texts.currentNode, index);
    range.setEnd(texts.currentNode, index + word.length);
    const tops = [...range.getClientRects()].map(r => r.top);
    if (Math.max(...tops) - Math.min(...tops) > 4) broken.push(word);
  }
  return broken;
}));

/**
 * Textes écrits l'un sur l'autre (« 1/683 » sur « Métamorph »), d'après la hauteur des lettres, sans l'interligne. Ce qui défile sous une
 * barre collée au bord ne compte pas, ni ce que cache le bord d'une zone.
 */
export const overlappingTexts = locator => locator.evaluate(root => {
  const texts = [];
  const range = document.createRange();
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    const el = node.parentElement;
    if (!/[\p{L}\p{N}]/u.test(node.data) || el.closest('.sr-only, select') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const edges = [];
    let layer = null;
    for (let e = el; e !== root.parentElement; e = e.parentElement) {
      const css = getComputedStyle(e);
      if (css.overflowX !== 'visible' || css.overflowY !== 'visible') edges.push(e.getBoundingClientRect());
      if (!layer && ['sticky', 'fixed'].includes(css.position)) layer = e;
    }
    const half = parseFloat(getComputedStyle(el).fontSize) * 0.34;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      const middle = (r.top + r.bottom) / 2;
      texts.push({
        el, layer, text: node.data.trim().slice(0, 40),
        left: Math.max(r.left, ...edges.map(x => x.left)), right: Math.min(r.right, ...edges.map(x => x.right)),
        top: Math.max(middle - half, ...edges.map(x => x.top)), bottom: Math.min(middle + half, ...edges.map(x => x.bottom))
      });
    }
  }
  const shared = (a, b, from, to) => Math.min(a[to], b[to]) - Math.max(a[from], b[from]);
  return texts.flatMap((a, i) => texts.slice(i + 1)
    .filter(b => a.el !== b.el && a.layer === b.layer && shared(a, b, 'left', 'right') > 3 && shared(a, b, 'top', 'bottom') > 1)
    .map(b => `${a.text} × ${b.text}`));
});
