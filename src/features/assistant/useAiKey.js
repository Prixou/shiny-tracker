import { useEffect, useRef, useState } from 'react';
import { loadProvider } from '../../services/ai/index.js';
import { PROVIDERS, readApiKey } from '../../services/ai/config.js';
import { feedback } from '../../lib/feedback.js';
import { frSpaces } from '../../lib/format.js';
import { useToast } from '../../ui/index.js';

/** Où la liste des modèles d'un fournisseur est gardée dans les réglages. */
const MODELS = { gemini: 'geminiModels', claude: 'claudeModels' };
const NOT_CHECKED = 'Vérification impossible\u00a0: vérifie ta connexion.';

/**
 * Clé API : vérification (en lisant les modèles qu'elle permet d'utiliser), enregistrement, suppression. À la première
 * ouverture des réglages, la liste des modèles est relue avec la clé enregistrée. Le modèle choisi n'est jamais changé.
 * @param {any} cfg
 * @param {(change: any) => void} onChange
 * @param {boolean} open
 */
export function useAiKey(cfg, onChange, open) {
  const toast = useToast();
  const { provider } = cfg;
  const savedKey = cfg.keys[provider] || '';
  const [checking, setChecking] = useState(false);
  const listed = useRef(''); // clé dont la liste vient d'être lue

  useEffect(() => {
    if (!open || !savedKey || listed.current === savedKey || !navigator.onLine) return undefined;
    let current = true;
    loadProvider(provider)
      .then(mod => mod.listModels(savedKey))
      .then(models => {
        if (!current || !models.length) return;
        listed.current = savedKey;
        onChange({ [MODELS[provider]]: models });
      })
      .catch(() => { /* la liste déjà connue reste affichée ; une clé refusée se verra à la première question */ });
    return () => { current = false; };
  }, [open, provider, savedKey, onChange]);

  const verify = async draft => {
    const { key, odd } = readApiKey(draft);
    if (odd) {
      toast(`Caractère inattendu dans la clé («\u00a0${odd}\u00a0»)\u00a0: copie-la de nouveau en entier.`, { type: 'error', duration: 6000 });
      return;
    }
    setChecking(true);
    let mod;
    try {
      mod = await loadProvider(provider);
      const models = await mod.listModels(key);
      listed.current = key;
      onChange(c => ({
        keys: { ...c.keys, [provider]: key },
        [MODELS[provider]]: models,
        // Première clé Gemini : le modèle le plus économe en quota. Claude a déjà un modèle par défaut.
        ...(provider === 'gemini' && !c.models.gemini ? { models: { ...c.models, gemini: models[0]?.id || PROVIDERS.gemini.defaultModel } } : {})
      }));
      feedback.success();
      toast('Clé vérifiée\u00a0: l\'assistant est prêt ✨');
    } catch (err) {
      toast(frSpaces((mod ? mod.describeError(err) : NOT_CHECKED) || 'Vérification annulée.'), { type: 'error', duration: 6000 });
    } finally {
      setChecking(false);
    }
  };

  const remove = () => {
    onChange(c => {
      const keys = { ...c.keys };
      delete keys[provider];
      return { keys };
    });
    toast('Clé supprimée de cet appareil', { type: 'info' });
  };

  return { savedKey, checking, verify, remove };
}
