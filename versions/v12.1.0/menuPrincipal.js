class MenuPrincipal {
    constructor() {
        this.nlp = false;
        this.ouvert = false;
        this.actionEnCours = false;

        this.initialiserDetectionTouche();
        this.initialiserDetectionClic();
        this.initialiserSurvolSouris();

        this.bTitres = ["Aide", "Paramètres", "Crédits", "Sauvegarder", "Charger la sauvegarde", "Journal"];
        this.bFen = [3, 5, 6, "sauvegarder", "charger", "journal"];
    }

    ouvrir() {
        this.ouvert = true;
        feOuvrir(0);
    }

    fermer() {
        this.ouvert = false;
        if (this.nlp) {
            this.nlp = false;
            loop();
        }
    }

    afficher() {
        if (this.ouvert == true) {
            push();

            rectMode(CENTER);
            stroke(0);
            strokeWeight(1.5);
            fill("rgb(167, 210, 255)");
            rect(width / 2, height / 2 - 25, 350, (50 * this.bTitres.length - 10) + 90);

            fill("rgb(56, 152, 255)");
            noStroke();
            rect(width / 2, height / 2 - (50 * this.bTitres.length - 10 + 70) / 2, 330, 50);

            textAlign(CENTER, CENTER);
            textFont(Police_8);
            textSize(30);
            fill("rgb(0, 0, 0)");
            text("MENU", width / 2, height / 2 - (50 * this.bTitres.length - 10 + 65) / 2);

            let separation = 0;
            let medianeHaut;
            let medianeBas;

            if (this.bTitres.length % 2 === 0) {
                separation = 25;
                medianeBas = this.bTitres.length / 2;
                medianeHaut = medianeBas + 1;
            } else {
                medianeBas = (this.bTitres.length + 1) / 2;
                medianeHaut = medianeBas;
            }

            for (let b = 0; b < this.bTitres.length; b++) {
                const pos = b + 1;
                let ajout;

                if (pos <= medianeBas) {
                    const valAb = medianeBas - pos;
                    ajout = -(separation + valAb * 50);
                } else {
                    const valAb = pos - medianeHaut;
                    ajout = separation + valAb * 50;
                }

                rectMode(CENTER);
                if (verifContact(mouseX, mouseY, 0, 0, width / 2, height / 2 + ajout, 310, 40)) {
                    fill("rgb(46, 102, 162)");
                } else {
                    fill("rgb(24, 78, 135)");
                }
                rect(width / 2, height / 2 + ajout, 310, 40);

                textAlign(CENTER, CENTER);
                textSize(20);
                fill("rgb(209, 231, 255)");
                text(this.bTitres[b].toUpperCase(), width / 2, height / 2 + ajout);
            }

            pop();

            // On fige la boucle APRÈS avoir dessiné le menu et restauré l'état graphique
            if (!this.nlp) {
                this.nlp = true;
                noLoop();
            }
        }
    }

    initialiserSurvolSouris() {
        // Permet de rafraîchir le survol des boutons même quand draw() est figé par noLoop()
        window.addEventListener("mousemove", () => {
            if (this.ouvert && this.nlp) {
                redraw();
            }
        });
    }

    initialiserDetectionClic() {
        window.addEventListener("click", async (event) => {
            if (!this.ouvert || this.actionEnCours) return;
            // Les fenêtres du journal et des mises à jour gèrent leurs propres clics
            if (event.target.closest?.("[data-lansam]")) return;

            event.stopImmediatePropagation();

            // Ferme le menu si le clic est en dehors du cadre principal
            if (!verifContact(mouseX, mouseY, 0, 0, width / 2, height / 2 - 25, 350, (50 * this.bTitres.length - 10) + 90)) {
                jouerSonClic();

                this.fermer();
                return;
            }

            let separation = 0;
            let medianeHaut;
            let medianeBas;

            if (this.bTitres.length % 2 === 0) {
                separation = 25;
                medianeBas = this.bTitres.length / 2;
                medianeHaut = medianeBas + 1;
            } else {
                medianeBas = (this.bTitres.length + 1) / 2;
                medianeHaut = medianeBas;
            }

            for (let b = 0; b < this.bTitres.length; b++) {
                const pos = b + 1;
                let ajout;

                if (pos <= medianeBas) {
                    const valAb = medianeBas - pos;
                    ajout = -(separation + valAb * 50);
                } else {
                    const valAb = pos - medianeHaut;
                    ajout = separation + valAb * 50;
                }

                if (verifContact(mouseX, mouseY, 0, 0, width / 2, height / 2 + ajout, 310, 40)) {
                    if (typeof this.bFen[b] === "number") {
                        jouerSonClic();
                        feOuvrir(this.bFen[b]);
                        this.fermer();
                    } else if (this.bFen[b] === "journal") {
                        jouerSonClic();
                        this.fermer();
                        window.LansamJournal.ouvrir();
                    } else if (this.bFen[b] === "sauvegarder") {
                        jouerSonClic();
                        if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde) {
                            this.actionEnCours = true;
                            try {
                                const res = await gestionSauvegarde.sauvegarderTout(vInf, true);
                                if (res) {
                                    sauvegardeJeu = res;
                                    this.fermer();
                                }
                            } finally {
                                this.actionEnCours = false;
                            }
                        }
                    } else if (this.bFen[b] === "charger") {
                        jouerSonClic();
                        if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde) {
                            this.actionEnCours = true;
                            try {
                                const res = await gestionSauvegarde.chargerDepuisFichier();
                                if (res) {
                                    sauvegardeJeu = res;
                                    this.fermer();
                                }
                            } finally {
                                this.actionEnCours = false;
                            }
                        }
                    }
                    break;
                }
            }
        }, true);
    }

    initialiserDetectionTouche() {
        window.addEventListener("keydown", (event) => {
            if (event.repeat) return;

            if (event.key === "Escape") {
                if (this.actionEnCours) return;

                // Évite d'ouvrir le menu principal si une autre fenêtre, un placement ou une pop-up est déjà actif
                if (!this.ouvert && (
                    (typeof menu !== "undefined" && menu && menu.feOuverte !== 0) ||
                    (typeof ui !== "undefined" && ui && (ui.placageTourelle || ui.placageCapa || (ui.popup && ui.popup.actif))) ||
                    (typeof commandes !== "undefined" && commandes && commandes.consoleOuvert) ||
                    (typeof popUpMigrationOuvert !== "undefined" && popUpMigrationOuvert)
                )) {
                    return;
                }

                if (this.ouvert) {
                    this.fermer();
                } else {
                    this.ouvrir();
                }
            }
        });
    }
}