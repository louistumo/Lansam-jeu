// Construit un élément normalisé pour CONFIG_VAGUES_PRIORITAIRES (lu dans sketch.js, ui.js et commandes.js)
function creerElementVaguePrioritaire(quantites, delaiMin, delaiMax, type, niveauAffiche, typeAffiche) {
    let texteBulle = false;

    if (type === 1) {
        texteBulle = false;
    } else if (type === 2) {
        texteBulle = (typeAffiche !== undefined) ? typeAffiche : "Vague obsolète";
    } else if (type === 3) {
        texteBulle = (typeAffiche !== undefined) ? typeAffiche : "Vague générée";
    } else if (type === 4) {
        texteBulle = (typeAffiche !== undefined && typeAffiche !== false && String(typeAffiche).trim() !== "")
            ? String(typeAffiche)
            : false;
    }

    return {
        quantites: [...quantites],
        delaiMin: delaiMin,
        delaiMax: delaiMax,
        type: type,
        niveauAffiche: niveauAffiche,
        typeAffiche: texteBulle
    };
}

// Gère uniquement la génération procédurale des vagues infinies et le calcul de difficulté
class VInfinie {
    constructor() {
        this.vInsertion = 0;
        this.vObsolete = 0;

        // Remis à false avant chaque appel à update() pour générer la vague infinie suivante (sketch.js, ui.js, commandes.js)
        this.vagueInitie = false;

        this.dernVDEV = CONFIG_VAGUES[CONFIG_VAGUES.length - 1];
        this.difficulteVDEV = this.calculerDifficulteVague(this.dernVDEV);
        this.difficulteTOT = 0;
        this.difficulteCALC = 0;

        // Index de la vague infinie (1 pour la première vague après CONFIG_VAGUES)
        this.nVagueInf = 0;

        // Cycle de 1 à 6 déterminant le duo de caractéristiques ennemies ciblé
        this.vType = 0;

        this.nbEnnemisDebloques = 2;
        this.tabCaracs = [];
        this.nbMonstres = [];
        this.iMonstres = [];

        this.nbEnnemisGeneres = [];

        this.ennemi1_1 = false;
        this.ennemi1_2 = false;
        this.ennemi2_1 = false;
        this.ennemi2_2 = false;

        // Tableau [Chauve-souris, Loup-garou, Zombie, Momie] passé à initSpawn() pour la vague générée
        this.configVagueGEN = [];
    }

    // Calcule la difficulté totale d'une vague à partir des poids diffictultesENN définis dans sketch.js
    calculerDifficulteVague(cfgVague) {
        if (!cfgVague || !cfgVague.quantites) return 0;
        let diff = 0;
        for (let i = 0; i < cfgVague.quantites.length; i++) {
            diff += diffictultesENN[i] * cfgVague.quantites[i];
        }
        return diff;
    }

    // Incrémente v.nVague et génère la composition de la vague infinie suivante lorsque vagueInitie == false
    update() {
        if (this.vagueInitie == false) {
            v.nVague += 1;

            this.difficulteTOT = 0;
            this.difficulteVDEV = 0;

            this.dernVDEV = CONFIG_VAGUES[CONFIG_VAGUES.length - 1];

            this.vagueInitie = true;
            this.nVagueInf = v.nVague - CONFIG_VAGUES.length;

            // Sélectionne 2 codes de caractéristiques (ex: 11, 12, 21, 22 de caracteristiquesENN dans sketch.js) selon un cycle de 6 vagues
            this.vType = this.nVagueInf - Math.floor(this.nVagueInf / 6) * 6;

            if (this.vType == 1) {
                this.tabCaracs = [11, 12];
            } else if (this.vType == 2) {
                this.tabCaracs = [11, 21];
            } else if (this.vType == 3) {
                this.tabCaracs = [21, 22];
            } else if (this.vType == 4) {
                this.tabCaracs = [22, 12];
            } else if (this.vType == 5) {
                this.tabCaracs = [11, 22];
            } else {
                this.tabCaracs = [21, 12];
            }

            // Difficulté cible : base de la dernière vague dev + palier de 10 toutes les 6 vagues infinies, arrondi à la dizaine supérieure
            for (let i = 0; i < this.dernVDEV.quantites.length; i++) {
                this.difficulteVDEV += diffictultesENN[i] * this.dernVDEV.quantites[i];
            }
            this.difficulteTOT = Math.ceil((this.difficulteVDEV + 10 * Math.floor(this.nVagueInf / 6)) / 10) * 10;

            // Débloque progressivement les types d'ennemis disponibles (2 au départ, +1 toutes les 12 vagues infinies)
            this.nbEnnemisDebloques = Math.min(caracteristiquesENN.length, 2 + Math.floor((this.nVagueInf - 1) / 12));

            this.ennemi1_1 = false;
            this.ennemi1_2 = false;
            this.ennemi2_1 = false;
            this.ennemi2_2 = false;

            // Parcourt les ennemis débloqués du plus récent au plus ancien pour associer jusqu'à 2 ennemis par caractéristique
            for (let i = 0; i < this.nbEnnemisDebloques; i++) {
                let iInverse = this.nbEnnemisDebloques - (i + 1);

                if (this.tabCaracs.indexOf(caracteristiquesENN[iInverse]) == 0) {
                    if (this.ennemi1_1 === false) {
                        this.ennemi1_1 = iInverse;
                    } else if (this.ennemi1_2 === false) {
                        this.ennemi1_2 = iInverse;
                    }
                } else if (this.tabCaracs.indexOf(caracteristiquesENN[iInverse]) == 1) {
                    if (this.ennemi2_1 === false) {
                        this.ennemi2_1 = iInverse;
                    } else if (this.ennemi2_2 === false) {
                        this.ennemi2_2 = iInverse;
                    }
                }

                if (
                    this.ennemi1_1 !== false &&
                    this.ennemi1_2 !== false &&
                    this.ennemi2_1 !== false &&
                    this.ennemi2_2 !== false
                ) {
                    break;
                }
            }

            // Complète les emplacements vides si moins de 2 ennemis correspondent à une caractéristique
            if (this.ennemi1_1 === false) this.ennemi1_1 = (this.ennemi2_1 !== false) ? this.ennemi2_1 : 0;
            if (this.ennemi1_2 === false) this.ennemi1_2 = this.ennemi1_1;
            if (this.ennemi2_1 === false) this.ennemi2_1 = this.ennemi1_1;
            if (this.ennemi2_2 === false) this.ennemi2_2 = this.ennemi2_1;

            this.iMonstres = [this.ennemi1_1, this.ennemi1_2, this.ennemi2_1, this.ennemi2_2];

            this.diffEnn1 = diffictultesENN[this.ennemi1_1];
            this.diffEnn2 = diffictultesENN[this.ennemi1_2];
            this.diffEnn3 = diffictultesENN[this.ennemi2_1];
            this.diffEnn4 = diffictultesENN[this.ennemi2_2];

            // Répartit équitablement le quart de difficulteTOT sur chacun des 4 emplacements choisis
            this.nbEnnemisGeneres[0] = Math.floor(this.difficulteTOT / 4 / this.diffEnn1);
            this.nbEnnemisGeneres[1] = Math.floor(this.difficulteTOT / 4 / this.diffEnn2);
            this.nbEnnemisGeneres[2] = Math.floor(this.difficulteTOT / 4 / this.diffEnn3);
            this.nbEnnemisGeneres[3] = Math.floor(this.difficulteTOT / 4 / this.diffEnn4);

            this.difficulteCALC =
                this.nbEnnemisGeneres[0] * this.diffEnn1 +
                this.nbEnnemisGeneres[1] * this.diffEnn2 +
                this.nbEnnemisGeneres[2] * this.diffEnn3 +
                this.nbEnnemisGeneres[3] * this.diffEnn4;

            // Ajoute des ennemis tant que la difficulté totale cible n'est pas atteinte
            let change = true;
            while (change) {
                change = false;

                for (let a = 0; a < 4; a++) {
                    if (this.difficulteCALC + diffictultesENN[this.iMonstres[a]] <= this.difficulteTOT) {
                        this.nbEnnemisGeneres[a]++;
                        this.difficulteCALC += diffictultesENN[this.iMonstres[a]];
                        change = true;
                    }
                }
            }

            // Regroupe les quantités générées par type d'ennemi (0 à 3) dans configVagueGEN
            this.configVagueGEN = [];
            for (let i = 0; i < this.dernVDEV.quantites.length; i++) {
                this.configVagueGEN[i] = 0;
            }

            for (let a = 0; a < 4; a++) {
                let indexEnnemi = this.iMonstres[a];
                if (indexEnnemi !== false) {
                    this.configVagueGEN[indexEnnemi] += this.nbEnnemisGeneres[a];
                }
            }

            // Sécurité pour garantir au moins 1 ennemi dans la vague
            if (this.configVagueGEN.reduce((a, b) => a + b, 0) === 0) {
                this.configVagueGEN[this.ennemi1_1] = 1;
            }
        }
    }
}