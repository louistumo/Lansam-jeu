// Gère le panneau latéral du hub et centralise l'état d'ouverture des fenêtres d'interface
// Instancié dans sketch.js sous le nom hub
class Hub {
    constructor() {
        // Indique si le panneau latéral du hub est actuellement visible (lu dans mouseClicked() de sketch.js)
        this.ouvert = false;

        // Identifiant de la fenêtre active pilotée par feOuvrir() dans sketch.js :
        // 0 = aucune fenêtre ouverte
        // 1 = Hub principal (hub.js)
        // 2 = Magasin des tourelles (magasin.js)
        // 3 = Fenêtre d'aide et contrôles (aide.js)
        // 4 = Magasin des capacités (magasin.js)
        // 5 = Réglages (reglages.js)
        this.feOuverte = 0;
    }

    // Met à jour l'état du hub et dessine le panneau latéral droit (appelée dans jeu() de sketch.js)
    afficher() {
        // Active l'affichage du hub uniquement lorsque feOuverte vaut 1 (via le bouton en haut à gauche dans ui.js, la touche 'M' ou 'Échap')
        if (this.feOuverte == 1) {
            this.ouvert = true
        } else {
            this.ouvert = false
        }

        if (this.ouvert == true) {
            push()

            // Panneau de fond bleu clair sur le bord droit de l'écran (300 px visibles grâce au rectMode(RADIUS))
            noStroke()
            rectMode(RADIUS);
            fill("rgb(182, 224, 255)");
            rect(width, 0, 300, height);
            rectMode(CORNER);

            // Bouton "X" de fermeture du hub (clic géré dans mouseClicked() de sketch.js via feOuvrir(1))
            stroke(0)
            strokeWeight(1)
            textSize(20)
            fill("rgb(255, 246, 178)")
            rectMode(CENTER)
            rect(width - 270, 30, 40, 40, 2)
            textAlign(CENTER)
            textFont(Police_8);
            fill("black")
            noStroke()
            text("X", width - 270, 38)

            // Bandeau d'en-tête "HUB"
            stroke(0)
            strokeWeight(1)
            textSize(30)
            fill("rgb(255, 246, 178)")
            rectMode(CENTER)
            rect(width - 125, 30, 230, 40, 2)
            textAlign(CENTER)
            textFont(Police_5);
            fill("black")
            noStroke()
            text("Hub", width - 125, 38)

            // Bouton "Tourelles" : bascule feOuverte à 2 dans sketch.js pour fermer le hub et ouvrir magasin.js (tourelles)
            noStroke()
            textSize(25)
            if (v.pause == true) {
                fill("rgb(122, 199, 255)")
            } else {
                fill("rgb(132, 163, 186)")
            }
            rectMode(CENTER)
            rect(width - 150, height / 2 - 50, 280, 40, 2)
            textAlign(CENTER)
            fill("black")
            text("Tourelles", width - 150, height / 2 - 50 + 8)

            // Bouton "Capacités" : bascule feOuverte à 4 dans sketch.js pour fermer le hub et ouvrir magasin.js (capacités)
            noStroke()
            textSize(25)
            if (v.pause == true) {
                fill("rgb(122, 199, 255)")
            } else {
                fill("rgb(132, 163, 186)")
            }
            rectMode(CENTER)
            rect(width - 150, height / 2, 280, 40, 2)
            textAlign(CENTER)
            fill("black")
            text("Capacités", width - 150, height / 2 + 8)

            // Bouton "Améliorations" : bascule feOuverte à 7 (panneau de ameliorations.js)
            fill(v.pause == true ? "rgb(122, 199, 255)" : "rgb(132, 163, 186)")
            rect(width - 150, height / 2 + 50, 280, 40, 2)
            fill("black")
            text("Améliorations", width - 150, height / 2 + 58)

            pop()
        }
    }
}