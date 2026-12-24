// Gère la fenêtre modale des réglages du jeu (Calque 5, ouverte via menu.feOuverte == 5)
// Instanciée dans setup() de sketch.js sous le nom reglages et affichée dans jeu()
class Reglages {
    constructor() {
        // Indique si la fenêtre des réglages est actuellement visible (lu dans mouseClicked() de sketch.js)
        this.ouvert = false;
    }

    // Retourne les zones cliquables des boutons d'options
    _getZonesBoutons() {
        let cx = width / 2;
        let baseY = height / 2 - 125;
        let espacementY = 68;
        let btnX = cx + 165;
        let btnW = 170;
        let btnH = 38;

        return {
            fermer: { x: width / 2 - 270, y: height / 2 - 220, w: 40, h: 40 },
            fps: { x: btnX, y: baseY, w: btnW, h: btnH },
            shake: { x: btnX, y: baseY + espacementY, w: btnW, h: btnH },
            son: { x: btnX, y: baseY + espacementY * 2, w: btnW, h: btnH },
            console: { x: cx, y: height / 2 + 165, w: 280, h: 42 }
        };
    }

    // Intercepte tous les clics lorsque la fenêtre des réglages est ouverte (Calque 5)
    gererClic(mx, my) {
        if (!this.ouvert) return false;

        let z = this._getZonesBoutons();

        // 1. Bouton "X" de fermeture
        if (verifContact(mx, my, 0, 0, z.fermer.x, z.fermer.y, z.fermer.w, z.fermer.h) == true) {
            jouerSonClic();
            cursor(ARROW);
            feOuvrir(5);
            this.ouvert = (menu.feOuverte == 5);
            return true;
        }

        // 2. Bascule cadence d'affichage (60 FPS <-> 120 FPS)
        if (verifContact(mx, my, 0, 0, z.fps.x, z.fps.y, z.fps.w, z.fps.h) == true) {
            jouerSonClic();
            affichageFPS = (affichageFPS === 120) ? 60 : 120;
            return true;
        }

        // 3. Bascule tremblement d'écran
        if (verifContact(mx, my, 0, 0, z.shake.x, z.shake.y, z.shake.w, z.shake.h) == true) {
            jouerSonClic();
            shakeActif = !shakeActif;
            if (!shakeActif) screenShakeFrames = 0;
            return true;
        }

        // 4. Bascule musique d'intro
        if (verifContact(mx, my, 0, 0, z.son.x, z.son.y, z.son.w, z.son.h) == true) {
            jouerSonClic();
            sonPlay = !sonPlay;
            if (!sonPlay && typeof musIntro !== "undefined" && musIntro && typeof musIntro.stop === "function") {
                musIntro.stop();
            }
            if (sonPlay && typeof lancerMusiqueIntro === "function") {
                lancerMusiqueIntro(); // Relance la musique si on la réactive pendant l'intro
            }
            return true;
        }

        // 5. Bouton d'ouverture de la console de commandes
        if (verifContact(mx, my, 0, 0, z.console.x, z.console.y, z.console.w, z.console.h) == true) {
            jouerSonClic();
            cursor(ARROW);
            menu.feOuverte = 0;
            this.ouvert = false;
            if (typeof commandes !== "undefined" && commandes) {
                commandes.ouvrirConsole();
            }
            return true;
        }

        // Bloque tous les clics derrière la fenêtre des réglages
        return true;
    }

    // Dessine une ligne d'option (libellé + sous-titre à gauche, bouton d'état à droite)
    _dessinerLigneOption(titre, description, valeurTexte, actif, zoneBtn) {
        push();
        try {
            colorMode(RGB, 255);
            let gaucheX = width / 2 - 265;
            let survole = verifContact(mouseX, mouseY, 0, 0, zoneBtn.x, zoneBtn.y, zoneBtn.w, zoneBtn.h);

            textFont("sans-serif");
            noStroke();
            textAlign(LEFT, CENTER);
            textStyle(BOLD);
            textSize(17);
            fill("rgb(0, 41, 72)");
            text(titre, gaucheX, zoneBtn.y - 9);

            textStyle(NORMAL);
            textSize(13);
            fill("rgb(30, 75, 110)");
            text(description, gaucheX, zoneBtn.y + 11);

            // Bouton d'état à droite
            rectMode(CENTER);
            stroke("rgb(0, 55, 95)");
            strokeWeight(survole ? 2 : 1.5);
            strokeJoin(ROUND);
            if (actif) {
                fill(survole ? "rgb(95, 182, 248)" : "rgb(122, 199, 255)");
            } else {
                fill(survole ? "rgb(198, 212, 224)" : "rgb(215, 226, 235)");
            }
            rect(zoneBtn.x, zoneBtn.y, zoneBtn.w, zoneBtn.h, 5);

            noStroke();
            textAlign(CENTER, CENTER);
            textStyle(BOLD);
            textSize(15);
            fill("rgb(0, 35, 62)");
            text(valeurTexte, zoneBtn.x, zoneBtn.y);
        } finally {
            pop();
        }
    }

    // Met à jour la visibilité de la fenêtre et dessine les réglages (Calque 5)
    afficher() {
        // Synchronise l'ouverture avec menu.js (5 = fenêtre des réglages)
        this.ouvert = (menu.feOuverte == 5);

        if (this.ouvert == true) {
            push();
            try {
                colorMode(RGB, 255);
                textFont("sans-serif");

                let z = this._getZonesBoutons();
                let survolFermer = verifContact(mouseX, mouseY, 0, 0, z.fermer.x, z.fermer.y, z.fermer.w, z.fermer.h);
                let survolFps = verifContact(mouseX, mouseY, 0, 0, z.fps.x, z.fps.y, z.fps.w, z.fps.h);
                let survolShake = verifContact(mouseX, mouseY, 0, 0, z.shake.x, z.shake.y, z.shake.w, z.shake.h);
                let survolSon = verifContact(mouseX, mouseY, 0, 0, z.son.x, z.son.y, z.son.w, z.son.h);
                let survolConsole = verifContact(mouseX, mouseY, 0, 0, z.console.x, z.console.y, z.console.w, z.console.h);

                cursor((survolFermer || survolFps || survolShake || survolSon || survolConsole) ? HAND : ARROW);

                // Voile sombre sur tout l'écran pour détacher la modale des calques inférieurs
                rectMode(CORNER);
                noStroke();
                fill(0, 0, 0, 175);
                rect(0, 0, width, height);

                // Fond principal totalement opaque et lisible
                fill(195, 230, 255);
                stroke("rgb(0, 65, 115)");
                strokeWeight(2);
                strokeJoin(ROUND);
                rectMode(CENTER);
                rect(width / 2, height / 2, 600, 500, 6);

                // Bandeau d'en-tête
                noStroke();
                fill(0, 93, 159);
                rect(width / 2, height / 2 - 219, 600, 60, 6, 6, 0, 0);

                // Titre centré dans l'en-tête
                textFont("sans-serif");
                textSize(28);
                textStyle(BOLD);
                textAlign(CENTER, CENTER);
                fill("white");
                text("RÉGLAGES", width / 2, height / 2 - 219);

                // Bouton "X" de fermeture en haut à gauche (isolé pour ne pas faire fuiter Police_8)
                push();
                try {
                    stroke(0);
                    strokeWeight(1.5);
                    strokeJoin(ROUND);
                    fill(survolFermer ? color(255, 232, 120) : color(255, 246, 178));
                    rectMode(CENTER);
                    rect(z.fermer.x, z.fermer.y, z.fermer.w, z.fermer.h, 4);

                    if (typeof Police_8 !== "undefined" && Police_8) {
                        textFont(Police_8);
                    } else {
                        textFont("sans-serif");
                    }
                    textStyle(BOLD);
                    textSize(20);
                    textAlign(CENTER, CENTER);
                    noStroke();
                    fill("black");
                    text("X", z.fermer.x, z.fermer.y);
                } finally {
                    pop();
                }

                // Options configurables
                this._dessinerLigneOption(
                    "Cadence d'affichage",
                    "Fréquence maximale de rafraîchissement du jeu",
                    affichageFPS + " FPS",
                    affichageFPS === 120,
                    z.fps
                );

                this._dessinerLigneOption(
                    "Tremblement d'écran",
                    "Secousse visuelle lorsqu'un ennemi frappe le rempart",
                    shakeActif ? "Activé" : "Désactivé",
                    shakeActif,
                    z.shake
                );

                this._dessinerLigneOption(
                    "Musique d'introduction",
                    "Lecture automatique du thème sonore pendant l'intro",
                    sonPlay ? "Activée" : "Désactivée",
                    sonPlay,
                    z.son
                );

                // Séparateur avant l'outil développeur
                push();
                try {
                    stroke("rgba(0, 65, 115, 0.3)");
                    strokeWeight(1.5);
                    strokeCap(ROUND);
                    line(width / 2 - 265, height / 2 + 115, width / 2 + 265, height / 2 + 115);
                } finally {
                    pop();
                }

                // Bouton console de commandes
                push();
                try {
                    textFont("sans-serif");
                    rectMode(CENTER);
                    stroke("rgb(0, 55, 95)");
                    strokeWeight(survolConsole ? 2 : 1.5);
                    strokeJoin(ROUND);
                    fill(survolConsole ? color(255, 232, 120) : color(255, 246, 178));
                    rect(z.console.x, z.console.y, z.console.w, z.console.h, 5);

                    noStroke();
                    textAlign(CENTER, CENTER);
                    textStyle(BOLD);
                    textSize(16);
                    fill("black");
                    text("Ouvrir la console (/ ou :)", z.console.x, z.console.y);
                } finally {
                    pop();
                }
            } finally {
                pop();
            }
        }
    }
}