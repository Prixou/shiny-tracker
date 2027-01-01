// Actions du store sur les chasses : créer, compter, chronos, phases, fin et reprise.
/** @import { Catch, Hunt } from '../domain/types.js' */
/** @import { AppState, Commit } from './store.js' */
import { getPokemon } from '../data/pokedex.js';
import { createCatch } from '../domain/catch.js';
import { changeOrigin } from '../domain/catchOrigin.js';
import { dropCatches, reachedGoal } from '../domain/goals.js';
import { IDLE_MS, createHunt, huntLuck, huntOdds, huntSegments, huntTotal, lastActivity, pauseForgotten, pauseHunt, withoutIdle, withoutZeros } from '../domain/hunt.js';
import { setKeys, withoutKey } from '../domain/lists.js';

/**
 * @param {() => AppState} get
 * @param {Commit} commit
 * @param {() => number} now
 */
export function createHuntActions(get, commit, now) {
  /** Ce que la chasse dit d'un shiny : d'où il vient, son taux et sa chance. */
  const origin = h => ({
    method: h.method, opts: h.opts, game: h.game, count: huntTotal(h), odds: Math.round(huntOdds(h)), luck: huntLuck(h),
    ...(h.customOdds ? { customOdds: h.customOdds } : {})
  });
  const mapHunt = (id, fn) => s => ({ hunts: s.hunts.map(h => (h.id === id ? withoutZeros({ ...h, ...fn(h), updatedAt: now() }) : h)) });
  const actions = {
    /**
     * @param {Partial<Hunt> & { targetId: string | number }} fields
     * @returns {string}
     */
    createHunt(fields) {
      const hunt = createHunt(fields, { defaultGame: get().settings.defaultGame, now: now() });
      commit('Chasse créée', s => ({ hunts: [hunt, ...s.hunts], ui: { ...s.ui, activeHuntId: hunt.id } }));
      return hunt.id;
    },
    /**
     * @param {string} id
     * @param {Partial<Hunt> | ((h: Hunt) => Partial<Hunt>)} patch
     * @param {string | null} [undoLabel] Libellé d'annulation (null : non annulable).
     */
    updateHunt(id, patch, undoLabel = null) {
      commit(undoLabel, mapHunt(id, h => (typeof patch === 'function' ? patch(h) : patch)));
    },
    /**
     * Compte des rencontres ; le premier ajout démarre le chrono et arrête celui d'une chasse délaissée.
     * @param {string} id
     * @param {number} delta
     * @param {string | null} [label] Libellé d'annulation (ajout de plusieurs d'un coup).
     */
    increment(id, delta, label = null) {
      const t = now();
      commit(label, s => ({
        hunts: s.hunts.map(h => {
          if (h.id !== id) return delta > 0 ? pauseForgotten(h, t) : h;
          return { ...h, count: Math.max(0, h.count + delta), startedAt: delta > 0 && !h.startedAt ? t : h.startedAt, updatedAt: t };
        })
      }));
    },
    /**
     * @param {string} id
     */
    toggleTimer(id) {
      commit(null, s => ({ hunts: s.hunts.map(h => (h.id === id ? { ...withoutIdle(h.startedAt ? pauseHunt(h, now()) : { ...h, startedAt: now() }), updatedAt: now() } : h)) }));
    },
    /**
     * Arrête les chronos oubliés, et eux seuls. Le temps passé sans rien compter n'est pas retiré d'office (on peut
     * chasser sans compter) : la chasse le propose, avec celui d'un arrêt resté sans réponse.
     */
    stopIdleTimers() {
      const t = now();
      const isIdle = h => h.startedAt && t - lastActivity(h) >= IDLE_MS;
      if (!get().hunts.some(isIdle)) return;
      commit(null, s => ({ hunts: s.hunts.map(h => (isIdle(h) ? { ...pauseHunt(h, t), idleMs: (h.idleMs || 0) + t - lastActivity(h), updatedAt: t } : h)) }));
    },
    /**
     * Réponse à la proposition : retire du chrono le temps passé sans rien compter, ou le garde.
     * @param {string} id
     * @param {boolean} remove
     */
    settleIdleTime(id, remove) {
      commit(remove ? 'Temps sans appui retiré' : null, s => ({
        hunts: s.hunts.map(h => (h.id === id ? { ...withoutIdle(h), elapsedMs: remove ? Math.max(0, h.elapsedMs - (h.idleMs || 0)) : h.elapsedMs, updatedAt: now() } : h))
      }));
    },
    /**
     * Ajoute d'un coup des rencontres faites sans compter (estimées d'après le temps), et ce temps au chrono.
     * @param {string} id
     * @param {{ count: number, ms?: number }} added
     * @param {string} label Libellé d'annulation.
     */
    addHuntTime(id, { count, ms = 0 }, label) {
      actions.updateHunt(id, h => ({ count: h.count + Math.max(0, Math.round(count) || 0), elapsedMs: h.elapsedMs + Math.max(0, ms) }), label);
    },
    /**
     * Phase terminée : le compteur repart à 0. `keep` : le shiny apparu (`key`) rejoint aussi la collection, dans la
     * même entrée d'annulation.
     * @param {string} id
     * @param {{ key?: string, note?: string, keep?: boolean }} [phase]
     * @param {string} [label]
     */
    addPhase(id, { key = '', note = '', keep = false } = {}, label = 'Phase ajoutée') {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return;
      const t = now();
      const caught = key && keep ? createCatch(key, {
        ...origin({ ...h, phases: [] }), ...reachedGoal(get().wishlist, key), phaseOf: id,
        notes: [`Phase de la chasse ${getPokemon(h.targetId)?.name || ''}`.trim(), note].filter(Boolean).join(' · ')
      }, get().settings, t) : null;
      commit(label, s => ({
        ...mapHunt(id, x => ({ phases: [...x.phases, { count: x.count, at: t, key, note }], count: 0 }))(s),
        ...(caught ? { catches: [caught, ...s.catches], wishlist: withoutKey(s.wishlist, caught.key) } : {})
      }));
    },
    /**
     * @param {string} id
     * @param {number} index
     * @param {string} [label]
     */
    removePhase(id, index, label = 'Phase supprimée') {
      // Comme un compteur corrigé : les rencontres retirées sont d'abord celles faites sans chrono, le rythme ne change pas.
      actions.updateHunt(id, h => ({
        phases: h.phases.filter((_, i) => i !== index), offTimer: Math.max(0, (h.offTimer || 0) - (h.phases[index]?.count || 0))
      }), label);
    },
    /**
     * Termine la chasse et enregistre la capture ; renvoie la capture.
     * @param {string} id
     * @param {Partial<Catch>} [details] Ball, date, surnom…
     * @returns {Catch | null}
     */
    finishHunt(id, details = {}) {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return null;
      const t = now();
      const { settings } = get();
      const caught = { ...origin(h), ...reachedGoal(get().wishlist, h.targetId) };
      // Jeu ou méthode corrigés au moment d'enregistrer : le taux et la chance suivent, comme dans la fiche.
      const c = createCatch(h.targetId, {
        ...caught, elapsedMs: pauseHunt(h, t).elapsedMs, phases: h.phases.length, huntId: h.id, timestamp: t,
        ...details, ...changeOrigin(caught, details, settings, huntSegments(h))
      }, settings, t);
      commit('Capture enregistrée', s => ({
        catches: [c, ...s.catches],
        hunts: s.hunts.map(x => (x.id === id
          ? { ...pauseHunt(x, t), status: 'done', finishedAt: t, updatedAt: t, ...reachedGoal(s.wishlist, h.targetId) } : x)),
        wishlist: withoutKey(s.wishlist, h.targetId)
      }));
      return c;
    },
    /**
     * Rouvre une chasse terminée ; son Pokémon redevient un objectif s'il l'était. `dropCatch` : ce n'était pas le bon
     * shiny, sa capture quitte la collection.
     * @param {string} id
     * @param {{ dropCatch?: boolean }} [options]
     */
    resumeHunt(id, { dropCatch = false } = {}) {
      const found = get().hunts.find(h => h.id === id);
      if (!found) return;
      const { wished, ...hunt } = found;
      commit('Chasse reprise', s => {
        const { catches, wishlist } = dropCatch ? dropCatches(s, c => c.huntId === id, now()) : s;
        return {
          catches,
          hunts: s.hunts.map(h => (h.id === id ? { ...hunt, status: 'active', finishedAt: null, updatedAt: now() } : h)),
          wishlist: wished ? setKeys(wishlist, [hunt.targetId], true) : wishlist,
          ui: { ...s.ui, activeHuntId: id }
        };
      });
    },
    /**
     * Nouvelle chasse identique (même Pokémon, jeu, méthode et options), compteur à 0.
     * @param {string} id
     * @returns {string | null}
     */
    repeatHunt(id) {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return null;
      const { targetId, game, method, opts, charm, customOdds, step } = h;
      return actions.createHunt({ targetId, game, method, opts, charm, customOdds, step });
    },
    /**
     * @param {string} id
     */
    deleteHunt(id) {
      commit('Chasse supprimée', s => ({ hunts: s.hunts.filter(h => h.id !== id) }));
    },
    /** Met en pause tous les chronos (application en arrière-plan). */
    pauseAll() {
      if (!get().hunts.some(h => h.startedAt)) return;
      const t = now();
      commit(null, s => ({ hunts: s.hunts.map(h => (h.startedAt ? { ...pauseHunt(h, t), updatedAt: t } : h)) }));
    }
  };
  return actions;
}
