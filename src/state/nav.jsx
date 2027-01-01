import { createContext, useContext } from 'react';

// Actions de navigation globales : ouvrir la fiche d'un Pokémon, lancer une chasse, montrer un onglet.
// `goTo` ferme tout ce qui est ouvert par-dessus (fiche, Banque, assistant…) et montre l'onglet depuis le haut.
// `openNewHunt(clé, réglages, clé voulue)` : la dernière, quand on chasse une pré-évolution (Pikachu, pour avoir Raichu).
export const NavContext = createContext({
  goTo: () => {},
  openPokemon: () => {},
  openNewHunt: () => {},
  openAssistant: () => {},
  openBankPlan: () => {},
  openTonight: () => {}
});

export const useNav = () => useContext(NavContext);
