import { Globe } from 'lucide-react';
import { activeModel, claudeChoices, modelName } from '../../services/ai/config.js';
import { Field, Toggle } from '../../ui/index.js';

/** Modèle qui répond (et recherche web avec Claude). */
export default function ModelPicker({ cfg, onChange }) {
  const model = activeModel(cfg);
  const choose = id => onChange(c => ({ models: { ...c.models, [cfg.provider]: id } }));

  if (cfg.provider === 'gemini') {
    const models = cfg.geminiModels || [];
    return (
      <Field label="Modèle" hint="Flash-Lite&nbsp;: environ 500 requêtes gratuites par jour. Flash&nbsp;: plus fin mais une vingtaine seulement. Une question peut compter plusieurs requêtes quand l'assistant consulte l'app.">
        <select className="input" value={model} onChange={e => choose(e.target.value)}>
          {!models.some(m => m.id === model) && <option value={model}>{modelName(cfg)}</option>}
          {models.map(m => <option key={m.id} value={m.id}>{m.name}{m.preview ? ' (préversion)' : ''}</option>)}
        </select>
      </Field>
    );
  }
  return (
    <div className="space-y-2">
      <div className="text-xs font-bold text-slate-400">Modèle</div>
      {claudeChoices(cfg).map(m => (
        <button key={m.id} type="button" onClick={() => choose(m.id)} aria-pressed={model === m.id}
          className={`w-full text-left min-h-14 px-4 py-2.5 rounded-2xl border transition ${model === m.id ? 'bg-amber-500/15 border-amber-500' : 'bg-slate-950 border-slate-800'}`}>
          <div className="text-sm font-black text-white">{m.name}</div>
          <div className="text-xs text-slate-400">{m.desc}</div>
        </button>
      ))}
      <p className="text-xs text-slate-400 leading-relaxed">Ce que chaque question a vraiment consommé s'affiche sous la réponse. Une longue conversation coûte plus cher&nbsp;: elle est renvoyée en entier à chaque question.</p>
      <div className="card px-4 mt-3">
        <Toggle icon={<Globe className="w-5 h-5" />} checked={cfg.webSearch !== false} onChange={webSearch => onChange({ webSearch })}
          label="Recherche web" desc="Pour l'actualité (raids, évènements, codes). Environ 1 centime par recherche, 3 au plus par question, plus les jetons des pages lues." />
      </div>
    </div>
  );
}
