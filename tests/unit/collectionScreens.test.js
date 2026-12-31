import { readFileSync, readdirSync } from 'node:fs';
import { Linter } from 'eslint';
import { describe, it, expect } from 'vitest';

const inDir = dir => readdirSync(new URL(`../../${dir}`, import.meta.url)).filter(f => /\.jsx?$/.test(f)).map(f => `${dir}/${f}`);
/** Écrans de la collection déjà relus ; à compléter quand un autre écran l'est aussi. */
const SCREENS = [
  ...inDir('src/features/dex').filter(f => !f.endsWith('/HuntMethodSelect.jsx')),
  ...['journal', 'stats', 'lists', 'boxes'].flatMap(d => inDir(`src/features/${d}`)),
  ...['CaptureDate', 'CaptureForm', 'CopyCard', 'PokemonHero', 'PokemonPicker', 'PokemonSheet'].map(f => `src/features/pokemon/${f}.jsx`),
  'src/features/pokemon/useRemoveCopies.js',
  'src/ui/pokemon.jsx',
  ...['boxes', 'bulkEdit', 'catch', 'catchOrigin', 'dexFilter', 'forecast', 'journal', 'provisional', 'search', 'stats'].map(f => `src/domain/${f}.js`)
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
}], { filename }).filter(m => m.ruleId === 'local/check' || m.fatal).map(m => `${filename}:${m.line} ${m.message}`);

describe('textes des écrans de la collection', () => {
  it('le contrôle voit une espace ordinaire mal placée, pas le code', () => {
    expect(breakable('const A = n => <p>« {n}</p>;')).toHaveLength(1);
    expect(breakable('const t = n => `${n} : fini`;')).toHaveLength(1);
    expect(breakable('const A = n => (n ? <p className="btn !p-2">Prêt&nbsp;? {n}&nbsp;%</p> : null);')).toEqual([]);
  });

  it.each(SCREENS)('%s : espaces insécables devant « : ; ! ? % », et pas de gris foncé illisible', file => {
    const code = source(file);
    expect(breakable(code, file)).toEqual([]);
    expect(code).not.toMatch(/text-slate-(500|600)\b/);
  });
});
