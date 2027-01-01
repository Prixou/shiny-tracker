/** Cartes par bloc : un multiple de 3, 4 et 5 colonnes, pour que chaque bloc finisse sur une rangée pleine au téléphone. */
export const BLOCK = 60;

/** Colonnes et hauteur attendue d'un bloc au téléphone, puis colonnes de la grille sur un écran plus large. */
export const DENSITY_CLASSES = {
  3: ['grid-cols-3 [contain-intrinsic-height:auto_2700px]', 'sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7'],
  4: ['grid-cols-4 [contain-intrinsic-height:auto_2000px]', 'sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8'],
  5: ['grid-cols-5 [contain-intrinsic-height:auto_1200px]', 'sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10']
};

/**
 * Grille du Pokédex. Au téléphone, le navigateur ne calcule pas les blocs hors de l'écran : ouvrir une fiche reste rapide
 * une fois tout défilé. Par bloc et non par carte : surveiller 1 000 cartes doublait le travail du défilement.
 */
export default function DexGrid({ items, density, children }) {
  const [block, wide] = DENSITY_CLASSES[density];
  return (
    <div className={`grid grid-cols-1 gap-2 ${wide}`}>
      {Array.from({ length: Math.ceil(items.length / BLOCK) }, (_, i) => (
        <div key={i} className={`grid gap-2 [content-visibility:auto] sm:contents ${block}`}>
          {items.slice(i * BLOCK, (i + 1) * BLOCK).map(children)}
        </div>
      ))}
    </div>
  );
}
