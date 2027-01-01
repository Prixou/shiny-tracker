// Calcul long écrit en étapes (générateur) : fait d'une traite, ou réparti pour ne pas figer l'écran (useSteps.js).

/**
 * Déroule toutes les étapes d'une traite.
 * @template T
 * @param {Generator<unknown, T>} steps
 * @returns {T}
 */
export function runSteps(steps) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return /** @type {T} */ (step.value);
}

/** Durée d'une tranche (ms) : assez courte pour que les animations restent fluides. */
const SLICE = 10;
const pause = () => {
  const scheduler = /** @type {any} */ (globalThis).scheduler;
  return scheduler?.yield ? scheduler.yield() : new Promise(resolve => { setTimeout(resolve); });
};

/**
 * Déroule les étapes par petites tranches, en rendant la main à l'écran entre deux.
 * @template T
 * @param {Generator<unknown, T>} steps
 * @param {() => boolean} [stopped] Abandonne dès qu'elle renvoie vrai (écran fermé).
 * @returns {Promise<T | undefined>} undefined : abandonné.
 */
export async function spreadSteps(steps, stopped = () => false) {
  for (;;) {
    await pause();
    if (stopped()) return undefined;
    const end = performance.now() + SLICE;
    let step;
    do step = steps.next(); while (!step.done && performance.now() < end);
    if (step.done) return /** @type {T} */ (step.value);
  }
}
