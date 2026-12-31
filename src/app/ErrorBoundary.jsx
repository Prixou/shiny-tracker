import { Component } from 'react';
import { AlertTriangle, Download, RotateCcw, X } from 'lucide-react';
import { backupFilename } from '../domain/backup.js';
import { storedBackup } from '../state/persistence.js';
import { downloadFile } from '../lib/share.js';
import { reloadApp } from './updates.js';

/**
 * Écran de secours : une erreur d'affichage ne laisse jamais l'app vide, et les données restent récupérables.
 * `resetKey` : l'erreur est oubliée quand cette valeur change (onglet quitté puis rouvert) ; `onClose` : ferme le panneau en erreur.
 */
export default class ErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error: error || new Error('Erreur inconnue') };
  }

  static getDerivedStateFromProps({ resetKey }, state) {
    return resetKey === state.resetKey ? null : { error: null, resetKey };
  }

  componentDidCatch(error, info) {
    console.error('Affichage impossible', error, info?.componentStack);
  }

  close = () => {
    this.props.onClose();
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { onClose } = this.props;
    const card = (
      <div className="card bg-slate-900 p-5 space-y-4 max-w-md mx-auto" role="alert">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-6 h-6 shrink-0 text-amber-400" />
          <div className="flex-1 min-w-0 space-y-1">
            <h2 className="text-base font-black text-white">Cet écran a rencontré un problème</h2>
            <p className="text-sm text-slate-300">Tes shiny et tes chasses sont toujours enregistrés sur ton appareil. Recharger l'app suffit en général.</p>
          </div>
          {onClose && <button className="icon-btn -mt-2 -mr-2" onClick={this.close} aria-label="Fermer"><X className="w-5 h-5" /></button>}
        </div>
        <div className="grid grid-cols-1 gap-2">
          <button className="btn-primary" onClick={reloadApp}><RotateCcw className="w-4 h-4" /> Recharger l'app</button>
          <button className="btn-secondary" onClick={() => downloadFile(backupFilename(), storedBackup())}><Download className="w-4 h-4" /> Enregistrer une sauvegarde</button>
        </div>
        <p className="text-xs text-slate-400 break-words">Détail&nbsp;: {String(error.message || error)}</p>
      </div>
    );
    return onClose ? <div className="fixed inset-0 z-50 flex items-center p-4 bg-slate-950/80">{card}</div> : <div className="px-4 py-10">{card}</div>;
  }
}
