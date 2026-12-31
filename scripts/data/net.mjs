// Téléchargements du générateur : reprises en cas d'erreur et cache optionnel (DATA_CACHE=dossier), pour relancer
// la génération sans tout redemander.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const CACHE = process.env.DATA_CACHE || '';
if (CACHE) await mkdir(CACHE, { recursive: true });

async function download(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status === 404) return null;
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (i >= tries - 1) throw new Error(`Échec : ${url} (${e.message})`, { cause: e });
    }
    await new Promise(r => setTimeout(r, 500 * 2 ** i));
  }
}

/** Contenu d'une adresse (null : introuvable). */
export async function getBuffer(url) {
  if (!CACHE) return download(url);
  const file = join(CACHE, createHash('sha1').update(url).digest('hex'));
  try {
    const hit = await readFile(file);
    return hit.length ? hit : null;
  } catch { /* pas encore dans le cache */ }
  const body = await download(url);
  await writeFile(file, body || '');
  return body;
}

export const getText = async url => (await getBuffer(url))?.toString('utf8') ?? null;

/** Applique `fn` à chaque élément, `size` à la fois, dans l'ordre. */
export async function pool(items, size, fn, label) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      if (label && ++done % 250 === 0) console.log(`  ${label} ${done}/${items.length}`);
    }
  }));
  return out;
}

// ---------- PokéAPI (miroir statique PokeAPI/api-data) ----------
const POKEAPI = 'https://raw.githubusercontent.com/PokeAPI/api-data/master/data/api/v2';
export async function getJson(path) {
  const body = await getText(`${POKEAPI}${path}index.json`);
  return body ? JSON.parse(body) : null;
}
export const idFromUrl = url => Number(url.split('/').filter(Boolean).pop());
export const apiPath = url => url.replace(/^.*\/api\/v2/, '');
export const nameIn = (names, lang) => names?.find(n => n.language.name === lang)?.name;
export const fr = (names, fallback) => nameIn(names, 'fr') || fallback;

// ---------- PKHeX (tables de rencontres extraites des jeux) ----------
const PKHEX = 'https://raw.githubusercontent.com/kwsch/PKHeX/master/PKHeX.Core/Resources';
export const pkhexBin = path => getBuffer(`${PKHEX}/${path}`);
export const pkhexPlaces = async path => (await getText(`${PKHEX}/text/locations/${path}`)).split(/\r?\n/);
