// Texte lisible sur un fond de couleur (types, régions).

/** Luminance relative (WCAG) d'une couleur « #RRGGBB ». */
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Rapport de contraste entre deux couleurs : de 1 (identiques) à 21 (noir et blanc). Un petit texte demande au moins 4,5. */
export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Sur ce fond, un texte foncé (slate-950) se lit-il mieux qu'un texte blanc ? */
export const prefersDarkText = hex => contrast(hex, '#020617') > contrast(hex, '#ffffff');
