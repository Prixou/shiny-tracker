import { useEffect, useState } from 'react';
import { hasRightArtwork } from '../data/pokedex.js';

/** Attentes avant de réessayer une image qui n'a pas pu se charger (coupure de réseau, serveur chargé). */
const RETRY_AFTER = [5_000, 30_000];

const POKEMON_IMAGE = /^(.*\/sprites\/pokemon)\/(?:other\/([\w-]+)\/)?(shiny\/)?(female\/)?([^/]+)\.\w+$/;

/** Grande illustration (lissée), et non petit sprite en pixels. */
export const isIllustration = url => /\/other\/(official-artwork|home)\//.test(url);

/**
 * Adresses à essayer dans l'ordre pour montrer un Pokémon : l'image demandée, puis les autres visuels du même Pokémon
 * dans les mêmes couleurs (illustration officielle, image de Pokémon HOME, petit sprite). Quelques images n'existent pas
 * (sprites animés et illustrations des derniers venus), d'autres ne sont pas encore gardées hors ligne. Une illustration
 * officielle fausse n'est jamais proposée, même en secours.
 * Un petit sprite ordinaire existe toujours : s'il échoue, le réseau est en cause et une image plus lourde n'aiderait pas.
 * @param {string} url
 * @returns {string[]}
 */
export function imageSources(url) {
  const m = url.match(POKEMON_IMAGE);
  if (!m) return [url];
  const [, root, kind, shiny = '', female = '', id] = m;
  const at = path => `${root}/${path}${id}.png`;
  const small = at(shiny);
  const home = at(`other/home/${shiny}`);
  const art = hasRightArtwork(id) ? at(`other/official-artwork/${shiny}`) : home;
  if (female) return unique([url, at(`other/home/${shiny}${female}`), at(`${shiny}${female}`), ...(kind ? [art] : []), small]);
  // Une forme (« 201-b ») garde l'image de sa fiche : celle de Pokémon HOME d'abord.
  return kind ? unique([url, ...(/^\d+$/.test(id) ? [art, home] : [home, art]), small]) : [url];
}
const unique = urls => [...new Set(urls)];

/**
 * Image prise sur le web : la première adresse qui se charge. Un échec n'est pas définitif : les images préférées à
 * celle affichée sont réessayées au retour du réseau et un peu plus tard, en coulisses.
 * `failed` : aucune ne se charge, l'appelant affiche un dessin de remplacement (sans garder le même `<img>`, qui ne
 * rechargerait pas l'image une fois le réseau revenu).
 * `crossOrigin` permet au service worker de savoir si l'image est la bonne : sans lui, une page d'erreur serait
 * gardée comme une image, et Chrome compterait plusieurs Mo de stockage par image.
 * @param {string | string[]} sources Adresses, de la préférée à celle de dernier recours.
 * @returns {{ failed: boolean, img: { src: string, crossOrigin: 'anonymous', draggable: false, onError: () => void } }}
 */
export function useRemoteImage(sources) {
  const urls = typeof sources === 'string' ? [sources] : sources;
  const [missing, setMissing] = useState(/** @type {string[]} */ ([]));
  const rank = urls.findIndex(u => !missing.includes(u));
  const failed = rank < 0;
  const toRetry = (failed ? urls : urls.slice(0, rank)).join(' ');
  useEffect(() => {
    if (!toRetry) return;
    const retry = () => toRetry.split(' ').forEach(url => {
      const probe = new Image();
      probe.crossOrigin = 'anonymous';
      probe.onload = () => setMissing(list => list.filter(u => u !== url));
      probe.src = url;
    });
    const timers = RETRY_AFTER.map(ms => setTimeout(retry, ms));
    window.addEventListener('online', retry);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener('online', retry);
    };
  }, [toRetry]);
  const url = urls[failed ? 0 : rank];
  return { failed, img: { src: url, crossOrigin: 'anonymous', draggable: false, onError: () => setMissing(list => [...list, url]) } };
}
