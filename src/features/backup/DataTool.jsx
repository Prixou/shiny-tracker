import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Share2, Copy, QrCode, ScanLine, ClipboardPaste, Smartphone, Link2, CalendarX, Trash2 } from 'lucide-react';
import { useAppState, useStoreApi } from '../../state/StoreProvider.jsx';
import { buildExport, backupFilename, importLink } from '../../domain/backup.js';
import { downloadFile, shareFile, copyText } from '../../lib/share.js';
import ImportSheet from './ImportSheet.jsx';
import QrScanner from './QrScanner.jsx';
import CloudSection from './CloudSection.jsx';
import EraseSheet from './EraseSheet.jsx';
import OfflineSection from './OfflineSection.jsx';
import RestoreSection from './RestoreSection.jsx';
import DateFixSheet from '../journal/DateFixSheet.jsx';
import { Sheet, useToast } from '../../ui/index.js';

export default function DataTool() {
  const store = useStoreApi();
  const { catchCount, huntCount } = useAppState(s => ({ catchCount: s.catches.length, huntCount: s.hunts.length }));
  const toast = useToast();
  const [importCode, setImportCode] = useState(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasted, setPasted] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [showScan, setShowScan] = useState(false);
  const [showDateFix, setShowDateFix] = useState(false);
  const [showErase, setShowErase] = useState(false);
  const fileRef = useRef(null);
  const json = () => JSON.stringify(buildExport(store.getState()), null, 1);
  const canShareFiles = typeof navigator.canShare === 'function';

  const onFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportCode(await file.text());
  };

  const onShare = async () => {
    try {
      if (!(await shareFile(backupFilename(), json()))) {
        downloadFile(backupFilename(), json());
      }
    } catch (e) {
      if (e?.name !== 'AbortError') toast('Partage impossible', { type: 'error' });
    }
  };

  return (
    <div className="space-y-4">
      <CloudSection />

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><Download className="w-4 h-4" /> Sauvegarder</h3>
        <p className="text-sm text-slate-400">{catchCount} shiny et {huntCount} chasses stockés sur cet appareil. Pense à faire une sauvegarde de temps en temps.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-primary" onClick={() => { downloadFile(backupFilename(), json()); toast('Fichier de sauvegarde téléchargé'); }}>
            <Download className="w-4 h-4" /> Fichier
          </button>
          {canShareFiles ? (
            <button className="btn-secondary" onClick={onShare}><Share2 className="w-4 h-4" /> Partager</button>
          ) : (
            <button className="btn-secondary" onClick={async () => toast((await copyText(json())) ? 'JSON copié' : 'Copie impossible', { type: 'info' })}><Copy className="w-4 h-4" /> Copier</button>
          )}
        </div>
      </section>

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><Upload className="w-4 h-4" /> Restaurer / importer</h3>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={() => fileRef.current?.click()}><Upload className="w-4 h-4" /> Fichier</button>
          <button className="btn-secondary" onClick={() => setShowPaste(true)}><ClipboardPaste className="w-4 h-4" /> Coller</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json,text/plain" className="hidden" onChange={onFile} />
        <p className="text-xs text-slate-500">Compatible avec les sauvegardes de l'ancienne version (JSON « shinyState »).</p>
      </section>

      <RestoreSection />

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><CalendarX className="w-4 h-4" /> Dates des captures</h3>
        <p className="text-sm text-slate-400">Historique saisi d'un coup ? Passe ces shiny en « date inconnue » pour qu'ils ne faussent pas le journal ni les stats.</p>
        <button className="btn-secondary w-full" onClick={() => setShowDateFix(true)}><CalendarX className="w-4 h-4" /> Corriger les dates</button>
      </section>

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><Smartphone className="w-4 h-4" /> Transfert PC ⇄ mobile</h3>
        <p className="text-sm text-slate-400">Affiche un QR code sur un appareil, scanne-le avec l'autre : l'app s'ouvre et propose d'importer tes données.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={() => setShowQr(true)}><QrCode className="w-4 h-4" /> Afficher</button>
          <button className="btn-secondary" onClick={() => setShowScan(true)}><ScanLine className="w-4 h-4" /> Scanner</button>
        </div>
      </section>

      <OfflineSection />

      <button className="btn-secondary w-full text-rose-300" onClick={() => setShowErase(true)}><Trash2 className="w-4 h-4" /> Effacer mes données</button>

      <QrSheet open={showQr} onClose={() => setShowQr(false)} />
      <QrScanner open={showScan} onClose={() => setShowScan(false)} onResult={code => { setShowScan(false); setImportCode(code); }} />

      <Sheet open={showPaste} onClose={() => setShowPaste(false)} title="Coller une sauvegarde" icon={<ClipboardPaste className="w-5 h-5" />}
        footer={<button className="btn-primary w-full" disabled={!pasted.trim()} onClick={() => { setShowPaste(false); setImportCode(pasted); setPasted(''); }}>Analyser</button>}>
        <div className="space-y-3">
          <textarea className="input py-3 min-h-40 font-mono text-xs" value={pasted} onChange={e => setPasted(e.target.value)} placeholder="Colle ici le JSON ou le lien d'import…" />
          {navigator.clipboard?.readText && (
            <button className="btn-ghost w-full" onClick={async () => { try { setPasted(await navigator.clipboard.readText()); } catch { toast('Accès au presse-papiers refusé', { type: 'error' }); } }}>
              <ClipboardPaste className="w-4 h-4" /> Coller depuis le presse-papiers
            </button>
          )}
        </div>
      </Sheet>

      <ImportSheet code={importCode} onClose={() => setImportCode(null)} />
      <DateFixSheet open={showDateFix} onClose={() => setShowDateFix(false)} />
      <EraseSheet open={showErase} onClose={() => setShowErase(false)} />
    </div>
  );
}

function QrSheet({ open, onClose }) {
  const { catches, hunts, wishlist, lists } = useAppState(s => ({ catches: s.catches, hunts: s.hunts, wishlist: s.wishlist, lists: s.lists }));
  const toast = useToast();
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!open) return;
    const link = importLink({ catches, hunts, wishlist, lists }, window.location.origin + window.location.pathname);
    // Bibliothèque QR chargée seulement à l'ouverture du panneau.
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(link, { errorCorrectionLevel: 'L', margin: 2, width: 720, color: { dark: '#020617', light: '#ffffff' } }))
      .then(url => setState({ url, link }))
      .catch(() => setState({ error: true, link }));
  }, [open, catches, hunts, wishlist, lists]);
  return (
    <Sheet open={open} onClose={onClose} title="QR code de transfert" subtitle="Les notes ne sont pas incluses (taille limitée)" icon={<QrCode className="w-5 h-5" />}>
      {!state ? null : state.error ? (
        <div className="space-y-3 text-sm text-slate-300">
          <p className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
            Ta collection est trop grande pour tenir dans un seul QR code. Utilise plutôt le lien ci-dessous (à t'envoyer par message) ou un fichier de sauvegarde.
          </p>
          <button className="btn-secondary w-full" onClick={async () => toast((await copyText(state.link)) ? 'Lien copié' : 'Copie impossible')}><Link2 className="w-4 h-4" /> Copier le lien d'import</button>
        </div>
      ) : (
        <div className="space-y-4 text-center">
          <img src={state.url} alt="QR code de transfert" className="w-full max-w-xs mx-auto rounded-2xl bg-white p-2" />
          <p className="text-xs text-slate-400">Scanne-le avec l'appareil photo de ton téléphone ou avec le bouton « Scanner » de l'app.</p>
          <button className="btn-secondary w-full" onClick={async () => toast((await copyText(state.link)) ? 'Lien copié' : 'Copie impossible')}><Link2 className="w-4 h-4" /> Copier le lien</button>
        </div>
      )}
    </Sheet>
  );
}
