import { useEffect, useState } from 'react';
import { KeyRound, Eye, EyeOff, ExternalLink, CheckCircle2, Trash2, ShieldCheck, Loader2 } from 'lucide-react';
import { PROVIDERS, readApiKey } from '../../services/ai/config.js';
import { Sheet, Segmented, Field } from '../../ui/index.js';
import ModelPicker from './ModelPicker.jsx';
import { useAiKey } from './useAiKey.js';

const STEPS = {
  gemini: ['Ouvre Google AI Studio avec ton compte Google.', 'Appuie sur «\u00a0Create API key\u00a0» («\u00a0Créer une clé API\u00a0»).', 'Copie la clé et colle-la ci-dessous.'],
  claude: ['Ouvre la console Anthropic et ajoute quelques dollars de crédit (Billing).', 'Dans «\u00a0API keys\u00a0», crée une clé.', 'Copie la clé et colle-la ci-dessous.']
};

/** Réglages de l'assistant : fournisseur, clé API (gardée sur l'appareil), modèle et préférences. */
export default function AiSettingsSheet({ open, onClose, cfg, onChange }) {
  const provider = PROVIDERS[cfg.provider];
  const { savedKey, checking, verify, remove } = useAiKey(cfg, onChange, open);
  const [draft, setDraft] = useState('');
  const [reveal, setReveal] = useState(false);
  const [profile, setProfile] = useState(cfg.profile || '');

  useEffect(() => {
    if (open) { setDraft(savedKey); setReveal(false); }
  }, [open, cfg.provider, savedKey]);
  useEffect(() => {
    if (open) setProfile(cfg.profile || '');
  }, [open, cfg.profile]);

  const saveProfile = () => {
    if ((cfg.profile || '') !== profile) onChange({ profile });
  };
  const { key } = readApiKey(draft);
  const verified = savedKey && savedKey === key;

  return (
    <Sheet open={open} onClose={() => { saveProfile(); onClose(); }} title="Réglages de l'assistant" icon={<KeyRound className="w-5 h-5" />}>
      <div className="space-y-5">
        <Segmented value={cfg.provider} onChange={id => onChange({ provider: id })}
          options={Object.values(PROVIDERS).map(p => ({ id: p.id, label: `${p.name} (${p.badge.toLowerCase()})` }))} />

        <p className="text-sm text-slate-400 leading-relaxed">{provider.note}</p>

        <ol className="space-y-1.5 text-sm text-slate-300 list-decimal pl-5">
          {STEPS[cfg.provider].map(step => <li key={step}>{step}</li>)}
        </ol>
        <a href={provider.keyUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary w-full">
          <ExternalLink className="w-4 h-4" /> {cfg.provider === 'gemini' ? 'Ouvrir Google AI Studio' : 'Ouvrir la console Anthropic'}
        </a>

        <Field label="Clé API" hint={provider.keyHint}>
          <div className="flex gap-2">
            <input
              type={reveal ? 'text' : 'password'}
              className="input font-mono"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              placeholder="Colle ta clé ici"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <button type="button" onClick={() => setReveal(r => !r)} className="icon-btn w-12 h-12 bg-slate-950 border border-slate-800" aria-label={reveal ? 'Masquer la clé' : 'Afficher la clé'}>
              {reveal ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
        </Field>
        <button className="btn-primary w-full" onClick={() => verify(draft)} disabled={!key || checking}>
          {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : verified ? <CheckCircle2 className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
          {checking ? 'Vérification…' : verified ? 'Clé enregistrée · revérifier' : 'Vérifier et enregistrer'}
        </button>

        <ModelPicker cfg={cfg} onChange={onChange} />
        <p className="text-xs text-slate-400 leading-relaxed -mt-2">Changer de fournisseur{cfg.provider === 'claude' ? ', de modèle ou de recherche web' : ' ou de modèle'} ouvre une nouvelle conversation à ta prochaine question.</p>

        <Field label="Ce que l'assistant doit savoir sur toi" hint="Pris en compte dès ta prochaine question.">
          <textarea className="input py-3 min-h-28 resize-y" value={profile} onChange={e => setProfile(e.target.value)} onBlur={saveProfile} maxLength={600}
            placeholder="Ex.&nbsp;: J'aime chasser sur 3DS. Pas de Pokémon GO pour mon living dex. J'ai le Charme Chroma dans tous mes jeux." />
        </Field>

        <div className="flex gap-2.5 p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400 leading-relaxed">
          <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
          <span>Ta clé reste sur ce téléphone&nbsp;: elle n'est jamais incluse dans les sauvegardes, les QR codes ni la synchronisation cloud. Quand tu poses une question, l'assistant envoie à {provider.name} les données utiles (shiny, chasses, objectifs).</span>
        </div>

        {savedKey && (
          <button className="btn-secondary w-full text-rose-300" onClick={remove}><Trash2 className="w-4 h-4" /> Supprimer la clé {provider.name}</button>
        )}
      </div>
    </Sheet>
  );
}
