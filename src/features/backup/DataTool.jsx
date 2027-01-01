import { useRef, useState } from 'react';
import { CalendarX, ClipboardPaste, QrCode, ScanLine, Smartphone, Trash2, Upload } from 'lucide-react';
import { useHoldReload } from '../../lib/hooks.js';
import { Sheet, useToast } from '../../ui/index.js';
import DateFixSheet from '../journal/DateFixSheet.jsx';
import BackupSection from './BackupSection.jsx';
import CloudSection from './CloudSection.jsx';
import EraseSheet from './EraseSheet.jsx';
import ImportSheet from './ImportSheet.jsx';
import OfflineSection from './OfflineSection.jsx';
import QrScanner from './QrScanner.jsx';
import QrSheet from './QrSheet.jsx';
import RestoreSection from './RestoreSection.jsx';

export default function DataTool() {
  const toast = useToast();
  const [importCode, setImportCode] = useState(null);
  /** Panneau ouvert : 'paste', 'qr', 'scan', 'dates' ou 'erase'. */
  const [panel, setPanel] = useState('');
  const close = () => setPanel('');
  const fileRef = useRef(null);
  const [isPicking, setIsPicking] = useState(false);
  useHoldReload(isPicking); // le choix du fichier se fait hors de l'app

  const onFile = async e => {
    setIsPicking(false);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (text.trim()) setImportCode(text); else toast('Ce fichier est vide', { type: 'error' });
    } catch { toast('Ce fichier ne peut pas être lu', { type: 'error' }); }
  };

  return (
    <div className="space-y-4">
      <CloudSection />
      <BackupSection />

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><Upload className="w-4 h-4" /> Restaurer / importer</h3>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={() => { setIsPicking(true); fileRef.current?.click(); }}><Upload className="w-4 h-4" /> Fichier</button>
          <button className="btn-secondary" onClick={() => setPanel('paste')}><ClipboardPaste className="w-4 h-4" /> Coller</button>
        </div>
        {/* « cancel » en capture : React ne l'écoute que là pour un champ. */}
        <input ref={fileRef} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" aria-label="Fichier de sauvegarde" onChange={onFile} onCancelCapture={() => setIsPicking(false)} />
        <p className="text-xs text-slate-400">Fichier .json ou .txt enregistré par cette app, même par son ancienne version.</p>
      </section>

      <RestoreSection />

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><CalendarX className="w-4 h-4" /> Dates des captures</h3>
        <p className="text-sm text-slate-400">Historique saisi d'un coup&nbsp;? Passe ces shiny en «&nbsp;date inconnue&nbsp;» pour qu'ils ne faussent pas le journal ni les stats.</p>
        <button className="btn-secondary w-full" onClick={() => setPanel('dates')}><CalendarX className="w-4 h-4" /> Corriger les dates</button>
      </section>

      <section className="card p-4 space-y-3">
        <h3 className="label-caps flex items-center gap-2"><Smartphone className="w-4 h-4" /> Transfert PC ⇄ mobile</h3>
        <p className="text-sm text-slate-400">Affiche un QR code sur un appareil, scanne-le avec l'autre&nbsp;: l'app s'ouvre et propose d'importer tes données.</p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={() => setPanel('qr')}><QrCode className="w-4 h-4" /> Afficher</button>
          <button className="btn-secondary" onClick={() => setPanel('scan')}><ScanLine className="w-4 h-4" /> Scanner</button>
        </div>
      </section>

      <OfflineSection />

      <button className="btn-secondary w-full text-rose-300" onClick={() => setPanel('erase')}><Trash2 className="w-4 h-4" /> Effacer mes données</button>

      <QrSheet open={panel === 'qr'} onClose={close} />
      <QrScanner open={panel === 'scan'} onClose={close} onResult={code => { close(); setImportCode(code); }} />
      <PasteSheet open={panel === 'paste'} onClose={close} onPaste={text => { close(); setImportCode(text); }} />
      <DateFixSheet open={panel === 'dates'} onClose={close} />
      <EraseSheet open={panel === 'erase'} onClose={close} />
      <ImportSheet code={importCode} onClose={() => setImportCode(null)} />
    </div>
  );
}

function PasteSheet({ open, onClose, onPaste }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const paste = async () => {
    try { setText(await navigator.clipboard.readText()); } catch { toast('Accès au presse-papiers refusé', { type: 'error' }); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Coller une sauvegarde" icon={<ClipboardPaste className="w-5 h-5" />}
      footer={<button className="btn-primary w-full" disabled={!text.trim()} onClick={() => { onPaste(text); setText(''); }}>Analyser</button>}>
      <div className="space-y-3">
        <textarea className="input py-3 min-h-40 font-mono" value={text} onChange={e => setText(e.target.value)} placeholder="Colle ici la sauvegarde ou le lien d'import…" aria-label="Texte de la sauvegarde" />
        {navigator.clipboard?.readText && <button className="btn-ghost w-full" onClick={paste}><ClipboardPaste className="w-4 h-4" /> Coller depuis le presse-papiers</button>}
      </div>
    </Sheet>
  );
}
