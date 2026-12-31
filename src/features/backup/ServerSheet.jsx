import { useState } from 'react';
import { Check, CloudOff, Settings2 } from 'lucide-react';
import { useCloud } from '../../state/cloud.jsx';
import { Field, Sheet } from '../../ui/index.js';

/** Projet Supabase de l'utilisateur : adresse et clé publique. */
export default function ServerSheet({ open, onClose }) {
  const cloud = useCloud();
  const [url, setUrl] = useState(cloud.config?.url || '');
  const [key, setKey] = useState(cloud.config?.key || '');
  return (
    <Sheet open={open} onClose={onClose} title="Serveur de synchronisation" icon={<Settings2 className="w-5 h-5" />}
      footer={
        <div className="flex gap-2">
          {cloud.config && <button className="btn-secondary" onClick={() => { cloud.setConfig(null); onClose(); }}><CloudOff className="w-4 h-4" /> Retirer</button>}
          <button className="btn-primary flex-1" disabled={!/^https:\/\/.+/.test(url.trim()) || key.trim().length < 20} onClick={() => { cloud.setConfig({ url: url.trim(), key: key.trim() }); onClose(); }}><Check className="w-4 h-4" /> Enregistrer</button>
        </div>
      }>
      <div className="space-y-4">
        <p className="text-sm text-slate-400">Crée un projet sur supabase.com, exécute le script <code className="text-amber-300">supabase/schema.sql</code> puis colle ici l'URL du projet et sa clé publique («&nbsp;publishable&nbsp;», ou «&nbsp;anon&nbsp;» sur un projet plus ancien). Tu peux aussi les définir au build (variables <code className="break-words">VITE_SUPABASE_URL</code> et <code className="break-words">VITE_SUPABASE_ANON_KEY</code>).</p>
        <Field label="URL du projet"><input className="input" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
        <Field label="Clé publique"><input className="input font-mono" value={key} onChange={e => setKey(e.target.value)} placeholder="sb_publishable_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
      </div>
    </Sheet>
  );
}
