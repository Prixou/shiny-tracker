import { readFileSync, readdirSync } from 'node:fs';
import { Linter } from 'eslint';
import { describe, it, expect } from 'vitest';
import { EVENTS } from '../../src/data/events.js';
import { METHODS, unitOf } from '../../src/data/methods.js';
import { fmtPercent, frSpaces, ofUnit, plural } from '../../src/lib/format.js';

const inDir = dir => readdirSync(new URL(`../../${dir}`, import.meta.url)).filter(f => /\.jsx?$/.test(f)).map(f => `${dir}/${f}`);
/** Écrans déjà passés à la typographie française ; à compléter quand un autre écran l'est aussi. */
const SCREENS = [
  ...['AgendaTool', 'OddsTool', 'RandomTool', 'RecipesTool', 'ToolsView'].map(f => `src/features/tools/${f}.jsx`),
  ...inDir('src/features/tools/agenda'),
  ...inDir('src/features/tools/recipes'),
  'src/domain/agenda.js',
  'src/lib/format.js'
];
const source = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

// Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne.
const BREAKABLE = /( [:;!?%»](?=[\s.,)…]|$))|(« )/;

const check = {
  create: context => {
    const text = (node, value) => { if (BREAKABLE.test(value)) context.report({ node, message: value.trim() }); };
    return {
      JSXText: node => text(node, node.value),
      Literal: node => { if (typeof node.value === 'string') text(node, node.value); },
      TemplateElement: node => text(node, node.value.cooked)
    };
  }
};
const breakable = (code, filename = 'ecran.jsx') => new Linter().verify(code, [{
  files: ['**/*.{js,jsx}'],
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { local: { rules: { check } } },
  rules: { 'local/check': 'error' }
}], { filename }).map(m => `${filename}:${m.line} ${m.message}`);

describe('typographie française', () => {
  it('pluriel : 0 et 1 au singulier', () => {
    expect([0, 1, 2, 30].map(n => `${n} ${plural(n, 'possible', 'possibles')}`)).toEqual(['0 possible', '1 possible', '2 possibles', '30 possibles']);
  });

  it('« de » élidé devant une voyelle, pour toutes les unités comptées', () => {
    const units = new Set(METHODS.map(m => ofUnit(unitOf({ method: m.id }))));
    expect(units).toEqual(new Set(['de rencontres', 'd\'œufs', 'de resets', 'd\'appels', 'de prises', 'd\'expéditions', 'de captures', 'de raids',
      'de téléportations', 'de bancs', 'de passages', 'de fossiles', 'de tentatives']));
  });

  it('espaces insécables : pourcentages et textes', () => {
    expect(fmtPercent(0.5)).toBe('50\u00a0%');
    expect(fmtPercent(0.0004)).toBe('<\u00a00,1\u00a0%');
    expect(fmtPercent(0.9995)).toBe('>\u00a099,9\u00a0%');
    expect(frSpaces('Bravo ! « Shiny » : 50 %, vraiment ? oui ; https://a.fr/?b=1')).toBe('Bravo\u00a0! «\u00a0Shiny\u00a0»\u00a0: 50\u00a0%, vraiment\u00a0? oui\u00a0; https://a.fr/?b=1');
  });

  it('le contrôle voit une espace ordinaire mal placée, pas le code', () => {
    expect(breakable('const A = () => <p>Prêt ? Oui</p>;')).toHaveLength(1);
    expect(breakable('const A = n => <p>« {n}</p>;')).toHaveLength(1);
    expect(breakable('const t = n => `${n} % de chance`;')).toHaveLength(1);
    expect(breakable('const A = n => (n ? <p className="btn !p-2">Prêt&nbsp;? {n}&nbsp;%</p> : null);')).toEqual([]);
  });

  it.each(SCREENS)('%s : aucun signe ne peut passer seul à la ligne', file => {
    expect(breakable(source(file), file)).toEqual([]);
  });

  it('textes de l\'Agenda', () => {
    for (const e of EVENTS) for (const text of [e.title, e.desc, ...(e.gifts || []).map(g => g.note || '')]) expect(text, e.id).not.toMatch(BREAKABLE);
  });
});

describe('contraste', () => {
  it.each(SCREENS.filter(f => f.endsWith('.jsx')))('%s : pas de texte gris foncé sur fond sombre', file => {
    expect(source(file)).not.toMatch(/(text|fill)-slate-(500|600)\b/);
  });
});
