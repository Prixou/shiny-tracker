import { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Star, Timer, Info } from 'lucide-react';
import { useActions, useAppState, useShinies } from '../../state/StoreProvider.jsx';
import { useEncounters } from '../../state/encounters.js';
import { useHuntIndex } from '../../state/huntIndex.js';
import { useNav } from '../../state/nav.jsx';
import { artworkUrl } from '../../data/pokedex.js';
import { POKEMON_TYPES } from '../../data/constants.js';
import { GAME_BY_ID, isLockedIn } from '../../data/games.js';
import { METHOD_BY_ID, shortMethodName } from '../../data/methods.js';
import { oddsAt } from '../../data/odds.js';
import { RANDOM_REGIONS, huntableKeys, isRandomGame, randomHunt, randomOptions, randomPool } from '../../domain/randomPick.js';
import { fmtNumber, fmtOdds, padId, plural } from '../../lib/format.js';
import { useHoldReload } from '../../lib/hooks.js';
import { feedback } from '../../lib/feedback.js';
import { Segmented, Sprite, TypeBadge, Toggle, GameOptions } from '../../ui/index.js';

/** Le Pokémon tiré : sa meilleure chasse dans le jeu choisi, sa fiche, et l'ajout aux objectifs. */
function Result({ pokemon: p, game, data }) {
  const { settings, wished } = useAppState(s => ({ settings: s.settings, wished: !!s.wishlist[p.key] }));
  const { toggleWish } = useActions();
  const { openNewHunt, openPokemon } = useNav();
  const hunt = randomHunt(p, game, data, settings);
  return (
    <div className="space-y-2">
      <div className="text-xs font-mono font-black text-amber-400">{padId(p.id)}</div>
      <h2 className="text-2xl font-black text-white">{p.name}</h2>
      <div className="flex justify-center gap-1.5">{p.types.map(t => <TypeBadge key={t} type={t} small />)}</div>
      {isLockedIn(p, game) ? <p className="text-xs text-slate-400">Shiny Lock&nbsp;: il ne se chasse pas{game ? ' dans ce jeu' : ''}.</p> : hunt && (
        <p className="text-xs text-slate-400">
          {GAME_BY_ID[hunt.game].short} · {shortMethodName(hunt.method)} · <span className="font-mono font-bold text-amber-300">{fmtOdds(oddsAt(hunt, METHOD_BY_ID[hunt.method].chain || 0))}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-2 *:flex-1">
        <button className="btn-secondary px-2" onClick={() => openNewHunt(p.key, hunt)}><Timer className="w-4 h-4" /> Chasser</button>
        <button className={`btn-secondary px-2 ${wished ? 'text-amber-300 border-amber-500/50' : ''}`} aria-pressed={wished} onClick={() => { toggleWish(p.key); feedback.tap(); }}>
          <Star className={`w-4 h-4 ${wished ? 'fill-amber-400' : ''}`} /> Objectif
        </button>
        <button className="btn-secondary px-2" onClick={() => openPokemon(p.key)}><Info className="w-4 h-4" /> Fiche</button>
      </div>
    </div>
  );
}

export default function RandomTool() {
  const shinies = useShinies();
  const { wishlist, randomOpts, hiddenMethods } = useAppState(s => ({ wishlist: s.wishlist, randomOpts: s.ui.randomOpts, hiddenMethods: s.settings.hiddenMethods }));
  const { setUiValue } = useActions();
  const data = useEncounters();
  const opts = randomOptions(randomOpts);
  const setOpts = patch => setUiValue('randomOpts', { ...opts, ...patch });
  // Le jeu est gardé avec le Pokémon tiré : changer de filtre ensuite ne change pas sa chasse.
  const [result, setResult] = useState(null);
  const [rolling, setRolling] = useState(null);
  useHoldReload(!!result);
  const timer = useRef(null);
  // Onglet quitté pendant le tirage : il s'arrête là, et se relance au retour.
  useEffect(() => () => { clearInterval(timer.current); setRolling(null); }, []);

  const game = opts.game !== 'all' ? opts.game : null;
  const index = useHuntIndex(data);
  const huntable = useMemo(() => huntableKeys(index, game, hiddenMethods), [index, game, hiddenMethods]);
  // Lieux de capture en cours de lecture : on ne sait pas encore ce qui se chasse.
  const ready = !!index || !!data?.error;
  const pool = ready ? randomPool(opts, { shinies, wishlist, huntable }) : [];

  const roll = () => {
    if (!pool.length || rolling) return;
    clearInterval(timer.current);
    let ticks = 0;
    timer.current = setInterval(() => {
      ticks++;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      setRolling(pick);
      feedback.vibrate(4);
      if (ticks >= 14) {
        clearInterval(timer.current);
        setRolling(null);
        setResult({ pokemon: pick, game });
        feedback.success();
      }
    }, 70);
  };

  const shown = rolling || result?.pokemon;
  const count = pool.length ? `${fmtNumber(pool.length)} Pokémon ${plural(pool.length, 'possible', 'possibles')}` : 'Aucun Pokémon possible\u00a0: change les filtres.';
  return (
    <div className="space-y-4">
      <div className="card p-5 text-center space-y-4">
        <div className="relative h-56 flex items-center justify-center rounded-3xl bg-gradient-to-b from-amber-500/10 to-slate-950 border border-slate-800">
          {shown ? (
            rolling ? <Sprite pokemon={shown} className="w-40 h-40 blur-[1px] opacity-80" />
              : <Sprite key={shown.key} src={artworkUrl(shown)} pixel={false} loading="eager" className="w-48 h-48 animate-pop-in drop-shadow-[0_0_20px_rgba(245,158,11,0.4)]" alt={shown.name} />
          ) : (
            <Dices className="w-16 h-16 text-slate-700" />
          )}
        </div>
        {result && !rolling ? <Result pokemon={result.pokemon} game={result.game} data={data} /> : (
          <p className="text-sm text-slate-400">{rolling ? 'Tirage en cours…' : 'Laisse le hasard choisir ta prochaine cible\u00a0!'}</p>
        )}
        <button onClick={roll} disabled={!pool.length || !!rolling} className="btn-primary w-full min-h-14 text-base">
          <Dices className="w-5 h-5" /> {result ? 'Relancer' : 'Lancer le tirage'}
        </button>
        <p className="text-xs text-slate-400">{ready ? count : 'Lecture des lieux de capture…'}</p>
      </div>

      <div className="card p-4 space-y-4">
        <Segmented size="sm" value={opts.pool} onChange={pool => setOpts({ pool })}
          options={[{ id: 'missing', label: 'Manquants' }, { id: 'wish', label: 'Objectifs' }, { id: 'all', label: 'Tous' }]} />
        <div className="grid grid-cols-1 gap-3">
          <select className="input" value={opts.region} onChange={e => setOpts({ region: e.target.value })} aria-label="Région">
            <option value="all">Toutes les régions</option>
            {RANDOM_REGIONS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select className="input" value={opts.type} onChange={e => setOpts({ type: e.target.value })} aria-label="Type">
            <option value="all">Tous les types</option>
            {POKEMON_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select className="input" value={opts.game} onChange={e => setOpts({ game: e.target.value })} aria-label="Jeu">
            <option value="all">🎮 Tous les jeux</option>
            <GameOptions filter={isRandomGame} />
          </select>
        </div>
        <Toggle checked={opts.noLock} onChange={noLock => setOpts({ noLock })} label="Exclure les Shiny Lock" desc="Seulement des Pokémon que tu peux chasser" />
      </div>
    </div>
  );
}
