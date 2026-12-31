import { readFileSync, readdirSync } from 'node:fs';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

// Textes de la coquille, des composants communs, des chasses et des réglages. Un autre dossier s'ajoute ici une fois relu.
const FOLDERS = ['src/app', 'src/ui', 'src/features/hunts', 'src/features/settings'];
const FILES = [
  ...FOLDERS.flatMap(dir => readdirSync(new URL(`../../${dir}`, import.meta.url)).filter(f => /\.jsx?$/.test(f)).map(f => `${dir}/${f}`)),
  'src/domain/newHunt.js'
];
const source = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

/** Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne. */
const LOOSE = / [:;!?%»](?=[\s.,)…]|$)|« /;
/** Verbe au « vous » : l'app tutoie. */
const POLITE = /(?<!\p{L})(?!assez|chez|nez|rez)\p{L}+ez(?!\p{L})/iu;

/** Textes du code (affichés, ou lus par le lecteur d'écran) qui correspondent à `pattern`. */
const texts = (code, pattern) => new Linter().verify(code, [{
  files: ['**/*.{js,jsx}'],
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { local: { rules: { text: { create: context => {
    const check = (node, value) => { if (pattern.test(value)) context.report({ node, message: value.trim() }); };
    return {
      JSXText: node => check(node, node.value),
      // L'exemple d'un champ tient sur une ligne.
      Literal: node => { if (typeof node.value === 'string' && node.parent.name?.name !== 'placeholder') check(node, node.value); },
      TemplateElement: node => check(node, node.value.cooked)
    };
  } } } } },
  rules: { 'local/text': 'error' }
}], { filename: 'ecran.jsx' }).filter(m => m.ruleId === 'local/text').map(m => m.message);

describe('textes des écrans', () => {
  it('le contrôle voit un texte mal écrit, pas le code autour', () => {
    expect(texts('const A = n => <p title={`${n} % de chance`}>Prêt ? Oui</p>;', LOOSE)).toEqual(['% de chance', 'Prêt ? Oui']);
    expect(texts('const A = n => (n ? <p className="px-2 !p-2">Prêt&nbsp;? {n}&nbsp;%</p> : null);', LOOSE)).toEqual([]);
    expect(texts('const A = () => <p>Touchez pour continuer</p>;', POLITE)).toHaveLength(1);
    expect(texts('// Touchez\nconst A = () => <p>Assez de place chez toi</p>;', POLITE)).toEqual([]);
  });

  it.each(FILES)('%s', file => {
    expect(texts(source(file), LOOSE), 'signe qui peut passer seul à la ligne').toEqual([]);
    expect(texts(source(file), POLITE), 'vouvoiement').toEqual([]);
    // Dessin de remplacement d'une image (ui/pokemon.jsx) : ce n'est pas un texte à lire.
    if (file !== 'src/ui/pokemon.jsx') expect(source(file).match(/\btext-slate-[56]00\b/g), 'gris trop foncé sur fond sombre').toBeNull();
  });
});
