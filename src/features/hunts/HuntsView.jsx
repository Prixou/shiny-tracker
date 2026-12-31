import { useEffect, useMemo, useState } from 'react';
import { Timer, Plus, History, ChevronRight, Moon } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { useNow, useRecentActivity, useWakeLock } from '../../lib/hooks.js';
import { EmptyState } from '../../ui/index.js';
import Celebration from './Celebration.jsx';
import ActiveHunt from './ActiveHunt.jsx';
import HistorySheet from './HistorySheet.jsx';
import HuntChips from './HuntChips.jsx';

/** Sans aucun appui pendant ce temps : écran laissé libre de s'éteindre, et chronos arrêtés s'ils tournaient. */
const IDLE_RUNNING = 60 * 60000;
const IDLE_PAUSED = 10 * 60000;

export default function HuntsView() {
  const { hunts, activeHuntId, keepAwake } = useAppState(s => ({ hunts: s.hunts, activeHuntId: s.ui.activeHuntId, keepAwake: s.settings.keepAwake }));
  const { setUiValue, stopIdleTimers } = useActions();
  const { openNewHunt, openTonight } = useNav();
  const [showHistory, setShowHistory] = useState(false);
  const [celebrate, setCelebrate] = useState(null);

  // Ordre fixe, de la plus récente à la plus ancienne : une chasse ne change pas de place quand on y compte.
  const active = useMemo(() => hunts.filter(h => h.status === 'active').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)), [hunts]);
  const done = useMemo(() => hunts.filter(h => h.status === 'done').sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0)), [hunts]);
  // À défaut de chasse choisie, celle qui a servi en dernier.
  const current = active.find(h => h.id === activeHuntId) || active.reduce((last, h) => (last?.updatedAt >= h.updatedAt ? last : h), null);
  const anyRunning = hunts.some(h => h.startedAt);
  const now = useNow(anyRunning);
  const idleLimit = anyRunning ? IDLE_RUNNING : IDLE_PAUSED;
  const recent = useRecentActivity(idleLimit, current?.updatedAt);
  const wakeLocked = useWakeLock(keepAwake && !!current && recent);
  useEffect(() => { if (!recent && anyRunning) stopIdleTimers(); }, [recent, anyRunning, stopIdleTimers]);

  return (
    <div className="space-y-4">
      <HuntChips hunts={active} selectedId={current?.id} onSelect={id => setUiValue('activeHuntId', id)} onNew={() => openNewHunt()} />

      {current ? (
        <ActiveHunt key={current.id} hunt={current} now={now} wakeLocked={wakeLocked} onFound={setCelebrate} />
      ) : (
        <EmptyState icon={<Timer className="w-7 h-7" />} title="Aucune chasse en cours"
          action={(
            <div className="flex flex-col gap-2 w-full max-w-xs">
              <button className="btn-primary" onClick={() => openNewHunt()}><Plus className="w-4 h-4" /> Lancer une chasse</button>
              <button className="btn-secondary" onClick={openTonight}><Moon className="w-4 h-4" /> Que chasser ce soir&nbsp;?</button>
            </div>
          )}>
          Choisis un Pokémon, un jeu et une méthode&nbsp;: le taux est calculé automatiquement, même quand il évolue avec ta chaîne.
        </EmptyState>
      )}

      {current && (
        <button onClick={openTonight} className="w-full flex items-center justify-between p-4 rounded-2xl bg-slate-900/70 border border-slate-800 text-sm font-bold text-slate-300">
          <span className="flex items-center gap-2"><Moon className="w-4 h-4 text-amber-400" /> Que chasser ce soir&nbsp;?</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      )}

      {done.length > 0 && (
        <button onClick={() => setShowHistory(true)} className="w-full flex items-center justify-between p-4 rounded-2xl bg-slate-900/70 border border-slate-800 text-sm font-bold text-slate-300">
          <span className="flex items-center gap-2"><History className="w-4 h-4 text-slate-400" /> Chasses terminées</span>
          <span className="flex items-center gap-1 text-slate-400">{done.length}<ChevronRight className="w-4 h-4" /></span>
        </button>
      )}

      <HistorySheet open={showHistory} onClose={() => setShowHistory(false)} hunts={done} />
      <Celebration data={celebrate} onClose={() => setCelebrate(null)} />
    </div>
  );
}
