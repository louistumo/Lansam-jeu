// Tableau permanent définissant sur qui chaque type de capacité est applicable (1 valeur par capacité) :
// 1 = uniquement sur le joueur
// 2 = uniquement sur les tourelles automatiques
// 3 = sur le joueur et les tourelles automatiques
const CIBLES_CAPACITES = [
    3, // Capacité 1 : Dégâts supérieurs (joueur et tourelles automatiques)
    3  // Capacité 2 : Folie (joueur et tourelles automatiques)
];

class Capacite {
    constructor(typeTourelle, position, tourelle) {
        this.typeTourelle = typeTourelle; // 1 = tourelle du joueur, 2 = tourelle automatique
        this.position = position;
        this.tourelle = tourelle;

        if (this.tourelle) {
            this.tourelle.capacite = this;
        }

        // Capacités équipées et leurs niveaux (vides au départ, montent de niveau via le magasin ou les commandes)
        this.tabTypes = [];
        this.nCapacites = 0;
        this.tabNiveaux = [];
        this.niveauX = [];
        this.tabNiveauxNoms = ["Dégats supérieurs", "Folie"];
        this.tabDescriptions = [
            "Augmente les dégâts infligés (+10% par niveau, max +50%).",
            "Chance de rendre un ennemi fou pour qu'il attaque les siens."
        ];
        this.tabCibles = CIBLES_CAPACITES;
        this.tourelleSupprimee = false;

        this.valeursParType = {
            1: [10, 20, 30, 40, 50],            // Dégâts supérieurs (+%)
            2: [2, 3, 5, 10, 15, 20, 30, 100]   // Folie (% de chance)
        };

        this.typesIncompatibles = {
            1: [],
            2: []
        };

        // 10 dégâts de base par défaut pour le canon du joueur (type 1), sinon dégâts initiaux de la tourelle
        this.degatsBase = (this.typeTourelle == 1) ? 10 : (this.tourelle ? this.tourelle.degats : 0);
        this.degatsActuels = this.degatsBase;
        this.dernierFacteur = 1;
        this.chanceFolie = 0;
        this.survolCapacite = -1;
    }

    // Indique si un type de capacité (1, 2, ...) est autorisé sur cette cible selon CIBLES_CAPACITES
    estApplicable(typeCapacite) {
        let cibleAutorisee = (this.tabCibles && this.tabCibles[typeCapacite - 1] !== undefined)
            ? this.tabCibles[typeCapacite - 1]
            : 3;

        if (cibleAutorisee === 1) {
            return this.typeTourelle === 1;
        } else if (cibleAutorisee === 2) {
            return this.typeTourelle === 2;
        } else if (cibleAutorisee === 3) {
            return this.typeTourelle === 1 || this.typeTourelle === 2;
        }
        return false;
    }

    // Renvoie le libellé de la cible autorisée pour l'affichage dans le magasin (magasin.js)
    getLibelleCible(typeCapacite) {
        let cibleAutorisee = (this.tabCibles && this.tabCibles[typeCapacite - 1] !== undefined)
            ? this.tabCibles[typeCapacite - 1]
            : 3;

        if (cibleAutorisee === 1) return "Joueur uniquement";
        if (cibleAutorisee === 2) return "Tourelles auto uniquement";
        return "Joueur & Tourelles auto";
    }

    // Renvoie le niveau actuel (0 si non acquise) pour un type de capacité donné (1 ou 2)
    getNiveau(typeCapacite) {
        let idx = this.tabTypes.indexOf(typeCapacite);
        if (idx === -1) return 0;
        return this.tabNiveaux[idx] || 0;
    }

    // Renvoie le niveau maximum possible pour un type de capacité donné
    getNiveauMax(typeCapacite) {
        let valeurs = this.valeursParType[typeCapacite] || [];
        return valeurs.length;
    }

    // Indique si cette tourelle (ou le joueur) peut encore améliorer cette capacité
    peutAmeliorer(typeCapacite) {
        if (!this.estApplicable(typeCapacite)) return false;
        let maxNiv = this.getNiveauMax(typeCapacite);
        if (maxNiv <= 0) return false;
        return this.getNiveau(typeCapacite) < maxNiv;
    }

    // Ajoute la capacité au niveau 1 ou augmente son niveau de +1 (appelée lors du placement depuis magasin.js)
    ameliorerCapacite(typeCapacite) {
        if (!this.peutAmeliorer(typeCapacite)) return false;

        let idx = this.tabTypes.indexOf(typeCapacite);
        if (idx === -1) {
            this.tabTypes.push(typeCapacite);
            this.tabNiveaux.push(1);
        } else {
            this.tabNiveaux[idx] += 1;
        }

        this.mettreajour();
        return true;
    }

    mettreajour() {
        this.nCapacites = this.tabTypes.length;

        // Pour le joueur (typeTourelle == 1), this.tourelle est null donc on continue quand même
        if ((this.typeTourelle == 2 && !this.tourelle) || this.tourelleSupprimee) return;

        if (this.typeTourelle == 2) {
            this.degatsBase = this.tourelle.degats / this.dernierFacteur;
        }

        let nouveauFacteur = 1;
        this.chanceFolie = 0;

        for (let i = 0; i < this.tabTypes.length; i++) {
            let type = this.tabTypes[i];
            let niveau = this.tabNiveaux[i] || 0;
            let valeurs = this.valeursParType[type] || [];
            this.niveauX = valeurs;

            let valeurNiveau = (niveau > 0 && niveau <= valeurs.length) ? valeurs[niveau - 1] : 0;

            if (type == 1) {
                nouveauFacteur *= 1 + (valeurNiveau / 100);
            } else if (type == 2) {
                this.chanceFolie += valeurNiveau;
            }
        }

        this.degatsActuels = Math.round((this.degatsBase * nouveauFacteur) * 100) / 100;
        if (this.typeTourelle == 2) {
            this.tourelle.degats = this.degatsActuels;
        }
        this.dernierFacteur = nouveauFacteur;

        /*
        if (this.typeTourelle == 2) {
            console.log(
                `[Capacité] ${this.typeTourelle === 1 ? "Joueur" : "Tourelle #" + this.position} | ` +
                `Types: [${this.tabTypes}] | Niveaux: [${this.tabNiveaux}] | ` +
                `Dégâts: ${this.degatsActuels} | Folie: ${this.chanceFolie}%`
            );
        }
        */
    }

    // Appelée quand un projectile (sketch.js) ou une attaque de tourelle (tourelles.js) touche un ennemi
    appliquerEffetImpact(ennemi) {
        if (!ennemi || ennemi.tombe || ennemi.estFou) return;

        // Calcul du diviseur (2 par défaut pour le joueur)
        let diviseur = (this.tourelle && this.tourelle.degatsParSeconde > 0)
            ? this.tourelle.degatsParSeconde
            : 2;

        // La ligne suivante écrase le résultat de la division et utilise directement this.chanceFolie bornée entre 0 et 100
        let chanceFolieFin = this.chanceFolie / diviseur;
        chanceFolieFin = constrain(this.chanceFolie, 0, 100);

        if (chanceFolieFin > 0 && random(100) < chanceFolieFin) {
            ennemi.estFou = true;
            ennemi.degatsFolie = ennemi.degats / 3;
        }
    }
}