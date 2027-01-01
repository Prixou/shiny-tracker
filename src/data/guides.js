// Tutos des méthodes de chasse : prérequis, étapes et astuces. Les taux affichés ne sont pas écrits ici :
// ils sont calculés par le moteur de l'app (data/methods.js) à partir des réglages `odds`, comme pour une chasse.
/** @import { OddsConfig } from '../domain/types.js' */
import { frSpaces } from '../lib/format.js';
import { WORMHOLES } from './fixed.js';
import { getPokemon } from './pokedex.js';

/**
 * Exemple de taux : réglages d'une chasse, et longueur de chaîne pour les méthodes à chaîne.
 * @typedef {object} GuideOdds
 * @property {string} label
 * @property {OddsConfig} cfg
 * @property {number} [chain]
 */

/**
 * Tuto d'une méthode.
 * @typedef {object} Guide
 * @property {string} id
 * @property {string} title
 * @property {string} icon
 * @property {string[]} games Jeux concernés, le meilleur choix d'abord.
 * @property {string[]} methods Méthodes de l'app couvertes (lien depuis une chasse).
 * @property {string} intro
 * @property {string[]} needs
 * @property {string[]} steps
 * @property {string[]} tips
 * @property {GuideOdds[]} odds
 * @property {{ method: string, opts?: Record<string, any> }} [hunt] Chasse à proposer (absent : la méthode au meilleur taux).
 * @property {boolean} [recipes] Renvoie vers l'onglet Recettes.
 */

const sv = (opts, charm = false) => ({ game: 'sv', method: 'sv_wild', opts, charm });
const wormholes = Object.entries(WORMHOLES).map(([color, keys]) => `${color} (${keys.map(k => getPokemon(k)?.name).join(', ')})`).join(', ');

/** @type {Guide[]} */
const LIST = [
  {
    id: 'sv-outbreak', title: 'Apparitions massives + sandwich', icon: '🥪', games: ['sv'], methods: ['sv_wild'], recipes: true,
    intro: 'La méthode reine d\'Écarlate / Violet : on cumule les KO d\'une apparition massive, un sandwich Aura Brillance et le Charme Chroma.',
    needs: [
      'Une apparition massive du Pokémon voulu (icône sur la carte).',
      'Un sandwich Aura Brillance Nv. 3 du type du Pokémon : il demande 2 Épices secrètes, obtenues dans les raids 5★ et 6★ (voir Recettes).',
      'Le Charme Chroma : il s\'obtient en complétant le Pokédex de Paldea.'
    ],
    steps: [
      'Mets KO ou capture 60 Pokémon de l\'apparition massive : le taux s\'améliore à 30, puis à 60. Le combat automatique (touche R) compte aussi.',
      'Mange le sandwich Aura Brillance Nv. 3 du bon type : ses effets durent 30 minutes.',
      'Fais réapparaître les Pokémon en ouvrant puis en rangeant le pique-nique, et inspecte-les.',
      'Repère le shiny à sa couleur : en ÉV, il n\'y a ni étincelle ni son quand il apparaît.'
    ],
    tips: [
      'En combat automatique, ton Pokémon refuse d\'attaquer un shiny : s\'il reste planté là, regarde bien.',
      'Sans Épice secrète, un sandwich Aura Rencontre Nv. 2 du type fait apparaître plus de Pokémon de ce type (voir Recettes, « Sans Épice secrète »).',
      'Certains évènements boostent les apparitions massives (+0,5 %) : coche « Évènement shiny boosté » dans la chasse (voir Agenda).',
      'Compte les KO dans l\'app avec l\'option « Apparition massive » : le taux affiché suit ton compteur.'
    ],
    odds: [
      { label: 'Sauvage, sans rien', cfg: sv({}) },
      { label: 'Apparition massive, 60 KO', cfg: sv({ outbreak: true }), chain: 60 },
      { label: '60 KO + Charme Chroma', cfg: sv({ outbreak: true }, true), chain: 60 },
      { label: '60 KO + Charme + sandwich Brillance Nv. 3', cfg: sv({ outbreak: true, sparkling: 3 }, true), chain: 60 }
    ]
  },
  {
    id: 'masuda', title: 'Méthode Masuda', icon: '🥚', games: ['sv', 'swsh', 'bdsp', 'usum', 'sm', 'oras', 'xy', 'b2w2', 'bw', 'hgss', 'dpp'], methods: ['masuda', 'egg'], recipes: true,
    intro: 'Faire éclore des œufs dont les deux parents viennent de jeux de langues différentes : chaque œuf a plusieurs tirages shiny de plus.',
    needs: [
      'Un parent d\'une autre langue que ton jeu (souvent un Métamorph) : par échange, ou depuis ton propre jeu dans une autre langue via Pokémon HOME.',
      'Le Pokémon voulu (ou un membre de son évolution) comme second parent.'
    ],
    steps: [
      'Dépose les deux parents à la pension (ou, en ÉV, prends-les dans l\'équipe et lance un pique-nique : les œufs arrivent dans le panier).',
      'Récupère les œufs, puis fais-les éclore en marchant ou en roulant.',
      'Le bébé éclos porte ton ID dresseur : il compte comme le tien, même si un parent vient d\'un échange.'
    ],
    tips: [
      'Un Pokémon avec le talent Corps Ardent dans l\'équipe divise par deux les pas nécessaires à l\'éclosion.',
      'En ÉV, un sandwich Aura Œuf fait venir beaucoup plus d\'œufs au pique-nique (voir Recettes, « Sans Épice secrète »).',
      'Le Charme Chroma s\'ajoute aux tirages de la méthode Masuda.'
    ],
    odds: [
      { label: 'Œuf sans Masuda (Gen 6 et +)', cfg: { game: 'sv', method: 'egg', opts: {}, charm: false } },
      { label: 'Masuda (Gen 6 et +)', cfg: { game: 'sv', method: 'masuda', opts: {}, charm: false } },
      { label: 'Masuda + Charme Chroma', cfg: { game: 'sv', method: 'masuda', opts: {}, charm: true } },
      { label: 'Masuda en Gen 4', cfg: { game: 'dpp', method: 'masuda', opts: {}, charm: false } }
    ]
  },
  {
    id: 'radar', title: 'Poké Radar', icon: '📡', games: ['bdsp', 'xy', 'dpp'], methods: ['radar'],
    intro: 'Le Poké Radar fait trembler des touffes d\'herbes hautes. En enchaînant les rencontres de la même espèce, le taux shiny grimpe jusqu\'à une chaîne de 40.',
    needs: ['Le Poké Radar et une zone d\'herbes hautes assez grande.', 'Des Repousse Max, pour ne pas être dérangé par les rencontres normales.'],
    steps: [
      'Active le Poké Radar : jusqu\'à quatre touffes d\'herbe se mettent à trembler.',
      'Entre dans une touffe qui tremble et bats ou capture le Pokémon (ne fuis pas : la chaîne casserait).',
      'Après le combat, entre dans une nouvelle touffe qui tremble. Plus elle est loin de toi, plus la chaîne a de chances de continuer.',
      'Arrivé à 40, ne combats plus : fais 50 pas pour recharger le Radar, relance-le, et n\'entre que dans une touffe qui scintille. C\'est un shiny.'
    ],
    tips: [
      'Chaque touffe a sa propre chance : une fois à 40, compte dans l\'app toutes celles qui tremblent à chaque relance.',
      'Si aucune touffe n\'est bien placée, fais 50 pas et relance le Radar : la chaîne continue.',
      'Au-delà de 40, la chaîne n\'améliore plus le taux.'
    ],
    odds: [
      { label: 'DPPt, chaîne de 40', cfg: { game: 'dpp', method: 'radar', opts: {}, charm: false }, chain: 40 },
      { label: 'DEPS, chaîne de 40', cfg: { game: 'bdsp', method: 'radar', opts: {}, charm: false }, chain: 40 },
      { label: 'X / Y, chaîne de 40', cfg: { game: 'xy', method: 'radar', opts: {}, charm: false }, chain: 40 },
      { label: 'X / Y, chaîne de 40 + Charme', cfg: { game: 'xy', method: 'radar', opts: {}, charm: true }, chain: 40 }
    ]
  },
  {
    id: 'chain-fishing', title: 'Pêche à la chaîne', icon: '🎣', games: ['xy', 'oras'], methods: ['chain_fishing'],
    intro: 'Pêcher au même endroit sans bouger : chaque prise consécutive ajoute 2 tirages shiny, jusqu\'à 20 prises.',
    needs: ['Une canne (la Méga Canne offre plus d\'espèces).', 'En tête d\'équipe, un Pokémon au talent Ventouse ou Glue, pour que ça morde presque à chaque fois.'],
    steps: [
      'Place-toi face à l\'eau et pêche sans changer de case.',
      'Bats ou capture chaque Pokémon, puis repêche aussitôt.',
      'Si rien ne mord, la chaîne casse : recommence.'
    ],
    tips: ['Changer de zone ou de position casse la chaîne.', 'Après 20 prises, le taux n\'augmente plus.'],
    odds: [
      { label: 'Chaîne de 20', cfg: { game: 'xy', method: 'chain_fishing', opts: {}, charm: false }, chain: 20 },
      { label: 'Chaîne de 20 + Charme', cfg: { game: 'xy', method: 'chain_fishing', opts: {}, charm: true }, chain: 20 }
    ]
  },
  {
    id: 'friend-safari', title: 'Safari des Amis', icon: '🌳', games: ['xy'], methods: ['friend_safari'],
    intro: 'Dans le Safari des Amis de X / Y, chaque rencontre a 5 tirages shiny au lieu d\'un.',
    needs: ['Avoir battu la Ligue (le Safari est à Batisques).', 'Des amis enregistrés sur ta 3DS : leurs codes ami déterminent les zones et les Pokémon.'],
    steps: ['Choisis une zone où vit le Pokémon voulu.', 'Rencontre-le encore et encore dans les herbes.'],
    tips: ['L\'ajout d\'amis en ligne n\'est plus possible depuis l\'arrêt des services en ligne de la 3DS (avril 2024).'],
    odds: [
      { label: 'Safari des Amis', cfg: { game: 'xy', method: 'friend_safari', opts: {}, charm: false } },
      { label: 'Safari des Amis + Charme', cfg: { game: 'xy', method: 'friend_safari', opts: {}, charm: true } }
    ]
  },
  {
    id: 'hordes', title: 'Hordes', icon: '🐝', games: ['xy', 'oras'], methods: ['horde'],
    intro: 'Une horde, ce sont 5 Pokémon d\'un coup : chacun a sa propre chance d\'être shiny, donc 5 chances par combat.',
    needs: ['Un Pokémon connaissant Doux Parfum (ou du Miel).', 'Une zone où le Pokémon voulu apparaît en horde.'],
    steps: ['Utilise Doux Parfum dans les herbes ou une grotte : une horde apparaît.', 'Regarde les 5 Pokémon, fuis et recommence. Compte +5 par horde (le compteur le fait tout seul).'],
    tips: ['Garde des Huiles pour restaurer les PP de Doux Parfum.'],
    odds: [{ label: 'Par Pokémon de la horde', cfg: { game: 'xy', method: 'horde', opts: {}, charm: false } }, { label: 'Par Pokémon, avec le Charme', cfg: { game: 'xy', method: 'horde', opts: {}, charm: true } }]
  },
  {
    id: 'dexnav', title: 'Navi-Dex', icon: '🔍', games: ['oras'], methods: ['dexnav'], hunt: { method: 'dexnav', opts: { level: 100 } },
    intro: 'Dans Rubis Oméga / Saphir Alpha, le Navi-Dex révèle des Pokémon cachés. Plus tu en rencontres de la même espèce, meilleures sont les chances.',
    needs: ['Avoir déjà capturé un exemplaire de ce Pokémon.'],
    steps: [
      'Sélectionne le Pokémon dans le Navi-Dex : il apparaît caché dans les herbes, dans l\'eau ou dans une grotte.',
      'Approche-toi très lentement (incline à peine le stick) : s\'il s\'enfuit, la chaîne casse.',
      'Chaque rencontre réussie fait monter la chaîne et le niveau de recherche de l\'espèce.'
    ],
    tips: [
      'Le niveau de recherche compte beaucoup : règle-le dans la chasse, et augmente-le quand il monte.',
      'Les rencontres n° 50 et 100 de la chaîne ont un bonus, déjà compté dans le taux moyen.'
    ],
    odds: [
      { label: 'Niveau de recherche 100', cfg: { game: 'oras', method: 'dexnav', opts: { level: 100 }, charm: false } },
      { label: 'Niveau 100 + Charme', cfg: { game: 'oras', method: 'dexnav', opts: { level: 100 }, charm: true } },
      { label: 'Niveau 999 + Charme', cfg: { game: 'oras', method: 'dexnav', opts: { level: 999 }, charm: true } }
    ]
  },
  {
    id: 'sos', title: 'Appels à l\'aide (SOS)', icon: '📣', games: ['sm', 'usum'], methods: ['sos'],
    intro: 'Dans Soleil / Lune et Ultra-Soleil / Ultra-Lune, un Pokémon sauvage peut appeler un allié. Les tirages shiny augmentent avec le nombre d\'appels consécutifs.',
    needs: [
      'Des Orbes Frousse, vendues en boutique : elles poussent à appeler à l\'aide.',
      'Un Pokémon connaissant Faux-Chage, pour laisser le Pokémon appelant à 1 PV sans le mettre KO.',
      'Des Huiles ou Huiles Max pour les PP : un Pokémon sans PP utiliserait Lutte et pourrait tout casser.'
    ],
    steps: [
      'Commence un combat contre l\'espèce voulue, baisse ses PV avec Faux-Chage et utilise une Orbe Frousse.',
      'Laisse-le appeler, mets KO l\'allié arrivé (jamais le Pokémon qui appelle) et recommence.',
      'Les alliés peuvent être shiny : le bonus augmente au 11e, au 21e et au 31e appel d\'affilée.'
    ],
    tips: ['Ne capture pas et ne mets pas KO le Pokémon qui appelle : la chaîne s\'arrêterait.'],
    odds: [
      { label: 'Chaîne de 31 et plus', cfg: { game: 'usum', method: 'sos', opts: {}, charm: false }, chain: 31 },
      { label: 'Chaîne de 31 et plus + Charme', cfg: { game: 'usum', method: 'sos', opts: {}, charm: true }, chain: 31 }
    ]
  },
  {
    id: 'catch-combo', title: 'Combo Capture', icon: '🎯', games: ['letsgo'], methods: ['catch_combo'],
    intro: 'Dans Let\'s Go, capturer la même espèce à la suite fait monter le combo, et avec lui les chances shiny.',
    needs: ['Beaucoup de Poké Balls.', 'Un Parfum pour un tirage de plus (facultatif).'],
    steps: [
      'Capture le Pokémon voulu encore et encore : chaque capture ajoute 1 au combo.',
      'Fuir face à une autre espèce ne casse pas le combo ; en capturer une autre le casse, tout comme laisser fuir l\'espèce visée.',
      'Les shiny sont visibles directement sur la carte.'
    ],
    tips: ['Le bonus augmente à 11, 21 et 31 captures d\'affilée. Il ne vaut que pour l\'espèce du combo.', 'Au-delà de 31, inutile de capturer : attends le shiny sur place, le combo ne redescend pas.'],
    odds: [
      { label: 'Combo de 31 et plus', cfg: { game: 'letsgo', method: 'catch_combo', opts: {}, charm: false }, chain: 31 },
      { label: 'Combo 31 + Parfum + Charme', cfg: { game: 'letsgo', method: 'catch_combo', opts: { lure: true }, charm: true }, chain: 31 }
    ]
  },
  {
    id: 'dynamax', title: 'Expéditions Dynamax', icon: '🌀', games: ['swsh'], methods: ['dynamax'],
    intro: 'Dans le Grand Antre (Terres Enneigées, Épée / Bouclier), chaque Pokémon d\'une expédition a un taux shiny fixe très élevé, légendaire compris.',
    needs: ['L\'extension Terres Enneigées.', 'Le Charme Chroma, qui triple les chances.'],
    steps: [
      'Lance une expédition et choisis le légendaire visé.',
      'Gagne les combats et capture les quatre Pokémon, légendaire compris.',
      'Les shiny ne se voient qu\'à la fin, sur l\'écran où tu choisis le Pokémon à garder (un seul).',
      'Si le légendaire n\'est pas shiny, ne le prends pas : une fois gardé, il ne revient plus. Prends-en un autre, ou aucun, et recommence.'
    ],
    tips: ['Relancer le jeu pendant une expédition ne change pas le chromatisme.', 'Si tu perds, l\'expédition s\'arrête : prends des Pokémon solides.'],
    odds: [
      { label: 'Sans Charme', cfg: { game: 'swsh', method: 'dynamax', opts: {}, charm: false } },
      { label: 'Avec le Charme Chroma', cfg: { game: 'swsh', method: 'dynamax', opts: {}, charm: true } }
    ]
  },
  {
    id: 'pla', title: 'Légendes Arceus : apparitions massives', icon: '📜', games: ['pla'], methods: ['pla_wild', 'pla_mo', 'pla_mmo'],
    intro: 'Dans Légendes Pokémon : Arceus, la recherche du Pokédex, le Charme Chroma et les apparitions massives se cumulent.',
    needs: [
      'La recherche du Pokémon au niveau 10, puis « parfaite » (toutes les tâches).',
      'Le Charme Chroma : il s\'obtient quand toutes les entrées du Pokédex sont au niveau 10.'
    ],
    steps: [
      'Cherche une apparition massive (ou une Mégapparition après l\'histoire) de l\'espèce voulue.',
      'Capture ou mets KO les Pokémon pour faire arriver les vagues suivantes.',
      'Un son et une étincelle signalent un shiny tout proche.'
    ],
    tips: ['Les apparitions massives donnent beaucoup plus de tirages que les Mégapparitions.', 'L\'espèce d\'une apparition est tirée au hasard : regarde la carte avant de partir, et reviens au village pour en faire apparaître d\'autres.'],
    odds: [
      { label: 'Sauvage, recherche parfaite + Charme', cfg: { game: 'pla', method: 'pla_wild', opts: { research: 3 }, charm: true } },
      { label: 'Mégapparition, recherche parfaite + Charme', cfg: { game: 'pla', method: 'pla_mmo', opts: { research: 3 }, charm: true } },
      { label: 'Apparition massive, recherche parfaite + Charme', cfg: { game: 'pla', method: 'pla_mo', opts: { research: 3 }, charm: true } }
    ]
  },
  {
    id: 'za', title: 'Légendes Z-A : relancer les apparitions', icon: '🧭', games: ['za'], methods: ['za_fasttravel', 'za_bench', 'za_stairs', 'za_wild', 'za_fossil'], hunt: { method: 'za_fasttravel' }, recipes: true,
    intro: 'Dans Légendes Pokémon : Z-A, on fait réapparaître les Pokémon d\'une zone encore et encore. À Illumis, seul le Charme Chroma compte ; dans Extra Illumis (Méga-Dimension), un donut Aura Brillance s\'y ajoute.',
    needs: ['Le Charme Chroma.', 'Pour Extra Illumis : l\'extension Méga-Dimension et un donut Aura Brillance (Extra Baies sucrées, voir Recettes : le résultat est aléatoire).'],
    steps: [
      'Téléportation en boucle : téléporte-toi vers un point à moins de 50 m des apparitions ; chaque voyage relance les Pokémon (le plus rapide).',
      'Banc : s\'asseoir fait passer du jour à la nuit et relance les apparitions dans un rayon de 50 m.',
      'Escalier de la Zone sauvage nº 3 : monter et descendre l\'escalier du pilier relance les apparitions.',
      'Extra Illumis : entre dans une dimension sauvage avec un donut Brillance du type voulu. Au niveau 3, le premier Pokémon de ce type qui y apparaît est forcément shiny : recommence jusqu\'à ce que ce soit le bon.',
      'Dans l\'app, règle le nombre de Pokémon visés par cycle : le taux par cycle en tient compte.'
    ],
    tips: ['Le donut n\'a aucun effet à Illumis : garde-le pour Extra Illumis.', 'Un son signale un shiny tout proche.', 'Le Charme Chroma ne s\'applique pas aux fossiles.'],
    odds: [
      { label: 'Illumis, une apparition', cfg: { game: 'za', method: 'za_wild', opts: {}, charm: false } },
      { label: 'Illumis + Charme Chroma', cfg: { game: 'za', method: 'za_wild', opts: {}, charm: true } },
      { label: 'Extra Illumis + Charme + donut Brillance Nv. 3', cfg: { game: 'za', method: 'za_wild', opts: { sparkling: 3 }, charm: true } }
    ]
  },
  {
    id: 'raids', title: 'Raids', icon: '💎', games: ['sv', 'swsh'], methods: ['raid'],
    intro: 'Les Pokémon de raid ont un taux fixe : le Charme Chroma n\'y change rien.',
    needs: ['Des raids de l\'espèce voulue (certains évènements de raid sont garantis shiny : voir Agenda).'],
    steps: [
      'Rejoins ou lance le raid : un Pokémon shiny apparaît shiny pendant le combat (la Téracristallisation peut le rendre difficile à repérer : regarde bien).',
      'Le statut shiny est fixé dès l\'apparition du cristal de raid : recommencer le même raid ne change rien.'
    ],
    tips: ['Les Pokémon des raids 7★ (Insigne Surpuissant) ne peuvent pas être shiny, sauf évènement annoncé comme tel.'],
    odds: [{ label: 'Raid', cfg: { game: 'sv', method: 'raid', opts: {}, charm: false } }]
  },
  {
    id: 'reset', title: 'Soft Reset et rencontres simples', icon: '🔄', games: ['bdsp', 'swsh', 'usum', 'sm', 'letsgo', 'oras', 'xy', 'b2w2', 'bw', 'hgss', 'dpp', 'rse', 'frlg', 'gsc', 'sv', 'za'], methods: ['reset', 'wild'], hunt: { method: 'reset' },
    intro: 'Pour un Pokémon fixe (légendaire, cadeau, starter) : sauvegarder juste avant, vérifier, et relancer le jeu tant qu\'il n\'est pas shiny.',
    needs: ['Une sauvegarde juste avant la rencontre ou le cadeau.'],
    steps: [
      'Sauvegarde devant le Pokémon (ou avant de recevoir le cadeau, l\'œuf ou le fossile).',
      'Lance la rencontre et regarde s\'il est shiny.',
      'Sinon, relance le jeu sans sauvegarder (sur Switch : touche HOME, puis fermer le logiciel).'
    ],
    tips: [
      'Vérifie sur la fiche du Pokémon qu\'il n\'est pas Shiny Lock dans ce jeu avant de te lancer.',
      'Le Charme Chroma n\'agit ni sur les cadeaux, starters et fossiles, ni sur les rencontres fixes d\'Épée / Bouclier, d\'Écarlate / Violet et de Z-A : l\'app en tient compte.'
    ],
    odds: [
      { label: 'Gen 2 à 5', cfg: { game: 'hgss', method: 'reset', opts: {}, charm: false } },
      { label: 'Gen 6 et +', cfg: { game: 'usum', method: 'reset', opts: {}, charm: false } },
      { label: 'Gen 6 et 7, rencontre fixe avec le Charme', cfg: { game: 'usum', method: 'reset', opts: {}, charm: true } }
    ]
  },
  {
    id: 'wormhole', title: 'Ultra-Brèches', icon: '🕳️', games: ['usum'], methods: ['wormhole'],
    intro: 'Dans Ultra-Soleil / Ultra-Lune, plus tu vas loin dans l\'Ultra-Dimension, plus les Pokémon ordinaires des brèches ont de chances d\'être shiny : c\'est le meilleur taux de toute la série.',
    needs: ['Avoir battu Ultra-Necrozma dans l\'histoire, pour chevaucher Solgaleo ou Lunala dans l\'Ultra-Dimension.', 'De la patience : il faut dépasser 5 000 années-lumière à chaque voyage.'],
    steps: [
      `Choisis la couleur de la brèche selon le Pokémon voulu : ${wormholes}.`,
      'Absorbe un maximum de boules d\'énergie dès le départ (elles se raréfient avec la distance) et évite les obstacles électriques, qui te ralentissent. N\'entre dans aucune brèche avant d\'être assez loin.',
      'Passé 5 000 années-lumière, entre dans une brèche de cette couleur : un motif vif avec deux anneaux est le plus rare et le meilleur, deux anneaux simples viennent ensuite.',
      'Au bout du chemin, affronte le Pokémon : il est déjà shiny ou non. Sinon, repars pour un tour.'
    ],
    tips: [
      'L\'espèce est tirée au hasard parmi les cinq de la couleur.',
      'Au-delà de 5 000 années-lumière, la chance n\'augmente plus.',
      'Les légendaires et les Ultra-Chimères des brèches n\'ont pas ce bonus : sauvegarde devant eux et relance le jeu (Soft Reset).',
      'Le Charme Chroma n\'agit pas ici.',
      'Les commandes par mouvement te gênent ? Dans les bureaux de GAME FREAK, à Ho\'ohale, un employé de la Fondation Æther te fait passer au Pad circulaire.'
    ],
    odds: [
      { label: 'Un anneau, 5 000 années-lumière', cfg: { game: 'usum', method: 'wormhole', opts: { ring: 2, distance: 5000 }, charm: false } },
      { label: 'Deux anneaux, 5 000 années-lumière', cfg: { game: 'usum', method: 'wormhole', opts: { ring: 3, distance: 5000 }, charm: false } },
      { label: 'Deux anneaux et motif vif, 5 000 années-lumière', cfg: { game: 'usum', method: 'wormhole', opts: { ring: 4, distance: 5000 }, charm: false } }
    ]
  },
  {
    id: 'underground', title: 'Grands Souterrains', icon: '⛏️', games: ['bdsp'], methods: ['underground'],
    intro: 'Dans Diamant Étincelant / Perle Scintillante, ramasser des Taupiqueur dans les Grands Souterrains double la chance shiny pendant quelques minutes.',
    needs: ['L\'Explorakit, pour descendre dans les Grands Souterrains.', 'Une grotte où vit le Pokémon voulu (voir « Où le trouver » sur sa fiche).'],
    steps: [
      'Ramasse les Taupiqueur (1 point) et les Triopikeur (3 points) qui sortent du sol dans les galeries.',
      'À 40 points, la chance shiny double pendant 4 minutes : file dans la grotte du Pokémon voulu.',
      'Affronte-le : dans ces jeux, un shiny ne se voit pas avant le combat.',
      'Ressors puis rentre pour faire apparaître d\'autres Pokémon.'
    ],
    tips: [
      'Le chromatisme est tiré quand tu entres dans la grotte : sauvegarder devant un Pokémon ne sert à rien.',
      'Les statues de ta base secrète font venir plus souvent les Pokémon de leur type.',
      'Le Charme Chroma n\'agit pas ici : dans ces jeux, il ne compte que pour les œufs.'
    ],
    odds: [
      { label: 'Sans bonus', cfg: { game: 'bdsp', method: 'underground', opts: {}, charm: false } },
      { label: 'Avec le bonus Taupiqueur', cfg: { game: 'bdsp', method: 'underground', opts: { diglett: true }, charm: false } }
    ]
  },
  {
    id: 'go', title: 'Pokémon GO : évènements et raids', icon: '📱', games: ['pogo'], methods: ['go_standard', 'go_boosted', 'go_cday', 'go_raid'], hunt: { method: 'go_standard' },
    intro: 'Dans Pokémon GO, un shiny ne peut apparaître que si son chromatique est déjà sorti dans le jeu. Le bon moment compte plus que le nombre de rencontres.',
    needs: ['Un Pokémon dont le shiny est sorti dans GO.'],
    steps: [
      'Profite des Journées Communauté : le Pokémon vedette a, de loin, le meilleur taux.',
      'Pour un légendaire, enchaîne les raids pendant sa période.',
      'Le reste du temps, préfère les œufs et les raids : ils donnent plus de shiny que les rencontres sauvages.'
    ],
    tips: ['Ces taux ne sont pas publiés : ce sont des estimations de la communauté, qui changent parfois d\'une saison à l\'autre.', 'Un Pokémon venu de GO ne compte pas dans ton living dex.'],
    odds: [
      { label: 'Rencontre sauvage', cfg: { game: 'pogo', method: 'go_standard', opts: {}, charm: false } },
      { label: 'Taux boosté (œufs, raids, évènements)', cfg: { game: 'pogo', method: 'go_boosted', opts: {}, charm: false } },
      { label: 'Raid légendaire', cfg: { game: 'pogo', method: 'go_raid', opts: {}, charm: false } },
      { label: 'Journée Communauté', cfg: { game: 'pogo', method: 'go_cday', opts: {}, charm: false } }
    ]
  }
];

/** Tutos, avec les espaces insécables du français. @type {Guide[]} */
export const GUIDES = LIST.map(g => ({
  ...g, title: frSpaces(g.title), intro: frSpaces(g.intro), needs: g.needs.map(frSpaces), steps: g.steps.map(frSpaces), tips: g.tips.map(frSpaces),
  odds: g.odds.map(o => ({ ...o, label: frSpaces(o.label) }))
}));

export const GUIDE_BY_ID = Object.fromEntries(GUIDES.map(g => [g.id, g]));

/**
 * Tuto d'une méthode de l'app (lien depuis une chasse).
 * @param {string} methodId
 * @returns {Guide | undefined}
 */
export const guideForMethod = methodId => GUIDES.find(g => g.methods.includes(methodId));
