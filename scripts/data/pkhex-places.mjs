// Lieux de capture tirés des tables du jeu (PKHeX) : manques de NB / N2B2, ROSA, appels à l'aide de SL / USUL, DEPS, LPA,
// ÉV et Z-A.
// Les tables gardent la forme de chaque Pokémon (octet de forme), traduite ici en clé de l'application.
import { readFile } from 'node:fs/promises';
import { REGIONAL_FORMS } from '../../src/data/forms.js';
import { pkhexBin, pkhexPlaces } from './net.mjs';
import { addVariantPlace, raidVersions } from './variants.mjs';

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
// Conteneurs « BinLinker » de PKHeX : n entrées, table d'offsets 32 bits (ou 16 bits).
const link32 = b => Array.from({ length: u16(b, 2) }, (_, i) => b.subarray(u32(b, 4 + i * 4), u32(b, 8 + i * 4)));
const link16 = b => Array.from({ length: u16(b, 2) }, (_, i) => b.subarray(u16(b, 4 + i * 2), u16(b, 6 + i * 2)));
const link = b => (u32(b, 4) === 4 + (u16(b, 2) + 1) * 4 ? link32(b) : link16(b));

// Numéro de forme du jeu → clé : 1 pour une forme régionale, sauf quand la forme 1 est déjà prise.
const FORM_INDEX = { '52-galar': 2, '80-galar': 2, '555-galar': 2, '128-paldea-combat': 1, '128-paldea-blaze': 2, '128-paldea-aqua': 3 };
const FORM_KEYS = new Map(REGIONAL_FORMS.map(f => [`${f.baseId}|${FORM_INDEX[f.id] || 1}`, f.id]));
/** Clé de l'application pour une espèce et un numéro de forme (forme sans clé propre : l'espèce). */
export const formKey = (species, form = 0) => FORM_KEYS.get(`${species}|${form}`) || String(species);

/** Jeux dont les tables sont complètes : un lieu va à l'espèce et, s'il y a lieu, à la forme elle-même (variants.mjs). */
function addWild(places, species, form, ...where) {
  places.add(formKey(species, form), ...where);
  addVariantPlace(places, species, form, ...where);
}

/** Emplacements des Gen 5 à 8b : 4 octets, forme dans les 5 bits de poids fort. */
function* slots4(area) {
  for (let o = 4; o + 4 <= area.length; o += 4) {
    const v = u16(area, o);
    if (v & 0x3ff) yield { species: v & 0x3ff, form: v >> 11, min: area[o + 2], max: area[o + 3] };
  }
}

// Zone de Blanc : ses Pokémon viennent avec ses habitants, et changent d'une partie à l'autre.
const WHITE_FOREST = 51;

/** NB et N2B2, ce que PokéAPI n'a pas : les apparitions massives (zones de type 4) et la Forêt Blanche (1 herbes, 2 surf). */
async function addUnova(places) {
  const names = await pkhexPlaces('gen5/text_bw2_00000_fr.txt');
  for (const [game, files] of [['bw', ['encounter_b', 'encounter_w']], ['b2w2', ['encounter_b2', 'encounter_w2']]]) {
    for (const [version, file] of files.entries()) {
      for (const area of link(await pkhexBin(`legality/wild/Gen5/${file}.pkl`))) {
        const forest = u16(area, 0) === WHITE_FOREST;
        const method = area[2] === 4 ? 'swarm' : forest && { 1: 'walk', 2: 'surf' }[area[2]];
        if (!method) continue;
        const place = names[u16(area, 0)] + (forest ? ' (selon ses habitants)' : '');
        for (const s of slots4(area)) places.add(formKey(s.species, s.form), game, place, method, s.min, s.max, { version });
      }
    }
  }
}

async function addOras(places) {
  // Les tables rangent herbes, surf, pêche, plongée et Navi-Dex ensemble : la table des méthodes les sépare.
  const methods = JSON.parse(await readFile(new URL('./oras-methods.json', import.meta.url), 'utf8'));
  delete methods._;
  const names = await pkhexPlaces('gen6/text_xy_00000_fr.txt');
  for (const [version, file] of ['encounter_or', 'encounter_as'].entries()) {
    for (const area of link(await pkhexBin(`legality/wild/Gen6/${file}.pkl`))) {
      const place = u16(area, 0);
      for (const s of slots4(area)) {
        const found = area[2] === 7 ? ['horde'] : area[2] === 6 ? ['rock-smash']
          : Object.keys(methods).filter(m => methods[m][s.species]?.includes(place));
        if (!found.length) throw new Error(`ROSA : méthode inconnue pour ${s.species} à ${names[place]}`);
        for (const m of found) places.add(formKey(s.species, s.form), 'oras', names[place], m, s.min, s.max, { version });
      }
    }
  }
}

// Lieu de Poké Loisir (visiteurs) : pas une rencontre.
const POKE_PELAGO = 30016;

/** Appels à l'aide (SL / USUL) : on appelle des alliés de sa propre espèce si le taux d'appel n'est pas nul. */
async function addSos(places) {
  const names = await pkhexPlaces('gen7/text_sm_00000_fr.txt');
  for (const [game, personal, files] of [['sm', 'personal_sm', ['encounter_sn', 'encounter_mn']], ['usum', 'personal_uu', ['encounter_us', 'encounter_um']]]) {
    const table = await pkhexBin(`byte/personal/${personal}`);
    // Fiche de 0x54 octets ; formes rangées après les espèces (index de la première forme en 0x1C).
    const callRate = (species, form) => {
      const first = u16(table, species * 0x54 + 0x1c);
      return table[(form && first ? first + form - 1 : species) * 0x54 + 0x1b];
    };
    for (const [version, file] of files.entries()) {
      for (const area of link(await pkhexBin(`legality/wild/Gen7/${file}.pkl`))) {
        if (!area[2] || u16(area, 0) === POKE_PELAGO) continue;
        for (const s of slots4(area)) {
          // 30 et 31 : formes au hasard.
          const form = s.form >= 30 ? 0 : s.form;
          places.add(formKey(s.species, form), game, names[u16(area, 0)], callRate(s.species, form) ? 'sos' : 'sos-ally', s.min, s.max, { version });
        }
      }
    }
  }
}

/** DEPS : 1 herbes, 2 surf, 3-5 cannes, 6 Éclate-Roc, 8 Arbre à Miel ; Grands Souterrains à part. */
async function addBdsp(places) {
  const names = await pkhexPlaces('gen8b/text_bdsp_00000_fr.txt');
  const TYPES = { 1: 'walk', 2: 'surf', 3: 'old-rod', 4: 'good-rod', 5: 'super-rod', 6: 'rock-smash', 8: 'honey-tree' };
  for (const [file, version] of [['encounter_bd', 0], ['encounter_sp', 1], ['encounter_bd_underground', 0], ['encounter_sp_underground', 1]]) {
    for (const area of link32(await pkhexBin(`legality/wild/Gen8/${file}.pkl`))) {
      const method = file.includes('underground') ? 'underground' : TYPES[area[2]];
      if (!method) continue;
      for (const s of slots4(area)) addWild(places, s.species, s.form, 'bdsp', names[u16(area, 0)], method, s.min, s.max, { version });
    }
  }
}

/** LPA : 0 sauvage, 1 distorsion, 2 point d'intérêt, 3 apparition massive, 4 mégapparition. */
async function addPla(places) {
  const names = await pkhexPlaces('gen8a/text_la_00000_fr.txt');
  const TYPES = ['pla-wild', 'pla-distortion', 'pla-landmark', 'pla-mo', 'pla-mmo'];
  for (const area of link32(await pkhexBin('legality/wild/Gen8/encounter_la.pkl'))) {
    const n = area[0];
    const locations = [...area.subarray(1, 1 + n)];
    const start = n + 1 + ((n + 1) & 1);
    const b = area.subarray(start);
    const method = TYPES[b[0]] || 'pla-wild';
    for (let i = 0; i < b[1]; i++) {
      const o = 2 + i * 8;
      for (const l of locations) addWild(places, u16(b, o), b[o + 2], 'pla', names[l], method, b[o + 4], b[o + 5]);
    }
  }
}

// Paradoxes : jamais en raid classique, version connue d'office (passé : Écarlate, futur : Violet).
const SV_PARADOX = { 984: 0, 985: 0, 986: 0, 987: 0, 988: 0, 989: 0, 1005: 0, 990: 1, 991: 1, 992: 1, 993: 1, 994: 1, 995: 1, 1006: 1 };

/** Raids Téracristal classiques (Paldea, Septentria, Institut Myrtille) : { clé: versions (bits) }. */
async function svRaids() {
  const list = [];
  for (const map of ['paldea', 'kitakami', 'blueberry']) {
    const b = await pkhexBin(`legality/wild/Gen9/encounter_gem_${map}.pkl`);
    for (let o = 0; o + 24 <= b.length; o += 24) {
      // Rang -1 (0xFFFF) : absent de cette version.
      list.push({ species: u16(b, o), form: b[o + 2], bits: (u16(b, o + 20) !== 0xffff ? 1 : 0) | (u16(b, o + 22) !== 0xffff ? 2 : 0) });
    }
  }
  return raidVersions(list, formKey);
}

async function addSv(places, raids) {
  const names = await pkhexPlaces('gen9/text_sv_00000_fr.txt');
  for (const area of link32(await pkhexBin('legality/wild/Gen9/encounter_wild_paldea.pkl'))) {
    for (let o = 4; o + 8 <= area.length; o += 8) {
      const key = formKey(u16(area, o), area[o + 2]);
      // Exclusivité lue dans les raids, mâle et femelle ensemble : leurs raids peuvent dépendre de la version sans que l'espèce en dépende.
      const bits = raids[key] | (raids[`${key}-f`] || 0);
      const version = SV_PARADOX[key] ?? (bits === 1 ? 0 : bits === 2 ? 1 : undefined);
      addWild(places, u16(area, o), area[o + 2], 'sv', names[area[0]], 'sv-wild', area[o + 4], area[o + 5], { version });
    }
  }
}

async function addZa(places) {
  const names = await pkhexPlaces('gen9a/text_za_00000_fr.txt');
  for (const [file, method] of [['encounter_za', 'za-wild'], ['encounter_hyperspace_za', 'za-hyperspace']]) {
    for (const area of link16(await pkhexBin(`legality/wild/Gen9/${file}.pkl`))) {
      for (let o = 4; o + 8 <= area.length; o += 8) {
        // Dernier octet : apparition jamais shiny (1) ou toujours shiny (2 : le Wattouat d'une mission, décrit dans data/fixed.js).
        if (area[o + 7]) continue;
        addWild(places, u16(area, o), area[o + 2], 'za', names[u16(area, 0)], method, area[o + 4], area[o + 5]);
      }
    }
  }
}

/** @param {ReturnType<import('./places.mjs').createPlaces>} places */
export async function addPkhexPlaces(places) {
  await addUnova(places);
  await addOras(places);
  await addSos(places);
  await addBdsp(places);
  await addPla(places);
  const raids = await svRaids();
  await addSv(places, raids);
  await addZa(places);
  return { svRaids: raids };
}
