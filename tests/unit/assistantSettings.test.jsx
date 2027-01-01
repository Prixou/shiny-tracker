// @vitest-environment jsdom
import { act, useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AiSettingsSheet from '../../src/features/assistant/AiSettingsSheet.jsx';
import { ToastProvider } from '../../src/ui/index.js';

const listModels = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/ai/index.js', () => ({ loadProvider: async () => ({ listModels, describeError: String }) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let cfg;
let unmount = null;
beforeEach(() => { listModels.mockReset().mockResolvedValue([]); });
afterEach(() => unmount?.());

function Panel({ start }) {
  const [value, setValue] = useState(start);
  const change = useCallback(c => setValue(v => ({ ...v, ...(typeof c === 'function' ? c(v) : c) })), []);
  cfg = value;
  return <AiSettingsSheet open onClose={() => {}} cfg={value} onChange={change} />;
}
/** Ouvre les réglages ; le texte affiché se lit avec `shown`. */
async function open(start = {}) {
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<ToastProvider><Panel start={{ provider: 'claude', keys: {}, models: {}, webSearch: true, ...start }} /></ToastProvider>));
  unmount = () => act(async () => root.unmount());
}
const shown = () => document.body.textContent.replace(/\u00a0/g, ' ');
const checkButton = () => [...document.querySelectorAll('button')].find(b => /Vérifier et enregistrer|Clé enregistrée/.test(b.textContent));
async function paste(text) {
  const input = document.querySelector('input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => checkButton().click());
}

it('clé collée avec un caractère invisible : nettoyée, vérifiée puis enregistrée', async () => {
  await open();
  await paste('\u200bsk-ant-abc ');
  expect(listModels).toHaveBeenCalledWith('sk-ant-abc');
  expect(cfg.keys.claude).toBe('sk-ant-abc');
  expect(checkButton().textContent).toMatch(/Clé enregistrée/);
});

it('clé abîmée : le caractère en trop est cité, sans rien envoyer', async () => {
  await open();
  await paste('sk-ant-api03-abc…xyz');
  expect(shown()).toMatch(/Caractère inattendu dans la clé \(« … »\) : copie-la de nouveau en entier\./);
  expect(listModels).not.toHaveBeenCalled();
  expect(cfg.keys.claude).toBeUndefined();
});

it('changer de modèle ouvre une nouvelle conversation : dit avant', async () => {
  await open();
  expect(shown()).toContain('Changer de fournisseur, de modèle ou de recherche web ouvre une nouvelle conversation à ta prochaine question.');
  await unmount();
  await open({ provider: 'gemini' });
  expect(shown()).toContain('Changer de fournisseur ou de modèle ouvre une nouvelle conversation à ta prochaine question.');
});

it('Gemini : le modèle par défaut a un nom lisible, pas son identifiant', async () => {
  await open({ provider: 'gemini' });
  const select = document.querySelector('select');
  expect(select.selectedOptions[0].textContent).toBe('Gemini Flash-Lite');
  expect(shown()).not.toMatch(/gemini-/);
});
