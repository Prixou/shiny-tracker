import { useCallback, useRef, useState } from 'react';
import { loadAiConfig, saveAiConfig } from '../../services/ai/config.js';

/**
 * Réglages de l'assistant, gardés sur l'appareil. `update(changes)` ou `update(cfg => changes)` : la seconde forme part
 * toujours des réglages du moment, même au retour d'une vérification qui a duré.
 */
export function useAiConfig() {
  const [cfg, setCfg] = useState(loadAiConfig);
  const latest = useRef(cfg);
  const update = useCallback(change => {
    latest.current = { ...latest.current, ...(typeof change === 'function' ? change(latest.current) : change) };
    setCfg(latest.current);
    saveAiConfig(latest.current);
  }, []);
  return [cfg, update];
}
