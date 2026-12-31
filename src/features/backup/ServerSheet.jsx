import { useState } from 'react';
import { Check, CloudOff, Copy, Settings2 } from 'lucide-react';
import schema from '../../../supabase/schema.sql?raw';
import { useCloud } from '../../state/cloud.jsx';
import { appUrl, copyText } from '../../lib/share.js';
import { Field, Sheet, useToast } from '../../ui/index.js';

/** Projet Supabase de l'utilisateur : comment le préparer, puis son adresse et sa clé publique. */
export default function ServerSheet({ open, onClose }) {
  const cloud = useCloud();
  const [url, setUrl] = useState(cloud.config?.url || '');
  const [key, setKey] = useState(cloud.config?.key || '');
  if (cloud.config?.source === 'build') {
    return (
      <Sheet open={open} onClose={onClose} title="Serveur de synchronisation" icon={<Settings2 className="w-5 h-5" />}>
        <div className="space-y-3 text-sm text-slate-300">
          <p>Le serveur est déjà réglé dans cette app. Si elle te le demande, relance ce script sur supabase.com, dans «&nbsp;SQL Editor&nbsp;»&nbsp;: tes données déjà là sont gardées.</p>
          <CopyButton text={schema} label="Copier le script" />
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={onClose} title="Serveur de synchronisation" icon={<Settings2 className="w-5 h-5" />}
      footer={
        <div className="flex gap-2">
          {cloud.config && <button className="btn-secondary" onClick={() => { cloud.setConfig(null); onClose(); }}><CloudOff className="w-4 h-4" /> Retirer</button>}
          <button className="btn-primary flex-1" disabled={!/^https:\/\/.+/.test(url.trim()) || key.trim().length < 20} onClick={() => { cloud.setConfig({ url: url.trim(), key: key.trim() }); onClose(); }}><Check className="w-4 h-4" /> Enregistrer</button>
        </div>
      }>
      <div className="space-y-4">
        <ol className="space-y-3 pl-5 list-decimal marker:font-bold marker:text-amber-400 text-sm text-slate-300">
          <li>Crée un projet gratuit sur <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="inline-block py-3 -my-3 text-amber-400 underline">supabase.com</a>.</li>
          <li className="space-y-2">
            <p>Dans «&nbsp;SQL Editor&nbsp;», colle ce script puis lance-le. Il se relance sans risque&nbsp;: tes données déjà là sont gardées.</p>
            <CopyButton text={schema} label="Copier le script" />
          </li>
          <li className="space-y-2">
            <p>Dans «&nbsp;Authentication&nbsp;», «&nbsp;URL Configuration&nbsp;», ajoute l'adresse de l'app.</p>
            <CopyButton text={appUrl()} label="Copier l'adresse" />
          </li>
          <li>Dans «&nbsp;Authentication&nbsp;», «&nbsp;Emails&nbsp;», ajoute <code className="text-amber-300 whitespace-nowrap">{'{{ .Token }}'}</code> au modèle «&nbsp;Magic Link&nbsp;»&nbsp;: l'e-mail contiendra un code à saisir ici.</li>
          <li>Recopie ci-dessous l'URL du projet et sa clé publique («&nbsp;publishable&nbsp;», ou «&nbsp;anon&nbsp;» sur un projet plus ancien).</li>
        </ol>
        <Field label="URL du projet"><input className="input" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
        <Field label="Clé publique"><input className="input font-mono" value={key} onChange={e => setKey(e.target.value)} placeholder="sb_publishable_…" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field>
      </div>
    </Sheet>
  );
}

function CopyButton({ text, label }) {
  const toast = useToast();
  const copy = async () => ((await copyText(text)) ? toast('Copié') : toast('Copie impossible', { type: 'error' }));
  return <button className="btn-secondary w-full" onClick={copy}><Copy className="w-4 h-4" /> {label}</button>;
}
