/*

================================================================================

CATALOGUE EXHAUSTIF DES COMBINAISONS — CLASSE GAudios

================================================================================

Architecture :

- 8 Modes principaux :

  1. jouerSuperposition(sonOuPool, cond, ...options)

  2. jouerRelancer(sonOuPool, cond, ...options)

  3. jouerBoucleAttente(sonOuPool, cond, ...options)

  4. gererBoucleContinue(son, cond, ...options)

  5. jouerAntiSpam(sonOuPool, cond, delaiMs, ...options)

  6. jouerVarie(sonOuPool, cond, minRate, maxRate, ...options)

  7. gererPause(sonOuPool, enPause)

  8. couper(sonOuPool, cond, fonduFin, dureeFonduFin)



- Ordre des 12 options positionnelles combinables :

  Opt 1  : Volume          -> true, volume

  Opt 2  : Stéréo X        -> true, x, [ecouteurX], [largeurZone]

  Opt 3  : Stéréo XY       -> true, x, y, [ecouteurX], [ecouteurY], [distMin], [distMax]

  Opt 4  : Fondu début     -> true, [dureeFonduDebut]

  Opt 5  : Fondu fin       -> true, [dureeFonduFin]

  Opt 6  : Jump            -> true, debutSec, [dureeSec]

  Opt 7  : Synchro vitesse -> true, [vitesseMin], [vitesseMax]

  Opt 8  : Max instances   -> true, [maxInstances]

  Opt 9  : Combo pitch     -> true, [pasPitch], [pitchMax], [delaiResetCombo]

  Opt 10 : Ducking         -> true, sonFond, [volFondReduit], [volFondNormal]

  Opt 11 : Crossfade       -> true, sonSortant, [dureeCrossfade]

  Opt 12 : Inversé         -> true



Note d'exclusion : Opt 2 (Stéréo X) et Opt 3 (Stéréo XY) sont mutuellement exclusifs

(si Opt 3 est activé, il remplace Opt 2).

Total mathématique par mode principal :

- 0 option : 1

- 1 option : 12

- 2 options : 65

- 3 options : 210

- 4 options : 462

- 5 options : 714

- 6 options : 798

- 7 options : 642

- 8 options : 375

- 9 options : 155

- 10 options : 43

- 11 options : 7

= 3 484 masques distincts par mode (soit 1 152 avec 0/X/XY).

================================================================================





================================================================================

PARTIE A : RÉGLAGES GLOBAUX & MODES SANS OPTIONS COMPLEXES (7 & 8)

================================================================================

gAudios.setVolumeGlobal(0.75);

gAudios.setMuet(true);

gAudios.setMuet(false);



gAudios.gererPause(son, enPause);

gAudios.gererPause([son1, son2, son3], enPause);



gAudios.couper(son, cond);

gAudios.couper([son1, son2, son3], cond);

gAudios.couper(son, cond, true, 0.5);

gAudios.couper([son1, son2, son3], cond, true, 1.2);





================================================================================

PARTIE B : NIVEAU 0 — AUCUNE OPTION (TOUS LES MODES, SON UNIQUE & POOL)

================================================================================

gAudios.jouerSuperposition(son, cond);

gAudios.jouerSuperposition([son1, son2], cond);



gAudios.jouerRelancer(son, cond);

gAudios.jouerRelancer([son1, son2], cond);



gAudios.jouerBoucleAttente(son, cond);

gAudios.jouerBoucleAttente([son1, son2], cond);



gAudios.gererBoucleContinue(son, cond);



gAudios.jouerAntiSpam(son, cond, 80);

gAudios.jouerAntiSpam([son1, son2], cond, 80);



gAudios.jouerVarie(son, cond, 0.9, 1.1);

gAudios.jouerVarie([son1, son2], cond, 0.9, 1.1);





================================================================================

PARTIE C : NIVEAU 1 — CHACUNE DES 12 OPTIONS SEULE SUR TOUS LES MODES (72 APPELS)

================================================================================



--- OPT 1 : Volume ---

gAudios.jouerSuperposition(son, cond, true, 0.7);

gAudios.jouerRelancer(son, cond, true, 0.7);

gAudios.jouerBoucleAttente(son, cond, true, 0.7);

gAudios.gererBoucleContinue(son, cond, true, 0.7);

gAudios.jouerAntiSpam(son, cond, 80, true, 0.7);

gAudios.jouerVarie(son, cond, 0.9, 1.1, true, 0.7);



--- OPT 2 : Stéréo X ---

gAudios.jouerSuperposition(son, cond, false, true, x);

gAudios.jouerRelancer(son, cond, false, true, x);

gAudios.jouerBoucleAttente(son, cond, false, true, x);

gAudios.gererBoucleContinue(son, cond, false, true, x);

gAudios.jouerAntiSpam(son, cond, 80, false, true, x);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, true, x);



--- OPT 3 : Stéréo XY ---

gAudios.jouerSuperposition(son, cond, false, false, true, x, y);

gAudios.jouerRelancer(son, cond, false, false, true, x, y);

gAudios.jouerBoucleAttente(son, cond, false, false, true, x, y);

gAudios.gererBoucleContinue(son, cond, false, false, true, x, y);

gAudios.jouerAntiSpam(son, cond, 80, false, false, true, x, y);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, true, x, y);



--- OPT 4 : Fondu début ---

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5);

gAudios.jouerRelancer(son, cond, false, false, false, true, 0.5);

gAudios.jouerBoucleAttente(son, cond, false, false, false, true, 0.5);

gAudios.gererBoucleContinue(son, cond, false, false, false, true, 0.5);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, true, 0.5);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, true, 0.5);



--- OPT 5 : Fondu fin ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5);

gAudios.jouerRelancer(son, cond, false, false, false, false, true, 0.5);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, true, 0.5);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, true, 0.5);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, true, 0.5);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, true, 0.5);



--- OPT 6 : Jump ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, true, 1.0, 2.0);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, true, 1.0, 2.0);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, true, 1.0, 2.0);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, true, 1.0, 2.0);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, true, 1.0, 2.0);



--- OPT 7 : Synchro vitesse ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, true);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, true);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, true);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, true);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, true);



--- OPT 8 : Max instances ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, false, true, 3);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, false, true, 3);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, false, true, 3);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, false, true, 3);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, false, true, 3);



--- OPT 9 : Combo pitch ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);



--- OPT 10 : Ducking ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);



--- OPT 11 : Crossfade ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);



--- OPT 12 : Lecture inversée ---

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, false, false, true);

gAudios.jouerRelancer(son, cond, false, false, false, false, false, false, false, false, false, false, false, true);

gAudios.jouerBoucleAttente(son, cond, false, false, false, false, false, false, false, false, false, false, false, true);

gAudios.gererBoucleContinue(son, cond, false, false, false, false, false, false, false, false, false, false, false, true);

gAudios.jouerAntiSpam(son, cond, 80, false, false, false, false, false, false, false, false, false, false, false, true);

gAudios.jouerVarie(son, cond, 0.9, 1.1, false, false, false, false, false, false, false, false, false, false, false, true);





================================================================================

PARTIE D : NIVEAU 2 — LES 65 PAIRES EXACTES DE 2 OPTIONS COMBINÉES

(Remplaçables par jouerRelancer, jouerBoucleAttente, gererBoucleContinue,

 jouerAntiSpam(..., 80, ...) ou jouerVarie(..., 0.9, 1.1, ...) et avec [s1, s2])

================================================================================

// [1 + 2]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x);

// [1 + 3]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y);

// [1 + 4]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5);

// [1 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5);

// [1 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0);

// [1 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true);

// [1 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, true, 3);

// [1 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

// [1 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, false, false, true);



// [2 + 4]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5);

// [2 + 5]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5);

// [2 + 6]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0);

// [2 + 7]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true);

// [2 + 8]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, true, 3);

// [2 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

// [2 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [2 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [2 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, false, false, true);



// [3 + 4]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5);

// [3 + 5]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5);

// [3 + 6]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0);

// [3 + 7]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true);

// [3 + 8]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, true, 3);

// [3 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, true, 0.06, 1.6, 1200);

// [3 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [3 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [3 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, false, false, true);



// [4 + 5]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5);

// [4 + 6]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0);

// [4 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true);

// [4 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, true, 3);

// [4 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200);

// [4 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [4 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [4 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, false, false, true);



// [5 + 6]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0);

// [5 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true);

// [5 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, true, 3);

// [5 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200);

// [5 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [5 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5);

// [5 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, false, false, true);



// [6 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true);

// [6 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, true, 3);

// [6 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [6 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [6 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [6 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, false, false, true);



// [7 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 3);

// [7 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, true, 0.06, 1.6, 1200);

// [7 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [7 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, false, true, musiqueOld, 1.5);

// [7 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, false, false, true);



// [8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200);

// [8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, false, false, true);



// [9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, false, true);



// [10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);



// [11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5, true);





================================================================================

PARTIE E : NIVEAU 3 — TOUS LES 210 TRIPLETS EXACTS DE 3 OPTIONS COMBINÉES

================================================================================



--- E1. Triplets avec [1 + 2] (Volume + Stéréo X + 3e option) ---

// [1 + 2 + 4]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, true, 0.5);

// [1 + 2 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, true, 0.5);

// [1 + 2 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, true, 1.0, 2.0);

// [1 + 2 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, true);

// [1 + 2 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, false, true, 3);

// [1 + 2 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200);

// [1 + 2 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 2 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 2 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, true, x, false, false, false, false, false, false, false, false, false, true);



--- E2. Triplets avec [1 + 3] (Volume + Stéréo XY + 3e option) ---

// [1 + 3 + 4]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, true, 0.5);

// [1 + 3 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, true, 0.5);

// [1 + 3 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, true, 1.0, 2.0);

// [1 + 3 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, true);

// [1 + 3 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, false, true, 3);

// [1 + 3 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, false, false, true, 0.06, 1.6, 1200);

// [1 + 3 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 3 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, true, x, y, false, false, false, false, false, false, false, false, true);



--- E3. Triplets avec [1 + 4] à [1 + 11] ---

// [1 + 4 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, true, 0.5);

// [1 + 4 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, true, 1.0, 2.0);

// [1 + 4 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, true);

// [1 + 4 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, false, true, 3);

// [1 + 4 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200);

// [1 + 4 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 4 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 4 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 0.5, false, false, false, false, false, false, false, true);

// [1 + 5 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, true, 1.0, 2.0);

// [1 + 5 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, true);

// [1 + 5 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, false, true, 3);

// [1 + 5 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200);

// [1 + 5 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 5 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 5 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, true, 0.5, false, false, false, false, false, false, true);

// [1 + 6 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, true);

// [1 + 6 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, false, true, 3);

// [1 + 6 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [1 + 6 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 6 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 6 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, true, 1.0, 2.0, false, false, false, false, false, true);

// [1 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true, true, 3);

// [1 + 7 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true, false, true, 0.06, 1.6, 1200);

// [1 + 7 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 7 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true, false, false, false, true, musiqueOld, 1.5);

// [1 + 7 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, true, false, false, false, false, true);

// [1 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200);

// [1 + 8 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [1 + 8 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [1 + 8 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, true, 3, false, false, false, true);

// [1 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 9 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [1 + 9 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [1 + 10 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [1 + 10 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [1 + 11 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5, true);



--- E4. Triplets avec [2 + 4] à [2 + 11] (Stéréo X sans Volume) ---

// [2 + 4 + 5]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, true, 0.5);

// [2 + 4 + 6]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, true, 1.0, 2.0);

// [2 + 4 + 7]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, true);

// [2 + 4 + 8]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, false, true, 3);

// [2 + 4 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200);

// [2 + 4 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [2 + 4 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [2 + 4 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, true, 0.5, false, false, false, false, false, false, false, true);

// [2 + 5 + 6]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, true, 1.0, 2.0);

// [2 + 5 + 7]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, true);

// [2 + 5 + 8]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, false, true, 3);

// [2 + 5 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200);

// [2 + 5 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [2 + 5 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5);

// [2 + 5 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, true, 0.5, false, false, false, false, false, false, true);

// [2 + 6 + 7]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, true);

// [2 + 6 + 8]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, false, true, 3);

// [2 + 6 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [2 + 6 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [2 + 6 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [2 + 6 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, true, 1.0, 2.0, false, false, false, false, false, true);

// [2 + 7 + 8]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true, true, 3);

// [2 + 7 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true, false, true, 0.06, 1.6, 1200);

// [2 + 7 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [2 + 7 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true, false, false, false, true, musiqueOld, 1.5);

// [2 + 7 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, true, false, false, false, false, true);

// [2 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200);

// [2 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [2 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [2 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, true, 3, false, false, false, true);

// [2 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [2 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [2 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [2 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [2 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [2 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, true, x, false, false, false, false, false, false, false, false, true, musiqueOld, 1.5, true);



--- E5. Triplets avec [3 + 4] à [3 + 11] (Stéréo XY sans Volume) ---

// [3 + 4 + 5]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, true, 0.5);

// [3 + 4 + 6]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, true, 1.0, 2.0);

// [3 + 4 + 7]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, true);

// [3 + 4 + 8]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, false, true, 3);

// [3 + 4 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200);

// [3 + 4 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [3 + 4 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, false, false, false, false, true, musiqueOld, 1.5);

// [3 + 4 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, true, 0.5, false, false, false, false, false, false, false, true);

// [3 + 5 + 6]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, true, 1.0, 2.0);

// [3 + 5 + 7]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, true);

// [3 + 5 + 8]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, false, true, 3);

// [3 + 5 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200);

// [3 + 5 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [3 + 5 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5);

// [3 + 5 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, true, 0.5, false, false, false, false, false, false, true);

// [3 + 6 + 7]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, true);

// [3 + 6 + 8]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, false, true, 3);

// [3 + 6 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [3 + 6 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [3 + 6 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [3 + 6 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, true, 1.0, 2.0, false, false, false, false, false, true);

// [3 + 7 + 8]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true, true, 3);

// [3 + 7 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true, false, true, 0.06, 1.6, 1200);

// [3 + 7 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [3 + 7 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true, false, false, false, true, musiqueOld, 1.5);

// [3 + 7 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, true, false, false, false, false, true);

// [3 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, true, 3, true, 0.06, 1.6, 1200);

// [3 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [3 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [3 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, true, 3, false, false, false, true);

// [3 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [3 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [3 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [3 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [3 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [3 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, true, x, y, false, false, false, false, false, false, false, true, musiqueOld, 1.5, true);



--- E6. Triplets parmi les options 4 à 12 (84 combinaisons restantes) ---

// [4 + 5 + 6]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, true, 1.0, 2.0);

// [4 + 5 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, true);

// [4 + 5 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, false, true, 3);

// [4 + 5 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, false, false, true, 0.06, 1.6, 1200);

// [4 + 5 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8);

// [4 + 5 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5);

// [4 + 5 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, true, 0.5, false, false, false, false, false, false, true);

// [4 + 6 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, true);

// [4 + 6 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, false, true, 3);

// [4 + 6 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [4 + 6 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [4 + 6 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [4 + 6 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, true, 1.0, 2.0, false, false, false, false, false, true);

// [4 + 7 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true, true, 3);

// [4 + 7 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true, false, true, 0.06, 1.6, 1200);

// [4 + 7 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [4 + 7 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true, false, false, false, true, musiqueOld, 1.5);

// [4 + 7 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, true, false, false, false, false, true);

// [4 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, true, 3, true, 0.06, 1.6, 1200);

// [4 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [4 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [4 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, true, 3, false, false, false, true);

// [4 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [4 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [4 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [4 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [4 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [4 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.5, false, false, false, false, false, false, true, musiqueOld, 1.5, true);



// [5 + 6 + 7]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, true);

// [5 + 6 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, false, true, 3);

// [5 + 6 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200);

// [5 + 6 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8);

// [5 + 6 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5);

// [5 + 6 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, true, 1.0, 2.0, false, false, false, false, false, true);

// [5 + 7 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true, true, 3);

// [5 + 7 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true, false, true, 0.06, 1.6, 1200);

// [5 + 7 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [5 + 7 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true, false, false, false, true, musiqueOld, 1.5);

// [5 + 7 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, true, false, false, false, false, true);

// [5 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, true, 3, true, 0.06, 1.6, 1200);

// [5 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [5 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, true, 3, false, false, true, musiqueOld, 1.5);

// [5 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, true, 3, false, false, false, true);

// [5 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [5 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [5 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [5 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [5 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [5 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, true, 0.5, false, false, false, false, false, true, musiqueOld, 1.5, true);



// [6 + 7 + 8]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true, true, 3);

// [6 + 7 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true, false, true, 0.06, 1.6, 1200);

// [6 + 7 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true, false, false, true, musiqueFond, 0.2, 0.8);

// [6 + 7 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true, false, false, false, true, musiqueOld, 1.5);

// [6 + 7 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, true, false, false, false, false, true);

// [6 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, true, 3, true, 0.06, 1.6, 1200);

// [6 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [6 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, true, 3, false, false, true, musiqueOld, 1.5);

// [6 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, true, 3, false, false, false, true);

// [6 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [6 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [6 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, true, 0.06, 1.6, 1200, false, false, true);

// [6 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [6 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [6 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, true, 1.0, 2.0, false, false, false, false, true, musiqueOld, 1.5, true);



// [7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 3, true, 0.06, 1.6, 1200);

// [7 + 8 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [7 + 8 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 3, false, false, true, musiqueOld, 1.5);

// [7 + 8 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 3, false, false, false, true);

// [7 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [7 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [7 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, true, 0.06, 1.6, 1200, false, false, true);

// [7 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [7 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [7 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, false, false, false, true, musiqueOld, 1.5, true);



// [8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [8 + 9 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5);

// [8 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, true, 0.06, 1.6, 1200, false, false, true);

// [8 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [8 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, true, musiqueFond, 0.2, 0.8, false, true);

// [8 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, true, 3, false, false, true, musiqueOld, 1.5, true);



// [9 + 10 + 11]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5);

// [9 + 10 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8, false, true);

// [9 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, true, 0.06, 1.6, 1200, false, true, musiqueOld, 1.5, true);



// [10 + 11 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5, true);





================================================================================

PARTIE F : NIVEAUX 4 À 11 — COMBINAISONS DE 4 À 11 OPTIONS SIMULTANÉES

================================================================================



--- NIVEAU 4 : 4 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, true, 0.3, true, 0.4);

// [1 + 2 + 6 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, true, 0.5, 1.5, true);

// [1 + 2 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, true, true, 4);

// [1 + 2 + 7 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, true, false, true, 0.05, 1.5, 1000);

// [1 + 2 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, false, true, 4, true, 0.05, 1.5, 1000);

// [1 + 2 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, false, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 2 + 10 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, false, false, false, true, musiqueFond, 0.2, 0.8, false, true);

// [1 + 3 + 4 + 5]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, true, 0.3, true, 0.4);

// [1 + 3 + 5 + 10]

gAudios.jouerSuperposition(son, cond, true, 1.0, false, true, x, y, false, true, 0.6, false, false, false, false, true, musiqueFond, 0.15, 0.8);

// [1 + 3 + 6 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, true, 0.4, 1.2, true);

// [1 + 3 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, false, true, true, 4);

// [1 + 3 + 7 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, false, true, false, true, 0.05, 1.5, 1000);

// [1 + 3 + 7 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, false, false, true, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, false, false, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 8 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, false, false, true, 3, false, false, false, true);

// [1 + 4 + 5 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, true, 0.3, true, 0.3, true, 1.0, 2.5);

// [1 + 4 + 5 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, false, true, 0.2, true, 0.4, false, false, false, false, true, musiqueFond, 0.15, 0.8);

// [1 + 4 + 5 + 11]

gAudios.jouerSuperposition(son, cond, true, 0.7, false, false, true, 1.2, true, 1.2, false, false, false, false, false, true, musiqueOld, 1.5);

// [1 + 4 + 5 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, true, 0.3, true, 0.4, false, false, false, false, false, false, true);

// [1 + 6 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, false, false, true, 0.3, 1.0, true, true, 4);

// [1 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, false, false, false, true, true, 5, true, 0.05, 1.5, 1000);

// [1 + 7 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, false, false, false, false, true, false, true, 0.08, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, false, false, false, false, false, true, 4, true, 0.08, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [4 + 5 + 6 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.2, true, 0.3, true, 0.4, 2.5, false, false, false, true, musiqueFond, 0.15, 0.8);

// [4 + 5 + 6 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, true, 0.2, true, 0.3, true, 0.0, 2.0, false, false, false, false, false, true);

// [7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 4, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [7 + 8 + 9 + 12]

gAudios.jouerSuperposition(son, cond, false, false, false, false, false, false, true, true, 4, true, 0.06, 1.6, 1200, false, false, true);



--- NIVEAU 5 : 5 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, true, 0.2, true, 0.3, true, 0.5, 2.0);

// [1 + 2 + 6 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, true, 0.2, 0.8, true, true, 4);

// [1 + 2 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, false, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 2 + 7 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, true, x, false, false, false, false, true, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 4 + 5 + 6]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, true, 0.2, true, 0.3, true, 0.5, 2.0);

// [1 + 3 + 4 + 5 + 10]

gAudios.jouerSuperposition(son, cond, true, 1.0, false, true, x, y, true, 0.2, true, 0.5, false, false, false, false, true, musiqueFond, 0.15, 0.8);

// [1 + 3 + 6 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, true, 0.2, 0.8, true, true, 4);

// [1 + 3 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, false, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 7 + 8 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, false, false, true, true, 3, false, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 7 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, false, false, true, false, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 4 + 5 + 6 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, false, true, 0.2, true, 0.4, true, 0.5, 2.5, false, false, false, true, musiqueFond, 0.15, 0.8);

// [1 + 4 + 5 + 6 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, true, 0.2, true, 0.4, true, 0.0, 2.0, false, false, false, false, false, true);

// [1 + 6 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, false, false, true, 0.2, 0.8, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, false, false, false, false, true, true, 4, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 7 + 8 + 9 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, false, false, false, true, true, 4, true, 0.06, 1.6, 1200, false, false, true);



--- NIVEAU 6 : 6 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6 + 7]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, true, 0.2, true, 0.3, true, 0.5, 2.0, true);

// [1 + 2 + 6 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, false, false, true, 0.1, 0.7, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 4 + 5 + 6 + 10]

gAudios.jouerSuperposition(son, cond, true, 1.0, false, true, x, y, true, 0.2, true, 0.5, true, 0.4, 2.5, false, false, false, true, musiqueFond, 0.15, 0.8);

// [1 + 3 + 6 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, false, false, true, 0.1, 0.7, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, false, false, true, true, 4, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);

// [1 + 4 + 5 + 6 + 7 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, false, true, 0.2, true, 0.3, true, 0.0, 2.0, true, false, false, false, false, true);



--- NIVEAU 7 : 7 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6 + 7 + 8]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, true, 0.2, true, 0.3, true, 0.2, 1.2, true, true, 4);

// [1 + 3 + 4 + 5 + 6 + 7 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, true, 0.2, true, 0.4, true, 0.5, 2.5, true, false, false, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 6 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, false, true, 0.1, 0.8, true, true, 4, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);



--- NIVEAU 8 : 8 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, true, x, false, true, 0.1, true, 0.2, true, 0.1, 0.8, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 4 + 5 + 6 + 7 + 8 + 9]

gAudios.jouerSuperposition(son, cond, true, 0.8, false, true, x, y, true, 0.1, true, 0.2, true, 0.1, 0.8, true, true, 4, true, 0.05, 1.5, 1000);

// [1 + 3 + 5 + 6 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, false, true, 0.2, true, 0.1, 1.0, true, true, 4, true, 0.06, 1.6, 1200, true, musiqueFond, 0.2, 0.8);



--- NIVEAU 9 : 9 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, true, x, false, true, 0.1, true, 0.2, true, 0.1, 1.0, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8);

// [1 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, true, 0.1, true, 0.2, true, 0.1, 1.0, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8);



--- NIVEAU 10 : 10 OPTIONS SIMULTANÉES ---

// [1 + 2 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.9, true, x, false, true, 0.1, true, 0.2, true, 0.1, 1.0, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8, false, true);

// [1 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, true, 0.1, true, 0.2, true, 0.1, 1.0, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8, false, true);



--- NIVEAU 11 : MAXIMUM THÉORIQUE (11 OPTIONS SIMULTANÉES) ---

// Avec Stéréo X : [1 + 2 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.9, true, x, false, true, 0.2, true, 0.3, true, 0.1, 1.5, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5, true);



// Avec Stéréo XY : [1 + 3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12]

gAudios.jouerSuperposition(son, cond, true, 0.9, false, true, x, y, true, 0.2, true, 0.3, true, 0.1, 1.5, true, true, 4, true, 0.05, 1.5, 1000, true, musiqueFond, 0.2, 0.8, true, musiqueOld, 1.5, true);





================================================================================

PARTIE G : PATRONS D'APPEL POUR LES 5 AUTRES MODES PRINCIPAUX

(Copiez simplement les arguments "...options" de n'importe quelle ligne

 des Parties C, D, E ou F à la place de "...options" ci-dessous)

================================================================================

// Mode 2 — Relancement ciblé :

gAudios.jouerRelancer(son, cond, ...options);

gAudios.jouerRelancer([son1, son2], cond, ...options);



// Mode 3 — Boucle avec attente de fin :

gAudios.jouerBoucleAttente(son, cond, ...options);

gAudios.jouerBoucleAttente([son1, son2], cond, ...options);



// Mode 4 — Boucle continue sans micro-coupure :

gAudios.gererBoucleContinue(son, cond, ...options);



// Mode 5 — Anti-spam (délai minimum en ms) :

gAudios.jouerAntiSpam(son, cond, delaiMs, ...options);

gAudios.jouerAntiSpam([son1, son2], cond, delaiMs, ...options);



// Mode 6 — Variation naturelle de pitch (minRate à maxRate) :

gAudios.jouerVarie(son, cond, minRate, maxRate, ...options);

gAudios.jouerVarie([son1, son2], cond, minRate, maxRate, ...options);

*/










// Gère la lecture des sons et musiques du jeu avec options positionnelles combinables
// Instanciée dans sketch.js (setup()) sous le nom : gAudios = new GAudios();
class GAudios {
    constructor() {
        this.volumeGlobal = 1;
        this.muet = false;
    }

    // ============================================================
    // RÉGLAGES GLOBAUX
    // ============================================================

    setVolumeGlobal(volume) {
        this.volumeGlobal = constrain(volume, 0, 1);
    }

    setMuet(etat) {
        this.muet = Boolean(etat);
    }

    // ============================================================
    // DÉCODEUR D'OPTIONS POSITIONNELLES
    // ============================================================

    _decoderOptions(args) {
        if (args.length === 1 && typeof args[0] === "object" && args[0] !== null && !Array.isArray(args[0])) {
            return args[0];
        }

        let opts = {};
        let i = 0;

        const lireParams = (nbMax) => {
            let vals = [];
            for (let p = 0; p < nbMax && i < args.length; p++) {
                let val = args[i];
                if (typeof val === "boolean") break;

                if (val === undefined || val === null) {
                    let autreParamDansOption = false;
                    for (let k = 1; k < nbMax - p && i + k < args.length; k++) {
                        if (typeof args[i + k] === "boolean") break;
                        if (args[i + k] !== undefined && args[i + k] !== null) {
                            autreParamDansOption = true;
                            break;
                        }
                    }
                    if (!autreParamDansOption) break;
                }

                vals.push(val);
                i++;
            }
            return vals;
        };

        const lireActivation = () => {
            if (i >= args.length) return false;
            let actif = Boolean(args[i]);
            i++;
            return actif;
        };

        // 1. Volume
        if (lireActivation()) {
            let [volume] = lireParams(1);
            if (volume !== undefined) opts.volume = volume;
        }

        // 2. Spatialisation stéréo X
        if (lireActivation()) {
            opts.stereoX = true;
            let [x, ecouteurX, largeurZone] = lireParams(3);
            if (x !== undefined) opts.x = x;
            if (ecouteurX !== undefined) opts.ecouteurX = ecouteurX;
            if (largeurZone !== undefined) opts.largeurZone = largeurZone;
        }

        // 3. Spatialisation stéréo XY
        if (lireActivation()) {
            opts.stereoXY = true;
            let [x, y, ecouteurX, ecouteurY, distMin, distMax] = lireParams(6);
            if (x !== undefined) opts.x = x;
            if (y !== undefined) opts.y = y;
            if (ecouteurX !== undefined) opts.ecouteurX = ecouteurX;
            if (ecouteurY !== undefined) opts.ecouteurY = ecouteurY;
            if (distMin !== undefined) opts.distMin = distMin;
            if (distMax !== undefined) opts.distMax = distMax;
        }

        // 4. Fondu au début
        if (lireActivation()) {
            opts.fonduDebut = true;
            let [dureeFonduDebut] = lireParams(1);
            if (dureeFonduDebut !== undefined) opts.dureeFonduDebut = dureeFonduDebut;
        }

        // 5. Fondu à la fin
        if (lireActivation()) {
            opts.fonduFin = true;
            let [dureeFonduFin] = lireParams(1);
            if (dureeFonduFin !== undefined) opts.dureeFonduFin = dureeFonduFin;
        }

        // 6. Repère temporel (jump)
        if (lireActivation()) {
            opts.jump = true;
            let [debutSec, dureeSec] = lireParams(2);
            if (debutSec !== undefined) opts.debutSec = debutSec;
            if (dureeSec !== undefined) opts.dureeSec = dureeSec;
        }

        // 7. Synchronisation avec la vitesse du jeu (vitJeu)
        if (lireActivation()) {
            opts.synchroVitesse = true;
            let [vitesseMin, vitesseMax] = lireParams(2);
            if (vitesseMin !== undefined) opts.vitesseMin = vitesseMin;
            if (vitesseMax !== undefined) opts.vitesseMax = vitesseMax;
        }

        // 8. Polyphonie limitée (maxInstances)
        if (lireActivation()) {
            let [maxInstances] = lireParams(1);
            opts.maxInstances = maxInstances !== undefined ? maxInstances : 3;
        }

        // 9. Escalade de combo
        if (lireActivation()) {
            opts.combo = true;
            let [pasPitch, pitchMax, delaiResetCombo] = lireParams(3);
            if (pasPitch !== undefined) opts.pasPitch = pasPitch;
            if (pitchMax !== undefined) opts.pitchMax = pitchMax;
            if (delaiResetCombo !== undefined) opts.delaiResetCombo = delaiResetCombo;
        }

        // 10. Ducking (priorité sonore)
        if (lireActivation()) {
            opts.ducking = true;
            let [sonFond, volumeFondReduit, volumeFondNormal] = lireParams(3);
            if (sonFond !== undefined) opts.sonFond = sonFond;
            if (volumeFondReduit !== undefined) opts.volumeFondReduit = volumeFondReduit;
            if (volumeFondNormal !== undefined) opts.volumeFondNormal = volumeFondNormal;
        }

        // 11. Crossfade (fondu enchaîné)
        if (lireActivation()) {
            let [sonSortant, dureeCrossfade] = lireParams(2);
            if (sonSortant !== undefined) opts.crossfadeAvec = sonSortant;
            if (dureeCrossfade !== undefined) opts.dureeCrossfade = dureeCrossfade;
        }

        // 12. Lecture inversée
        if (lireActivation()) {
            opts.inverse = true;
        }

        return opts;
    }

    // ============================================================
    // MÉTHODES INTERNES DE LECTURE
    // ============================================================

    _selectionnerSon(sonOuPool) {
        if (!sonOuPool) return null;

        if (Array.isArray(sonOuPool)) {
            if (sonOuPool.length === 0) return null;
            if (sonOuPool.length === 1) return sonOuPool[0];

            let index = floor(random(sonOuPool.length));
            if (index === sonOuPool._dernierIndex) {
                index = (index + 1) % sonOuPool.length;
            }
            sonOuPool._dernierIndex = index;
            return sonOuPool[index];
        }

        return sonOuPool;
    }

    _autoriseMaxInstances(sonOuPool, options = {}) {
        if (!options.maxInstances || options.maxInstances <= 0) return true;

        let maintenant = millis();
        sonOuPool._finsLecture = (sonOuPool._finsLecture || []).filter(fin => fin > maintenant);
        return sonOuPool._finsLecture.length < options.maxInstances;
    }

    _enregistrerInstance(sonOuPool, dureeSec, options = {}) {
        if (!options.maxInstances || options.maxInstances <= 0) return;

        if (!sonOuPool._finsLecture) sonOuPool._finsLecture = [];
        sonOuPool._finsLecture.push(millis() + max(0.05, dureeSec) * 1000);
    }

    _appliquerInversion(son, inverse = false) {
        if (!son) return;
        let doitEtreInverse = Boolean(inverse);
        let estActuellementInverse = Boolean(son._estInverse);

        if (doitEtreInverse !== estActuellementInverse) {
            son.reverseBuffer();
            son._estInverse = doitEtreInverse;
        }
    }

    _calculerMultiplicateurCombo(sonOuPool, options = {}) {
        if (!options.combo) return 1;

        let pasPitch = options.pasPitch ?? 0.06;
        let pitchMax = options.pitchMax ?? 1.6;
        let delaiResetMs = options.delaiResetCombo ?? 1200;
        let maintenant = millis();

        if (!sonOuPool._dernierCombo || maintenant - sonOuPool._dernierCombo > delaiResetMs) {
            sonOuPool._niveauCombo = 0;
        } else {
            sonOuPool._niveauCombo++;
        }
        sonOuPool._dernierCombo = maintenant;

        return min(1 + sonOuPool._niveauCombo * pasPitch, pitchMax);
    }

    _appliquerDucking(son, dureeTotaleSec, options = {}) {
        let sonFond = options.sonFond;
        if (!sonFond) return;

        let volReduit = (options.volumeFondReduit ?? 0.2) * (this.muet ? 0 : this.volumeGlobal);
        let volNormal = (options.volumeFondNormal ?? 0.8) * (this.muet ? 0 : this.volumeGlobal);

        sonFond._duckingCount = (sonFond._duckingCount || 0) + 1;
        if (sonFond.isPlaying()) {
            sonFond.setVolume(volReduit, 0.2);
        }

        if (son._timerDucking) {
            clearTimeout(son._timerDucking);
        }

        son._timerDucking = setTimeout(() => {
            sonFond._duckingCount = max(0, (sonFond._duckingCount || 1) - 1);
            if (sonFond._duckingCount === 0 && sonFond.isPlaying()) {
                sonFond.setVolume(volNormal, 0.4);
            }
            son._timerDucking = null;
        }, max(0.05, dureeTotaleSec) * 1000);
    }

    _appliquerSpatialisation(son, options = {}) {
        let volumeCible = (options.volume !== undefined ? options.volume : 1) * (this.muet ? 0 : this.volumeGlobal);
        let panCible = 0;

        if (options.stereoXY) {
            let x = options.x ?? 0;
            let y = options.y ?? 0;
            let ecouteurX = options.ecouteurX ?? width / 2;
            let ecouteurY = options.ecouteurY ?? height / 2;
            let distMin = options.distMin ?? 60;
            let distMax = options.distMax ?? 650;

            let d = dist(x, y, ecouteurX, ecouteurY);
            let attenuation = constrain(map(d, distMin, distMax, 1, 0), 0, 1);

            volumeCible *= attenuation;
            panCible = constrain((x - ecouteurX) / (distMax * 0.8), -0.95, 0.95);
        } else if (options.stereoX) {
            let x = options.x ?? width / 2;
            let ecouteurX = options.ecouteurX ?? width / 2;
            let demiZone = (options.largeurZone ?? width) / 2;

            panCible = demiZone > 0 ? constrain((x - ecouteurX) / demiZone, -0.95, 0.95) : 0;
        }

        son.pan(panCible);
        return volumeCible;
    }

    _nettoyerTimers(son) {
        if (!son) return;
        if (son._timerFonduFin) {
            clearTimeout(son._timerFonduFin);
            son._timerFonduFin = null;
        }
        if (son._timerProgFonduFin) {
            clearTimeout(son._timerProgFonduFin);
            son._timerProgFonduFin = null;
        }
        son._enFonduFin = false;
    }

    _arreterAvecFondu(son, dureeOut = 0.5) {
        if (!son || (!son.isPlaying() && !son.isPaused())) return;
        if (son._enFonduFin) return;

        son._enFonduFin = true;
        son.setVolume(0, dureeOut);

        son._timerFonduFin = setTimeout(() => {
            son.setLoop(false);
            son.stop();
            this._appliquerInversion(son, false);
            son.setVolume(this.muet ? 0 : this.volumeGlobal);
            son._enFonduFin = false;
            son._timerFonduFin = null;
        }, dureeOut * 1000);
    }

    _demarrerLecture(sonOuPool, options = {}, { enBoucle = false, rate = 1 } = {}) {
        if (!this._autoriseMaxInstances(sonOuPool, options)) return;

        let son = this._selectionnerSon(sonOuPool);
        if (!son) {
            console.warn("[GAudios] Lecture ignorée : le son est null ou undefined.");
            return;
        }
        if (typeof son.isLoaded === "function" && !son.isLoaded()) {
            console.warn("[GAudios] Lecture ignorée : le fichier audio n'est pas encore chargé.");
            return;
        }

        const lancerAudio = () => {
            this._nettoyerTimers(son);

            let sonSortant = options.crossfadeAvec;
            let dureeCrossfade = options.dureeCrossfade ?? 1.5;
            if (sonSortant && sonSortant !== son && (sonSortant.isPlaying() || sonSortant.isPaused())) {
                this._arreterAvecFondu(sonSortant, dureeCrossfade);
            }
            let activerFonduDebut = Boolean(options.fonduDebut || sonSortant);
            let dureeIn = options.dureeFonduDebut ?? (sonSortant ? dureeCrossfade : 0.5);

            this._appliquerInversion(son, options.inverse);

            let vitesseFinale = rate * this._calculerMultiplicateurCombo(sonOuPool, options);
            if (options.synchroVitesse && typeof vitJeu !== "undefined") {
                vitesseFinale *= constrain(vitJeu, options.vitesseMin ?? 0.5, options.vitesseMax ?? 2.0);
            }

            let volumeCible = this._appliquerSpatialisation(son, options);
            son.rate(vitesseFinale);
            son.setVolume(activerFonduDebut ? 0 : volumeCible);

            if (enBoucle) {
                if (options.jump) {
                    let debut = options.debutSec ?? 0;
                    son.loop(0, vitesseFinale, activerFonduDebut ? 0 : volumeCible, debut, options.dureeSec);
                } else {
                    son.loop();
                }
            } else if (options.jump) {
                let debut = options.debutSec ?? 0;
                son.jump(debut, options.dureeSec);
            } else {
                son.play();
            }

            if (activerFonduDebut) {
                son.setVolume(volumeCible, dureeIn);
            }

            let dureeTotale = options.dureeSec !== undefined
                ? options.dureeSec
                : max(0, (son.duration() - (options.jump ? (options.debutSec ?? 0) : 0)) / max(0.01, vitesseFinale));

            this._enregistrerInstance(sonOuPool, dureeTotale, options);
            this._appliquerDucking(son, dureeTotale, options);

            if (options.fonduFin && !enBoucle) {
                let dureeOut = options.dureeFonduFin ?? 0.5;
                let delaiMs = max(0, (dureeTotale - dureeOut) * 1000);

                son._timerProgFonduFin = setTimeout(() => {
                    if (son.isPlaying()) {
                        this._arreterAvecFondu(son, dureeOut);
                    }
                }, delaiMs);
            }
        };

        // Déverrouille l'AudioContext avant d'appeler play()
        if (typeof getAudioContext === "function" && getAudioContext().state !== "running") {
            if (typeof userStartAudio === "function") {
                userStartAudio().then(lancerAudio);
            } else {
                getAudioContext().resume().then(lancerAudio);
            }
        } else {
            lancerAudio();
        }
    }

    // ============================================================
    // LES 8 MODES PRINCIPAUX DE LECTURE
    // ============================================================

    jouerSuperposition(sonOuPool, condition = true, ...argsOptions) {
        if (!sonOuPool || !condition) return;

        let options = this._decoderOptions(argsOptions);
        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (s) s.playMode("sustain");
        }

        this._demarrerLecture(sonOuPool, options);
    }

    jouerRelancer(sonOuPool, condition = true, ...argsOptions) {
        if (!sonOuPool || !condition) return;

        let options = this._decoderOptions(argsOptions);
        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (s) {
                this._nettoyerTimers(s);
                s.setLoop(false);
                s.playMode("restart");
                s.stop();
                this._appliquerInversion(s, false);
            }
        }
        sonOuPool._finsLecture = [];

        this._demarrerLecture(sonOuPool, options);
    }

    jouerBoucleAttente(sonOuPool, condition, ...argsOptions) {
        if (!sonOuPool || !condition) return;

        let options = this._decoderOptions(argsOptions);
        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (s && (s.isPlaying() || s.isPaused())) return;
            if (s) {
                s.setLoop(false);
                s.playMode("untilDone");
            }
        }

        this._demarrerLecture(sonOuPool, options);
    }

    gererBoucleContinue(son, condition, ...argsOptions) {
        if (!son) return;

        let options = this._decoderOptions(argsOptions);

        if (condition) {
            if (!son.isPlaying() || son._enFonduFin) {
                son.playMode("restart");
                this._demarrerLecture(son, options, { enBoucle: true });
            }
        } else if (son.isPlaying() || son.isPaused()) {
            if (options.fonduFin || options.crossfadeAvec) {
                let dureeOut = options.dureeFonduFin ?? options.dureeCrossfade ?? 0.5;
                this._arreterAvecFondu(son, dureeOut);
            } else {
                this._nettoyerTimers(son);
                son.setLoop(false);
                son.stop();
                this._appliquerInversion(son, false);
            }
        }
    }

    jouerAntiSpam(sonOuPool, condition = true, delaiMs = 80, ...argsOptions) {
        if (!sonOuPool || !condition) return;

        let maintenant = millis();
        if (sonOuPool._dernierAppel === undefined || maintenant - sonOuPool._dernierAppel >= delaiMs) {
            let options = this._decoderOptions(argsOptions);
            let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
            for (let s of liste) {
                if (s) s.playMode("sustain");
            }

            this._demarrerLecture(sonOuPool, options);
            sonOuPool._dernierAppel = maintenant;
        }
    }

    jouerVarie(sonOuPool, condition = true, minRate = 0.9, maxRate = 1.1, ...argsOptions) {
        if (!sonOuPool || !condition) return;

        let options = this._decoderOptions(argsOptions);
        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (s) s.playMode("sustain");
        }

        this._demarrerLecture(sonOuPool, options, { rate: random(minRate, maxRate) });
    }

    gererPause(sonOuPool, enPause) {
        if (!sonOuPool) return;

        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (!s) continue;
            if (enPause && s.isPlaying()) {
                s.pause();
            } else if (!enPause && s.isPaused()) {
                s.play();
            }
        }
    }

    couper(sonOuPool, condition = true, fonduFin = false, dureeFonduFin = 0.5) {
        if (!sonOuPool || !condition) return;

        let liste = Array.isArray(sonOuPool) ? sonOuPool : [sonOuPool];
        for (let s of liste) {
            if (!s) continue;

            if (s._timerProgFonduFin) {
                clearTimeout(s._timerProgFonduFin);
                s._timerProgFonduFin = null;
            }

            if (fonduFin) {
                this._arreterAvecFondu(s, dureeFonduFin);
            } else {
                this._nettoyerTimers(s);
                s.setLoop(false);
                s.stop();
                this._appliquerInversion(s, false);
            }
        }
        sonOuPool._finsLecture = [];
    }
}