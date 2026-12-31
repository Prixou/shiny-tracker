import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import RichText from '../../src/features/assistant/RichText.jsx';

/** HTML affiché, sans les classes CSS ni les espaces insécables (vérifiées à part). */
const html = text => renderToStaticMarkup(<RichText text={text} />).replace(/ class="[^"]*"/g, '').replace(/\u00a0/g, ' ');
/** Contenu, sans le bloc qui l'entoure. */
const inner = text => html(text).replace(/^<div>|<\/div>$/g, '');

describe('réponses de l\'assistant : listes', () => {
  it('sous-points dans leur élément, numéros du modèle gardés', () => {
    const out = inner('Trois choix :\n1. **Ponchiot**\n   - Méthode : Poké Radar\n   - Taux : 1/100\n2. **Lucario**\n   - Méthode : œufs\n3. Évoli');
    expect(out).toBe('<p>Trois choix :</p><ol>'
      + '<li value="1"><p><strong>Ponchiot</strong></p><ul><li><p>Méthode : Poké Radar</p></li><li><p>Taux : 1/100</p></li></ul></li>'
      + '<li value="2"><p><strong>Lucario</strong></p><ul><li><p>Méthode : œufs</p></li></ul></li>'
      + '<li value="3"><p>Évoli</p></li></ol>');
  });

  it('étapes séparées par une ligne vide : une seule liste, 1, 2, 3', () => {
    expect(inner('1. Sauvegarde\n\n2. Lance la rencontre\n\n3. Recommence')).toBe('<ol><li value="1"><p>Sauvegarde</p></li><li value="2"><p>Lance la rencontre</p></li><li value="3"><p>Recommence</p></li></ol>');
  });

  it('étapes interrompues par un paragraphe : la numérotation continue', () => {
    expect(inner('1. Sauvegarde\n\nEnsuite :\n\n2. Recommence')).toBe('<ol><li value="1"><p>Sauvegarde</p></li></ol><p>Ensuite :</p><ol><li value="2"><p>Recommence</p></li></ol>');
  });

  it('« 1. » écrit à chaque ligne, comme le permet Markdown : 1, 2, 3', () => {
    expect(inner('1. a\n1. b\n1. c').match(/value="\d+"/g)).toEqual(['value="1"', 'value="2"', 'value="3"']);
    expect(inner('3. a\n2. b\n1. c').match(/value="\d+"/g)).toEqual(['value="3"', 'value="2"', 'value="1"']);
  });

  it('sous-points sans retrait : les numéros ne bougent pas', () => {
    expect(inner('1. Ponchiot\n- Radar\n2. Lucario\n- Œufs')).toBe('<ol><li value="1"><p>Ponchiot</p></li></ol><ul><li><p>Radar</p></li></ul><ol><li value="2"><p>Lucario</p></li></ol><ul><li><p>Œufs</p></li></ul>');
  });

  it('trois niveaux, puis retour au premier', () => {
    expect(inner('- a\n  - b\n    - c\n  - d\n- e')).toBe('<ul><li><p>a</p><ul><li><p>b</p><ul><li><p>c</p></li></ul></li><li><p>d</p></li></ul></li><li><p>e</p></li></ul>');
  });

  it('suite d\'un élément sur une autre ligne, puis texte normal', () => {
    expect(inner('1. Ponchiot\n   Dans X / Y\n\n   Au Poké Radar\n\nBonne chasse !')).toBe('<ol><li value="1"><p>Ponchiot</p><p>Dans X / Y</p><p>Au Poké Radar</p></li></ol><p>Bonne chasse !</p>');
  });

  it('pas de liste là où il n\'y en a pas', () => {
    expect(inner('-5 °C\n1/512 avec le Charme\n**Gras** en tête\n2026. Une année')).toBe('<p>-5 °C</p><p>1/512 avec le Charme</p><p><strong>Gras</strong> en tête</p><p>2026. Une année</p>');
  });
});

describe('réponses de l\'assistant : liens', () => {
  it('seuls les liens https:// sont cliquables', () => {
    expect(inner('[Serebii](https://www.serebii.net/xy/)')).toBe('<p><a href="https://www.serebii.net/xy/" target="_blank" rel="noopener noreferrer">Serebii</a></p>');
    for (const url of ['javascript:alert(1)', 'http://exemple.fr', 'data:text/html,x', 'intent://scan']) {
      const out = inner(`Voir [ici](${url})`);
      expect(out).not.toMatch(/<a /);
      expect(out).toContain('ici');
    }
  });

  it('adresse écrite comme texte du lien : un seul lien, pas deux l\'un dans l\'autre', () => {
    const one = '<a href="https://www.serebii.net/xy" target="_blank" rel="noopener noreferrer">';
    expect(inner('[https://www.serebii.net/xy](https://www.serebii.net/xy)')).toBe(`<p>${one}https://www.serebii.net/xy</a></p>`);
    expect(inner('[**voir https://www.serebii.net/xy**](https://www.serebii.net/xy)')).toBe(`<p>${one}<strong>voir https://www.serebii.net/xy</strong></a></p>`);
  });

  it('adresse seule, sans la ponctuation qui la suit', () => {
    expect(inner('Lis https://www.pokebip.com/page?a=1&b=2, puis reviens.')).toBe('<p>Lis <a href="https://www.pokebip.com/page?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">www.pokebip.com/page?a=1&amp;b=2</a>, puis reviens.</p>');
    expect(inner('(https://a.fr/x_(y))')).toContain('href="https://a.fr/x_(y)"');
    expect(inner('**[Pokébip](https://www.pokebip.com)**')).toBe('<p><strong><a href="https://www.pokebip.com/" target="_blank" rel="noopener noreferrer">Pokébip</a></strong></p>');
    expect(inner('Adresse abîmée : https://')).toBe('<p>Adresse abîmée : https://</p>');
  });

  it('adresse accentuée : lisible, et le lien garde la vraie adresse', () => {
    for (const address of ['https://www.pokepedia.fr/Évoli', 'https://www.pokepedia.fr/%C3%89voli']) {
      expect(inner(`Voir ${address}.`)).toBe('<p>Voir <a href="https://www.pokepedia.fr/%C3%89voli" target="_blank" rel="noopener noreferrer">www.pokepedia.fr/Évoli</a>.</p>');
    }
    // Code invalide, ou caractère qui retournerait le texte : l'adresse reste encodée.
    for (const path of ['Pok%E9mon', '%E2%80%AEfr.live', 'a%00b']) expect(inner(`https://a.fr/${path}`)).toContain(`>a.fr/${path}</a>`);
    expect(inner('https://a.fr/x%2Fy%3Fz')).toContain('>a.fr/x%2Fy%3Fz</a>');
  });
});

describe('réponses de l\'assistant : reste du texte', () => {
  it('jamais de HTML brut', () => {
    const out = inner('<img src=x onerror=alert(1)> <b>gras</b>\n- <script>x</script>\n`<i>`');
    expect(out).not.toMatch(/<(img|b|script|i)[ >]/);
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('gras, italique, code et caractères échappés', () => {
    expect(inner('Le **Charme** et *vite* : `sv_wild`, `**brut**`, 5 \\* 3')).toBe('<p>Le <strong>Charme</strong> et <em>vite</em> : <code>sv_wild</code>, <code>**brut**</code>, 5 * 3</p>');
    expect(inner('2 * 3 * 4 et sv_wild_x')).toBe('<p>2 * 3 * 4 et sv_wild_x</p>');
    expect(inner('**A** ou **B**, ***C***')).toBe('<p><strong>A</strong> ou <strong>B</strong>, <strong><em>C</em></strong></p>');
    // Réponse en train d'arriver : le début de gras s'affiche tel quel.
    expect(inner('Un **Ponch')).toBe('<p>Un **Ponch</p>');
  });

  it('titres, séparateurs et citations', () => {
    expect(inner('### Ce soir\n---\n> Astuce : **sauvegarde**')).toBe('<p>Ce soir</p><hr/><blockquote><p>Astuce : <strong>sauvegarde</strong></p></blockquote>');
    expect(inner('***\n* * *')).toBe('<hr/><hr/>');
  });

  it('bloc de code, même pas encore terminé', () => {
    expect(inner('```js\nconst a = 1;\n  - pas une liste\n```\nFin')).toBe('<pre><code>const a = 1;\n  - pas une liste</code></pre><p>Fin</p>');
    expect(inner('```\n**x**')).toBe('<pre><code>**x**</code></pre>');
  });

  it('tableau : lignes et cellules, dans un bloc qui défile seul', () => {
    const text = '| Jeu | Taux |\n|:---|---:|\n| X / Y | **1/100** |\n| ÉV | 1/512 |';
    expect(html(text)).toBe('<div><div><table><thead><tr><th>Jeu</th><th>Taux</th></tr></thead><tbody><tr><td>X / Y</td><td><strong>1/100</strong></td></tr><tr><td>ÉV</td><td>1/512</td></tr></tbody></table></div></div>');
    expect(renderToStaticMarkup(<RichText text={text} />)).toMatch(/<div class="[^"]*overflow-x-auto[^"]*"><table/);
    // Une ligne de séparation d'un seul tiret suffit.
    for (const rule of ['| - | - |', '|:-|-:|', '- | -']) expect(html(text.replace('|:---|---:|', rule)), rule).toBe(html(text));
    // Une barre dans une phrase n'est pas un tableau.
    expect(inner('Soit A | B')).toBe('<p>Soit A | B</p>');
  });

  it('texte vide ou espaces', () => {
    expect(inner('')).toBe('');
    expect(inner('\n  \n')).toBe('');
  });

  it('un signe de ponctuation ne passe jamais seul à la ligne, et le code reste tel quel', () => {
    const out = renderToStaticMarkup(<RichText text={'**Taux** : 50 %, « Poké Radar » ? Oui ; `a : b`'} />);
    expect(out).toContain('</strong>\u00a0: 50\u00a0%, «\u00a0Poké Radar\u00a0»\u00a0? Oui\u00a0; <code');
    expect(out).toContain('a : b</code>');
  });
});
