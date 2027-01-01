// Bouton « retour » d'Android (ou geste d'iOS) : une étape d'historique par panneau ouvert, pour que « retour »
// ferme celui du dessus au lieu de quitter l'app.

/** Liens vers l'app : import (QR code, message), connexion par e-mail (acceptée ou refusée). */
const LINK = /^#(import|access_token|error|error_code)=/;

/**
 * @typedef {object} BackStack
 * @property {(close: () => void, options?: { page?: boolean }) => () => void} open Déclare un panneau ouvert ; renvoie la
 *   fonction à appeler à sa fermeture. `page` : un onglet, toujours sous les panneaux.
 * @property {() => void} closePanels Ferme tous les panneaux ouverts, du plus récent au plus ancien ; l'onglet reste.
 */

/**
 * Tient l'historique du navigateur au niveau des panneaux ouverts. Les changements d'un même instant (un panneau en
 * remplace un autre, trois se ferment à la fois) sont regroupés : il n'en reste jamais d'étape sans effet.
 * @param {{ history: Pick<History, 'state' | 'length' | 'pushState' | 'replaceState' | 'go'>,
 *   page: Pick<Location, 'hash' | 'pathname' | 'search'>, onPop: (listener: () => void) => void }} env `page` : son adresse.
 * @returns {BackStack}
 */
export function createBackStack({ history, page, onPop }) {
  /** @type {Array<{ close: () => void, page: boolean }>} Ce qui est ouvert, du plus ancien au plus récent. */
  const layers = [];
  // Étapes de l'app présentes dans l'historique (l'état de chaque étape porte son rang, retrouvé après un rechargement).
  let steps = history.state?.step || 0;
  let moving = false;
  let planned = false;

  const sync = () => {
    planned = false;
    if (moving) return; // repris quand le navigateur aura fini de reculer
    if (steps > layers.length) {
      moving = true;
      history.go(layers.length - steps);
    }
    while (steps < layers.length) history.pushState({ step: ++steps }, '');
  };
  const plan = () => {
    if (planned) return;
    planned = true;
    queueMicrotask(sync);
  };

  /** Lien ouvert alors que l'app est déjà là : son étape s'en va, tout reste ouvert. */
  const dropLink = () => {
    if (history.length > 1) {
      moving = true;
      history.go(-1);
      return;
    }
    // App installée : Android peut vider l'historique en ouvrant un lien. Les étapes sont reposées par-dessus.
    history.replaceState(null, '', page.pathname + page.search);
    steps = 0;
    plan();
  };

  onPop(() => {
    if (!history.state && LINK.test(page.hash)) { dropLink(); return; }
    steps = history.state?.step || 0;
    // Retour demandé par l'utilisateur : ferme ce qui est au-dessus. Un panneau qui refuse retrouve son étape.
    if (!moving) for (const layer of layers.slice(steps).reverse()) layer.close();
    moving = false;
    plan();
  });
  if (steps) plan();

  return {
    open(close, { page = false } = {}) {
      const layer = { close, page };
      if (page) layers.unshift(layer); else layers.push(layer);
      plan();
      return () => {
        layers.splice(layers.indexOf(layer), 1);
        plan();
      };
    },
    closePanels() {
      for (const layer of [...layers].reverse()) if (!layer.page) layer.close();
    }
  };
}
