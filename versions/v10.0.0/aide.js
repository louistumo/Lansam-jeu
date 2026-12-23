// Gère la fenêtre modale d'aide qui affiche les raccourcis clavier et les actions à la souris (Calque 5)
// Instanciée dans setup() de sketch.js sous le nom aide et affichée dans jeu()
class Aide {
    constructor() {
        // Indique si la fenêtre d'aide est actuellement visible (lu dans mouseClicked() de sketch.js)
        this.ouvert = false;

        // Contrôles clavier (gérés dans keyTyped() et keyPressed() de sketch.js)
        this.controles = ["S", "V", "M", "T", "/ ou :", "R", "Espace", "← / Échap"];
        this.significations = [
            "Passer l’intro / Sauvegarder en partie",
            "Lancer la vague / Recommencer la vague",
            "Ouvrir ou fermer le menu",
            "Ouvrir ou fermer le magasin des tourelles",
            "Ouvrir la console de commandes",
            "Régénérer le terrain",
            "Tirer avec le canon du joueur",
            "Annuler un placement / Fermer une fenêtre"
        ];

        // Actions à la souris (gérées dans sketch.js, tourelles.js et magasin.js)
        this.controlesSouris = [
            "Clic gauche",
            "Déplacer la souris",
            "Clic sur un minerai",
            "Survol d'une tourelle",
            "Clic sur une case",
            "Molette / Glisser"
        ];
        this.significationsSouris = [
            "Tirer avec le canon",
            "Viser verticalement avec le canon",
            "Récolter le minerai au sol",
            "Voir ses infos et supprimer (en 2 clics)",
            "Placer la tourelle ou la capacité achetée",
            "Faire défiler le magasin"
        ];
    }

    // Dessine une section (titre + badges de contrôles et leurs descriptions)
    afficherListeControles(titre, controles, significations, departY) {
        push();

        textFont("sans-serif");
        textAlign(LEFT, CENTER);
        noStroke();
        textSize(15);
        textStyle(BOLD);
        fill("rgb(0, 41, 72)");
        text(titre, width / 2 - 280, departY - 12);

        textStyle(NORMAL);
        textSize(14);
        for (let i = 0; i < controles.length; i++) {
            let yLigne = departY + i * 24;
            let largeurBadge = 14 + textWidth(controles[i]);

            fill("rgb(255, 255, 255)");
            stroke("rgb(0, 65, 115)");
            strokeWeight(1.5);
            rect(width / 2 - 280, yLigne, largeurBadge, 19, 3);

            noStroke();
            fill("rgb(0, 41, 72)");
            text(controles[i], width / 2 - 280 + 7, yLigne + 9.5);
            text(significations[i], width / 2 - 280 + 14 + largeurBadge, yLigne + 9.5);
        }

        pop();
    }

    // Intercepte tous les clics lorsque la modale d'aide est ouverte (Calque 5)
    gererClic(mx, my) {
        if (!this.ouvert) return false;

        // Bouton "X" de fermeture en haut à gauche de la fenêtre
        if (verifContact(mx, my, 0, 0, width / 2 - 270, height / 2 - 220, 40, 40) == true) {
            jouerSonClic();
            cursor(ARROW);
            feOuvrir(3);
            return true;
        }

        // Bloque tous les clics derrière la fenêtre d'aide (empêche de tirer ou de poser une tour)
        return true;
    }

    // Met à jour la visibilité de la fenêtre et dessine l'encadré des contrôles (Calque 5)
    afficher() {
        // Synchronise l'ouverture avec menu.js (3 = fenêtre d'aide)
        this.ouvert = (menu.feOuverte == 3);

        if (this.ouvert == true) {
            push();
            textFont("sans-serif");

            let survolFermer = verifContact(mouseX, mouseY, 0, 0, width / 2 - 270, height / 2 - 220, 40, 40);
            cursor(survolFermer ? HAND : ARROW);

            // Voile sombre sur tout l'écran pour détacher la modale des calques inférieurs
            rectMode(CORNER);
            noStroke();
            fill(0, 0, 0, 175);
            rect(0, 0, width, height);

            // Fond principal totalement opaque et lisible
            fill(195, 230, 255);
            stroke("rgb(0, 65, 115)");
            strokeWeight(2);
            rectMode(CENTER);
            rect(width / 2, height / 2, 600, 500, 6);

            // Bandeau d'en-tête
            noStroke();
            fill(0, 93, 159);
            rect(width / 2, height / 2 - 219, 600, 60, 6, 6, 0, 0);

            // Titre centré dans l'en-tête
            textSize(28);
            textStyle(BOLD);
            textAlign(CENTER, CENTER);
            fill("white");
            text("AIDE & CONTRÔLES", width / 2, height / 2 - 219);

            // Bouton "X" de fermeture en haut à gauche
            stroke(0);
            strokeWeight(1.5);
            textSize(20);
            fill(survolFermer ? color(255, 232, 120) : color(255, 246, 178));
            rectMode(CENTER);
            rect(width / 2 - 270, height / 2 - 220, 40, 40, 4);

            textAlign(CENTER, CENTER);
            fill("black");
            if (typeof Police_8 !== "undefined" && Police_8) {
                textFont(Police_8);
            }
            noStroke();
            text("X", width / 2 - 270, height / 2 - 220);

            // Affichage des sections Clavier et Souris
            rectMode(CORNER);
            this.afficherListeControles("CLAVIER", this.controles, this.significations, height / 2 - 160);
            this.afficherListeControles("SOURIS", this.controlesSouris, this.significationsSouris, height / 2 + 65);

            pop();
        }
    }
}