import { readFileSync, readdirSync } from 'node:fs';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

const inDir = dir => readdirSync(new URL(`../../${dir}`, import.meta.url)).filter(f => /\.jsx?$/.test(f)).map(f => `${dir}/${f}`);
const SCREENS = inDir('src/features/assistant');
const source = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

/** Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne. */
const LOOSE = / [:;!?%»](?=[\s.,)…]|$)|« /;
/** Verbe au « vous » : l'app tutoie. */
const POLITE = /(?<!\p{L})(?!assez|chez)\p{L}+ez(?!\p{L})/iu;

/** Textes du code qui correspondent à `pattern`. */
const texts = (code, pattern) => new Linter().verify(code, [{
  files: ['**/*.{js,jsx}'],
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { local: { rules: { text: { create: context => {
    const check = (node, value) => { if (pattern.test(value)) context.report({ node, message: value.trim() }); };
    return {
      JSXText: node => check(node, node.value),
      Literal: node => { if (typeof node.value === 'string') check(node, node.value); },
      TemplateElement: node => check(node, node.value.cooked)
    };
  } } } } },
  rules: { 'local/text': 'error' }
}], { filename: 'ecran.jsx' }).filter(m => m.fatal || m.ruleId === 'local/text').map(m => m.message);

describe('textes de l\'assistant', () => {
  it('le contrôle voit un texte mal écrit, pas le code autour', () => {
    expect(texts('const A = n => <p title={`${n} % de chance`}>Prêt ? Oui</p>;', LOOSE)).toEqual(['% de chance', 'Prêt ? Oui']);
    expect(texts('const A = n => (n ? <p className="px-2 !p-2">Prêt&nbsp;? {n}&nbsp;%</p> : null);', LOOSE)).toEqual([]);
    expect(texts('// Touchez\nconst A = () => <p>Touchez, chez toi</p>;', POLITE)).toEqual(['Touchez, chez toi']);
  });

  it.each(SCREENS)('%s : espaces insécables et textes lisibles', file => {
    expect(texts(source(file), LOOSE), 'signe qui peut passer seul à la ligne').toEqual([]);
    expect(source(file), 'gris trop foncé sur fond sombre').not.toMatch(/\btext-slate-[56]00\b/);
  });

  it.each([...SCREENS, ...inDir('src/services/ai'), ...inDir('src/services/ai/tools')])('%s : tutoiement', file => {
    expect(texts(source(file), POLITE)).toEqual([]);
  });
});
