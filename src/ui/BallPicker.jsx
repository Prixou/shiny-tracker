import { POKE_BALLS, BALL_BY_ID } from '../data/constants.js';
import { BallIcon } from './pokemon.jsx';

const HISUI = POKE_BALLS.filter(b => b.hisui);
const COMMON = POKE_BALLS.filter(b => !b.hisui);
/** Balls d'un jeu : celles de Hisui pour Légendes Arceus, les autres ailleurs, toutes sans jeu ; et toujours la Ball déjà choisie. */
const ballsFor = (game, value) => {
  if (!game) return POKE_BALLS;
  const balls = game === 'pla' ? HISUI : COMMON;
  const chosen = BALL_BY_ID[value];
  return !chosen || balls.includes(chosen) ? balls : [...balls, chosen];
};

/**
 * Choix de la Poké Ball, parmi celles du jeu (`game`). `emptyLabel` : on peut retoucher la Ball choisie pour revenir
 * à « aucune » (ex. : « Garder » dans l'édition en lot).
 */
export default function BallPicker({ value, onChange, game = '', emptyLabel = '' }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-400">Poké Ball</span>
        <span className="text-xs font-bold text-amber-300 truncate">{BALL_BY_ID[value]?.name || emptyLabel}</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(--spacing(11),1fr))] gap-1.5">
        {ballsFor(game, value).map(b => (
          <button key={b.id} type="button" onClick={() => onChange(emptyLabel && value === b.id ? '' : b.id)} aria-label={b.name} aria-pressed={value === b.id}
            className={`aspect-square rounded-xl flex items-center justify-center border transition active:scale-90 ${value === b.id ? 'bg-amber-500/20 border-amber-500' : 'bg-slate-950 border-slate-800'}`}>
            <BallIcon id={b.id} className="w-7 h-7" />
          </button>
        ))}
      </div>
    </div>
  );
}
