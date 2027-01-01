import { lazy, Suspense, useMemo, useState } from 'react';
import { Sparkles, MessageCircle } from 'lucide-react';
import { NavContext } from '../state/nav.jsx';
import { useHeightVar, useLink } from '../lib/hooks.js';
import { useTabs } from './useTabs.js';
import { useUndo } from './useUndo.js';
import { useUpdateToast } from './useUpdateToast.js';
import ErrorBoundary from './ErrorBoundary.jsx';
import Header from './Header.jsx';
import DamageAlert from './DamageAlert.jsx';
import SaveAlert from './SaveAlert.jsx';
import BottomNav from './BottomNav.jsx';
import Tabs from './Tabs.jsx';
import HeadsetRemote from '../features/hunts/HeadsetRemote.jsx';
import CloudAlert from '../features/backup/CloudAlert.jsx';

// Chargés à la demande (fichiers déjà en cache grâce au service worker) : démarrage plus léger.
const PokemonSheet = lazy(() => import('../features/pokemon/PokemonSheet.jsx'));
const NewHuntSheet = lazy(() => import('../features/hunts/NewHuntSheet.jsx'));
const TonightSheet = lazy(() => import('../features/hunts/TonightSheet.jsx'));
const ImportSheet = lazy(() => import('../features/backup/ImportSheet.jsx'));
const AssistantSheet = lazy(() => import('../features/assistant/AssistantSheet.jsx'));
const BankPlanSheet = lazy(() => import('../features/bank/BankPlanSheet.jsx'));

// Lien d'import ouvert depuis un QR code ou un message : #import=…
const importIn = url => url.match(/#import=(.+)$/)?.[1] || null;

/** `start` : onglet et panneau demandés par l'adresse d'ouverture (raccourcis de l'icône). */
export default function App({ start }) {
  const { undo, redo } = useUndo();
  useUpdateToast();
  const { tab, opened, showTab, goTo } = useTabs(start.tab);
  const [pokemonKey, setPokemonKey] = useState(null);
  const [newHunt, setNewHunt] = useState(start.panel === 'nouvelle-chasse' ? {} : null);
  // Panneaux chargés à la demande ; la Banque et l'assistant restent montés ensuite (conversation, onglet…).
  const [open, setOpen] = useState({ assistant: false, bank: false, tonight: start.panel === 'ce-soir' });
  const [mounted, setMounted] = useState({ assistant: false, bank: false });
  const [importCode, setImportCode] = useLink(importIn);
  const alerts = useHeightVar('--alerts');

  const nav = useMemo(() => {
    const show = id => { setMounted(m => ({ ...m, [id]: true })); setOpen(o => ({ ...o, [id]: true })); };
    return {
      goTo,
      openPokemon: key => setPokemonKey(String(key)),
      openNewHunt: (targetKey = null, preset = null, wantedKey = null) => setNewHunt({ targetKey, preset, wantedKey }),
      openAssistant: () => show('assistant'),
      openBankPlan: () => show('bank'),
      openTonight: () => show('tonight')
    };
  }, [goTo]);
  const hide = id => setOpen(o => ({ ...o, [id]: false }));

  return (
    <NavContext.Provider value={nav}>
      <div className="min-h-dvh bg-slate-950 text-slate-100 font-sans selection:bg-amber-500 selection:text-slate-900">
        <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="absolute -top-40 -left-40 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
          <div className="absolute top-1/2 -right-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
        </div>

        <Header tab={tab} showTab={showTab} onUndo={undo} onRedo={redo} />

        {/* Marge basse : la fin de page se dégage du bouton flottant de l'assistant (absent des chasses). */}
        <main className={`relative max-w-6xl mx-auto px-4 pt-4 md:pb-24 ${tab === 'hunts' ? 'pb-[calc(var(--nav-h)+var(--safe-bottom)+24px)]' : 'pb-[calc(var(--nav-h)+var(--safe-bottom)+88px)]'}`}>
          {/* Hauteur mesurée, marges comprises (`flow-root`) : l'écran de chasse lui fait de la place. */}
          <div ref={alerts} className="flow-root">
            <CloudAlert />
            <DamageAlert />
            <SaveAlert />
          </div>
          <Tabs tab={tab} opened={opened} />
        </main>

        <BottomNav tab={tab} showTab={showTab} />
        <HeadsetRemote />

        {tab !== 'hunts' && (
          <button onClick={nav.openAssistant} aria-label="Assistant de chasse"
            className="fixed z-30 right-4 bottom-[calc(var(--nav-h)+var(--safe-bottom)+16px)] md:bottom-6 w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 shadow-xl shadow-amber-500/30 flex items-center justify-center active:scale-95 transition">
            <MessageCircle className="w-6 h-6" />
            <Sparkles className="w-3.5 h-3.5 absolute top-2.5 right-2.5" />
          </button>
        )}
        {/* Une attente par panneau. Dans une attente commune, le premier chargement de l'un masque un instant ceux qui sont déjà
            ouverts, et React les relance dans le désordre : panneau du dessus figé, Retour qui en ferme deux. */}
        <ErrorBoundary onClose={() => { setOpen({ assistant: false, bank: false, tonight: false }); setMounted({ assistant: false, bank: false }); }}>
          <Suspense fallback={null}>{open.tonight && <TonightSheet onClose={() => hide('tonight')} />}</Suspense>
          <Suspense fallback={null}>{mounted.bank && <BankPlanSheet open={open.bank} onClose={() => hide('bank')} />}</Suspense>
          <Suspense fallback={null}>{mounted.assistant && <AssistantSheet open={open.assistant} onClose={() => hide('assistant')} />}</Suspense>
        </ErrorBoundary>

        <ErrorBoundary onClose={() => { setPokemonKey(null); setNewHunt(null); setImportCode(null); }}>
          <Suspense fallback={null}>{pokemonKey && <PokemonSheet pokemonKey={pokemonKey} onClose={() => setPokemonKey(null)} />}</Suspense>
          <Suspense fallback={null}>
            {newHunt && <NewHuntSheet initialTarget={newHunt.targetKey} preset={newHunt.preset} wantedKey={newHunt.wantedKey} onClose={() => setNewHunt(null)} />}
          </Suspense>
          <Suspense fallback={null}>{importCode && <ImportSheet code={importCode} onClose={() => setImportCode(null)} />}</Suspense>
        </ErrorBoundary>
      </div>
    </NavContext.Provider>
  );
}
