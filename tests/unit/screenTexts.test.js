import { readFileSync, readdirSync } from 'node:fs';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * Textes écrits avec des espaces ordinaires : tables et options, passées ensuite par `frFields` ou `frSpaces` (texts.test.js
 * les vérifie une fois calculées), et consignes données au modèle de l'assistant, jamais affichées.
 */
const ELSEWHERE = [/^src\/data\//, /^src\/domain\/(options\/|bestOptions\.js|tips\.js)/, /^src\/services\/ai\/(context\.js|tools\/)/];
const FILES = readdirSync(new URL('../../src', import.meta.url), { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && /\.jsx?$/.test(f.name))
  .map(f => `${f.parentPath}/${f.name}`.replace(/^.*\/src\//, 'src/'))
  .sort();
const source = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

/** Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne. */
const LOOSE = / [:;!?%»](?=[\s.,)…]|$)|« /;
/** Verbe au « vous » : l'app tutoie. */
const POLITE = /(?<!\p{L})(?!assez|chez|nez|rez)\p{L}+ez(?!\p{L})/iu;
/** Mots de développeur : l'app parle à un chasseur de shiny. */
const TECHNICAL = /README|JSON|VITE_|localStorage|(?<=\s)(build\b|\S*\.sql)/;
/** Un seul mot par notion dans toute l'app : « Épice secrète », « Cadeaux Mystère », « N° du Pokédex », « rencontres ». */
const OTHER_WORDS = /Épices? Secrète|Cadeau Mystère|N° Pokédex|\brenc\.|vs taux/;
/** « & » à la place de « et ». */
const AND = / & /;

/** Textes du code (affichés, ou lus par le lecteur d'écran) qui correspondent à `pattern`. */
const texts = (code, pattern) => new Linter().verify(code, [{
  files: ['**/*.{js,jsx}'],
  languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { local: { rules: { text: { create: context => {
    const check = (node, value) => { if (pattern.test(value) && !/^https?:/.test(value)) context.report({ node, message: value.trim() }); };
    return {
      JSXText: node => check(node, node.value),
      // L'exemple d'un champ (`placeholder`) tient sur une ligne : rien ne peut y passer à la suivante.
      Literal: node => { if (typeof node.value === 'string' && node.parent.name?.name !== 'placeholder') check(node, node.value); },
      TemplateElement: node => check(node, node.value.cooked)
    };
  } } } } },
  rules: { 'local/text': 'error' }
}], { filename: 'ecran.jsx' }).filter(m => m.ruleId === 'local/text' || m.fatal).map(m => `l. ${m.line} : ${m.message}`);

describe('textes des écrans', () => {
  it('le contrôle voit un texte mal écrit, pas le code autour', () => {
    expect(texts('const A = n => <p title={`${n} % de chance`}>Prêt ? Oui</p>;', LOOSE)).toEqual(['l. 1 : % de chance', 'l. 1 : Prêt ? Oui']);
    expect(texts('const A = n => <p>« {n}</p>;', LOOSE)).toHaveLength(1);
    expect(texts('const t = n => `${n} : fini`;', LOOSE)).toHaveLength(1);
    expect(texts('const A = n => (n ? <p className="px-2 !p-2">Prêt&nbsp;? {n}&nbsp;%</p> : null);', LOOSE)).toEqual([]);
    expect(texts('const A = () => <p>Touchez pour continuer</p>;', POLITE)).toHaveLength(1);
    expect(texts('// Touchez\nconst A = () => <p>Assez de place chez toi</p>;', POLITE)).toEqual([]);
    expect(texts('const A = () => <p title="Copier le JSON">Relance supabase/schema.sql</p>;', TECHNICAL)).toHaveLength(2);
    expect(texts('import sql from \'../schema.sql?raw\';\nconst A = () => <p>{sql}</p>;', TECHNICAL)).toEqual([]);
    expect(texts('const A = (a, b) => <p className="[&_p]:mt-2">{a & b}Données & réglages</p>;', AND)).toHaveLength(1);
  });

  it('tous les écrans sont contrôlés', () => {
    expect(FILES.length).toBeGreaterThan(150);
    expect(FILES).toEqual(expect.arrayContaining(['src/app/App.jsx', 'src/features/dex/DexView.jsx', 'src/ui/Sheet.jsx', 'src/domain/luck.js', 'src/lib/format.js']));
  });

  it.each(FILES)('%s', file => {
    const code = source(file);
    if (!ELSEWHERE.some(path => path.test(file))) {
      expect(texts(code, LOOSE), 'signe qui peut passer seul à la ligne').toEqual([]);
      expect(texts(code, TECHNICAL), 'mot de développeur').toEqual([]);
    }
    expect(texts(code, POLITE), 'vouvoiement').toEqual([]);
    expect(texts(code, AND), '« & » au lieu de « et »').toEqual([]);
    expect(code.match(/\b(text|fill|placeholder)-slate-[56]00\b/g), 'gris trop foncé sur fond sombre').toBeNull();
    if (!file.startsWith('src/services/ai/')) expect(texts(code, OTHER_WORDS), 'mot différent du reste de l\'app').toEqual([]);
  });
});
