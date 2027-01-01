import { Activity, lazy, Suspense } from 'react';
import { Sparkles } from 'lucide-react';
import { NAV } from './navigation.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import DexView from '../features/dex/DexView.jsx';

// Chargés à la demande (fichiers déjà en cache grâce au service worker) : démarrage plus léger.
const HuntsView = lazy(() => import('../features/hunts/HuntsView.jsx'));
const JournalView = lazy(() => import('../features/journal/JournalView.jsx'));
const StatsView = lazy(() => import('../features/stats/StatsView.jsx'));
const ToolsView = lazy(() => import('../features/tools/ToolsView.jsx'));

// Éléments constants : changer d'onglet ou ouvrir un panneau ne rend pas à nouveau les écrans.
const SCREENS = { dex: <DexView />, hunts: <HuntsView />, journal: <JournalView />, stats: <StatsView />, tools: <ToolsView /> };

const Loading = () => <div className="py-20 flex justify-center"><Sparkles className="w-8 h-8 text-amber-400 animate-spin" /></div>;

/** Onglets déjà ouverts : celui qui est affiché, et les autres, masqués et en pause (chrono, veille, clavier…). */
export default function Tabs({ tab, opened }) {
  return NAV.filter(({ id }) => opened[id]).map(({ id, label }) => (
    <Activity key={`${id}-${opened[id]}`} mode={id === tab ? 'visible' : 'hidden'}>
      {/* Titre de l'écran pour le lecteur d'écran : à l'image, la barre du bas le dit déjà. */}
      <h1 className="sr-only">{label}</h1>
      <ErrorBoundary resetKey={id === tab}>
        <Suspense fallback={<Loading />}>{SCREENS[id]}</Suspense>
      </ErrorBoundary>
    </Activity>
  ));
}
