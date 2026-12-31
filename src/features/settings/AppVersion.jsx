/* global __BUILD__ */
import { useSyncExternalStore } from 'react';
import { Check, Download, RefreshCw, WifiOff } from 'lucide-react';
import { appUpdate } from '../../lib/appUpdate.js';
import { formatDate } from '../../lib/format.js';

// Date et commit de construction, fournis par vite.config.js.
const { date, commit } = typeof __BUILD__ === 'undefined' ? {} : __BUILD__;
const VERSION = [`v${__APP_VERSION__}`, date && formatDate(date).replace(/ /g, '\u00a0'), commit].filter(Boolean).join(' · ');

const STEPS = {
  idle: { Icon: RefreshCw, label: 'Rechercher une mise à jour' },
  checking: { Icon: RefreshCw, label: 'Recherche en cours…', spin: true },
  current: { Icon: Check, label: 'À jour' },
  failed: { Icon: WifiOff, label: 'Recherche impossible\u00a0: vérifie ta connexion' },
  ready: { Icon: Download, label: 'Nouvelle version prête\u00a0: recharger' }
};

/** Version installée, et recherche d'une plus récente. */
export default function AppVersion() {
  const status = useSyncExternalStore(appUpdate.subscribe, appUpdate.getStatus);
  const { Icon, label, spin } = STEPS[status] || {};
  const ready = status === 'ready';
  return (
    <>
      <p className="text-sm font-bold text-slate-200">Shiny Hunter Pro <span className="font-mono text-xs text-slate-400">{VERSION}</span></p>
      {label && (
        <button className={`${ready ? 'btn-primary' : 'btn-secondary'} w-full`} onClick={ready ? () => window.location.reload() : appUpdate.check} aria-live="polite">
          <Icon className={`w-4 h-4 ${spin ? 'animate-spin' : ''}`} /> {label}
        </button>
      )}
    </>
  );
}
