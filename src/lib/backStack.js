// Bouton « retour » d'Android (ou geste d'iOS) : une étape d'historique par panneau ouvert, pour que « retour »
// ferme celui du dessus au lieu de quitter l'app.

/**
 * Tient l'historique du navigateur au niveau des panneaux ouverts. Les changements d'un même instant (un panneau en
 * remplace un autre, trois se ferment à la fois) sont regroupés : il n'en reste jamais d'étape sans effet.
 * @param {{ history: Pick<History, 'state' | 'pushState' | 'go'>, onPop: (listener: () => void) => void }} env
 * @returns {(close: () => void) => () => void} Déclare un panneau ouvert ; renvoie la fonction à appeler à sa fermeture.
 */
export function createBackStack({ history, onPop }) {
  /** @type {Array<() => void>} Fermetures des panneaux ouverts, du plus ancien au plus récent. */
  const open = [];
  // Étapes de l'app présentes dans l'historique (l'état de chaque étape porte son rang, retrouvé après un rechargement).
  let steps = history.state?.step || 0;
  let moving = false;
  let planned = false;

  const sync = () => {
    planned = false;
    if (moving) return; // repris quand le navigateur aura fini de reculer
    if (steps > open.length) {
      moving = true;
      history.go(open.length - steps);
    }
    while (steps < open.length) history.pushState({ step: ++steps }, '');
  };
  const plan = () => {
    if (planned) return;
    planned = true;
    queueMicrotask(sync);
  };

  onPop(() => {
    steps = history.state?.step || 0;
    // Retour demandé par l'utilisateur : ferme ce qui est au-dessus. Un panneau qui refuse retrouve son étape.
    if (!moving) for (const close of open.slice(steps).reverse()) close();
    moving = false;
    plan();
  });
  if (steps) plan();

  return close => {
    open.push(close);
    plan();
    return () => {
      open.splice(open.indexOf(close), 1);
      plan();
    };
  };
}
