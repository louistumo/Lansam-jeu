class Credits {
    constructor() {
        this.ouvert = false;

        // État du défilement et de la scrollbar
        this.scrollY = 0;
        this.maxScroll = 0;
        this.enTrainDeScroller = false;
        this.offsetSourisThumb = 0;
        this.dernierRelacheScroll = -1000;
        this.vitesseMolette = 0.6;

        this.texteCredits = [
            {
                type: "embleme",
                titre: "LANSAM",
                sousTitre: "LE DERNIER REMPART",
                mention: "CHAPITRE I  •  LA LIBÉRATION DE LA CITADELLE"
            },
            { type: "espace", hauteur: 45 },

            { type: "chapitre", titre: "CRÉATION & DIRECTION" },
            {
                type: "duo",
                role: "Créateurs du Jeu",
                noms: ["Azorio", "Batniplayer", "Livolant"]
            },
            {
                type: "duo",
                role: "Conception & Game Design",
                noms: ["Azorio", "Livolant"]
            },
            {
                type: "duo",
                role: "Univers & Narration de Lansam",
                noms: ["Azorio"]
            },
            { type: "espace", hauteur: 35 },

            { type: "chapitre", titre: "PROGRAMMATION & SYSTÈMES" },
            {
                type: "duo",
                role: "Architecture & Moteur de Jeu",
                noms: ["Azorio", "Batniplayer"]
            },
            {
                type: "duo",
                role: "Intelligence des Hordes & Vagues",
                noms: ["Azorio", "Batniplayer"]
            },
            {
                type: "duo",
                role: "Arsenal, Tourelles & Capacités",
                noms: ["Azorio", "Batniplayer"]
            },
            {
                type: "duo",
                role: "Génération du Terrain & Cycle Jour/Nuit",
                noms: ["Azorio"]
            },
            {
                type: "duo",
                role: "Système de Sauvegarde & Console",
                noms: ["Azorio"]
            },
            { type: "espace", hauteur: 35 },

            { type: "chapitre", titre: "DIRECTION ARTISTIQUE & CINÉMATIQUES" },
            {
                type: "duo",
                role: "Décors, Effets Atmosphériques & Lumière",
                noms: ["Azorio", "Livolant"]
            },
            {
                type: "duo",
                role: "Cinématiques d'Introduction & de Fin",
                noms: ["Azorio"]
            },
            {
                type: "duo",
                role: "Interface & Identité Visuelle",
                noms: ["Azorio", "Livolant"]
            },
            { type: "espace", hauteur: 35 },

            { type: "chapitre", titre: "BANDE ORIGINALE & AMBIANCE SONORE" },
            {
                type: "centre",
                role: "Thème d'Introduction & Ambiances de Bataille",
                noms: ["Sélection Musicale — Royaume de Lansam"]
            },
            { type: "espace", hauteur: 35 },

            { type: "chapitre", titre: "TECHNOLOGIES & REMERCIEMENTS" },
            {
                type: "colonnes",
                titre: "OUTILS & BIBLIOTHÈQUES",
                colonnes: [
                    ["JavaScript ES6+", "p5.js & p5.sound", "HTML5 Canvas"],
                    ["Rendu Procédural 2D", "Architecture Modulaire", "Testeurs & Soutiens"]
                ]
            },
            { type: "espace", hauteur: 40 },

            {
                type: "citation",
                texte: "« Tant qu'il restera une pierre debout et un cœur vaillant sur le rempart, l'aube finira toujours par vaincre la nuit d'Ombrane. »",
                auteur: "Chroniques Royales de Lansam"
            },
            { type: "espace", hauteur: 70 },

            {
                type: "final",
                titre: "MERCI D'AVOIR JOUÉ",
                sousTitre: "Votre nom restera gravé dans la légende du Dernier Rempart"
            }
        ];
    }

    // Découpe un texte en lignes selon une largeur maximale (compatible p5.js 1.x et 2.x)
    _decouperLignes(texte, maxLarg) {
        const mots = String(texte || "").split(/\s+/);
        const lignes = [];
        let ligneCourante = "";

        for (let mot of mots) {
            if (!mot) continue;
            let essai = ligneCourante ? ligneCourante + " " + mot : mot;
            if (ligneCourante && textWidth(essai) > maxLarg) {
                lignes.push(ligneCourante);
                ligneCourante = mot;
            } else {
                ligneCourante = essai;
            }
        }
        if (ligneCourante) lignes.push(ligneCourante);
        return lignes;
    }

    // Mesure chaque bloc une fois pour synchroniser exactement la hauteur totale et le rendu
    _mesurerBloc(bloc, clipW) {
        push();
        let res = { bloc, h: 36 };

        switch (bloc.type) {
            case "embleme":
                res.h = 132;
                break;

            case "chapitre":
                res.h = 54;
                break;

            case "duo": {
                const maxRoleW = clipW / 2 - 32;
                textFont("sans-serif");
                textStyle(NORMAL);
                textSize(12.5);
                const lignesRole = this._decouperLignes(bloc.role || "", maxRoleW);
                const noms = Array.isArray(bloc.noms) ? bloc.noms : [];
                const hRole = max(0, lignesRole.length - 1) * 17;
                const hNoms = max(0, noms.length - 1) * 21;
                res.lignesRole = lignesRole;
                res.h = max(hRole, hNoms) + 34;
                break;
            }

            case "centre": {
                const noms = Array.isArray(bloc.noms) ? bloc.noms : [];
                res.h = 30 + max(1, noms.length) * 21;
                break;
            }

            case "colonnes": {
                const cols = Array.isArray(bloc.colonnes) ? bloc.colonnes : [];
                let maxLignes = 1;
                for (let col of cols) {
                    if (Array.isArray(col) && col.length > maxLignes) {
                        maxLignes = col.length;
                    }
                }
                res.h = 40 + maxLignes * 21;
                break;
            }

            case "citation": {
                const boxW = min(500, clipW - 44);
                textFont("Georgia");
                textStyle(ITALIC);
                textSize(13.5);
                const lignesTexte = this._decouperLignes(bloc.texte || "", boxW - 44);
                const boxH = 66 + max(0, lignesTexte.length - 1) * 19;
                res.boxW = boxW;
                res.boxH = boxH;
                res.lignesTexte = lignesTexte;
                res.h = boxH + 14;
                break;
            }

            case "final":
                res.h = 118;
                break;

            case "espace":
                res.h = bloc.hauteur || 35;
                break;

            default:
                res.h = 36;
                break;
        }

        pop();
        return res;
    }

    // Calcule la géométrie complète de la fenêtre, de la zone de défilement et de la scrollbar
    _obtenirGeometrie() {
        const modalW = 600;
        const modalH = 500;
        const modalX = width / 2 - modalW / 2;
        const modalY = height / 2 - modalH / 2;

        const headerY = height / 2 - 219;
        const headerH = 60;
        const headerBottom = headerY + headerH / 2;

        const clipX = modalX + 2;
        const clipY = headerBottom + 1;
        const clipH = (modalY + modalH - 2) - clipY;

        const trackW = 12;
        const trackX = modalX + modalW - 8 - trackW;
        const trackY = clipY + 10;
        const trackH = clipH - 20;

        const clipW = (trackX - 6) - clipX;
        const cx = clipX + clipW / 2;

        const padHaut = 22;
        const padBas = 26;
        const blocsMesures = [];
        let hauteurContenu = padHaut;

        for (let bloc of this.texteCredits) {
            const mesure = this._mesurerBloc(bloc, clipW);
            blocsMesures.push(mesure);
            hauteurContenu += mesure.h;
        }
        hauteurContenu += padBas;

        this.maxScroll = max(0, hauteurContenu - clipH);
        this.scrollY = constrain(this.scrollY, 0, this.maxScroll);

        let thumbH = 0;
        let courseMax = 0;
        let thumbY = trackY;

        if (this.maxScroll > 0) {
            const ratioVisible = constrain(clipH / hauteurContenu, 0, 1);
            thumbH = max(36, trackH * ratioVisible);
            courseMax = trackH - thumbH;
            thumbY = trackY + (this.scrollY / this.maxScroll) * courseMax;
        }

        return {
            modalW,
            modalH,
            modalX,
            modalY,
            headerY,
            headerH,
            headerBottom,
            clipX,
            clipY,
            clipW,
            clipH,
            cx,
            padHaut,
            trackX,
            trackY,
            trackW,
            trackH,
            thumbY,
            thumbH,
            courseMax,
            maxScroll: this.maxScroll,
            blocsMesures
        };
    }

    _estSurFermer(mx, my) {
        return verifContact(mx, my, 0, 0, width / 2 - 270, height / 2 - 220, 40, 40) == true;
    }

    _estSurThumb(mx, my, geom) {
        if (geom.maxScroll <= 0) return false;
        return (
            mx >= geom.trackX &&
            mx <= geom.trackX + geom.trackW &&
            my >= geom.thumbY &&
            my <= geom.thumbY + geom.thumbH
        );
    }

    _estSurTrack(mx, my, geom) {
        if (geom.maxScroll <= 0) return false;
        return (
            mx >= geom.trackX &&
            mx <= geom.trackX + geom.trackW &&
            my >= geom.trackY &&
            my <= geom.trackY + geom.trackH
        );
    }

    // Appelée dans mousePressed() de sketch.js
    verifierClic(mx, my) {
        if (!this.ouvert) return false;

        const geom = this._obtenirGeometrie();
        if (geom.maxScroll <= 0) return true;

        if (this._estSurThumb(mx, my, geom)) {
            this.enTrainDeScroller = true;
            this.offsetSourisThumb = my - geom.thumbY;
            return true;
        }

        if (this._estSurTrack(mx, my, geom)) {
            // Un clic direct sur le rail place immédiatement le curseur sous la souris
            // et permet de maintenir le clic pour continuer à glisser
            const newThumbY = constrain(
                my - geom.thumbH / 2,
                geom.trackY,
                geom.trackY + geom.courseMax
            );
            const ratio = geom.courseMax > 0 ? (newThumbY - geom.trackY) / geom.courseMax : 0;
            this.scrollY = constrain(ratio * geom.maxScroll, 0, geom.maxScroll);
            this.enTrainDeScroller = true;
            this.offsetSourisThumb = geom.thumbH / 2;
            return true;
        }

        return true;
    }

    // Appelée dans mouseDragged() de sketch.js
    gererGlissement(my = mouseY) {
        if (!this.ouvert || !this.enTrainDeScroller) return;

        const geom = this._obtenirGeometrie();
        if (geom.courseMax <= 0) return;

        const newThumbY = constrain(
            my - this.offsetSourisThumb,
            geom.trackY,
            geom.trackY + geom.courseMax
        );
        const ratio = (newThumbY - geom.trackY) / geom.courseMax;
        this.scrollY = constrain(ratio * geom.maxScroll, 0, geom.maxScroll);
    }

    // Appelée dans mouseReleased() de sketch.js
    relacherClic() {
        if (this.enTrainDeScroller) {
            this.enTrainDeScroller = false;
            this.dernierRelacheScroll = millis();
        }
    }

    // Appelée dans mouseWheel() de sketch.js
    gererScroll(event) {
        if (!this.ouvert) return false;

        const geom = this._obtenirGeometrie();
        if (geom.maxScroll <= 0) return true;

        const delta = (event && typeof event.delta === "number")
            ? event.delta
            : ((event && typeof event.deltaY === "number") ? event.deltaY : 0);

        this.scrollY = constrain(this.scrollY + delta * this.vitesseMolette, 0, geom.maxScroll);
        return true;
    }

    // Intercepte tous les clics lorsque la modale des crédits est ouverte (Calque 5)
    gererClic(mx, my) {
        if (!this.ouvert) return false;

        // Ignore le mouseClicked() déclenché juste après un glissement de scrollbar
        if (millis() - this.dernierRelacheScroll < 80) {
            return true;
        }

        // Bouton "X" de fermeture en haut à gauche de la fenêtre
        if (this._estSurFermer(mx, my)) {
            jouerSonClic();
            this.enTrainDeScroller = false;
            cursor(ARROW);
            feOuvrir(6);
            return true;
        }

        // Bloque tous les clics derrière la fenêtre des crédits
        return true;
    }

    gerer() {
        const etaitOuvert = this.ouvert;
        this.ouvert = (menu.feOuverte == 6);

        if (this.ouvert && !etaitOuvert) {
            this.scrollY = 0;
            this.enTrainDeScroller = false;
        } else if (!this.ouvert && etaitOuvert) {
            this.enTrainDeScroller = false;
            cursor(ARROW);
        }

        if (this.ouvert) {
            this.afficher();
        }
    }

    _dessinerBloc(mesure, yHaut, cx) {
        const bloc = mesure.bloc;
        const hBloc = mesure.h;

        push();
        noStroke();
        textAlign(CENTER, CENTER);

        if (bloc.type === "embleme") {
            const yCentre = yHaut + hBloc * 0.5;

            textFont("sans-serif");
            textStyle(BOLD);
            textSize(10.5);
            fill(30, 75, 115);
            text(bloc.mention || "", cx, yCentre - 42);

            textFont("Georgia");
            textStyle(BOLD);
            textSize(46);
            fill(255, 255, 255, 150);
            text(bloc.titre, cx + 1.5, yCentre - 4.5);
            fill(0, 52, 96);
            text(bloc.titre, cx, yCentre - 6);

            textSize(14.5);
            fill(0, 93, 159);
            text(bloc.sousTitre, cx, yCentre + 28);

            stroke(0, 93, 159, 170);
            strokeWeight(1.4);
            line(cx - 190, yCentre + 48, cx - 16, yCentre + 48);
            line(cx + 16, yCentre + 48, cx + 190, yCentre + 48);
            noStroke();
            fill(0, 93, 159);
            quad(cx, yCentre + 42, cx + 6, yCentre + 48, cx, yCentre + 54, cx - 6, yCentre + 48);
        } else if (bloc.type === "chapitre") {
            const yTitre = yHaut + 24;

            textFont("Georgia");
            textStyle(BOLD);
            textSize(14.5);
            fill(0, 93, 159);
            text(bloc.titre, cx, yTitre);

            stroke(0, 93, 159, 145);
            strokeWeight(1);
            line(cx - 180, yTitre + 16, cx - 10, yTitre + 16);
            line(cx + 10, yTitre + 16, cx + 180, yTitre + 16);
            noStroke();
            fill(0, 93, 159, 200);
            quad(cx, yTitre + 12, cx + 4, yTitre + 16, cx, yTitre + 20, cx - 4, yTitre + 16);
        } else if (bloc.type === "duo") {
            const yDepart = yHaut + 16;
            const gouttiere = 18;

            textFont("sans-serif");
            textStyle(NORMAL);
            textAlign(RIGHT, CENTER);
            textSize(12.5);
            fill(30, 75, 115);
            const lignesRole = mesure.lignesRole || [bloc.role || ""];
            for (let i = 0; i < lignesRole.length; i++) {
                text(lignesRole[i], cx - gouttiere, yDepart + i * 17);
            }

            textFont("Georgia");
            textStyle(BOLD);
            textAlign(LEFT, CENTER);
            textSize(14.5);
            fill(15, 32, 52);
            const noms = bloc.noms || [];
            for (let i = 0; i < noms.length; i++) {
                text(noms[i], cx + gouttiere, yDepart + i * 21);
            }
        } else if (bloc.type === "centre") {
            const yDepart = yHaut + 14;

            textFont("sans-serif");
            textStyle(NORMAL);
            textAlign(CENTER, CENTER);
            textSize(12);
            fill(30, 75, 115);
            text(bloc.role || "", cx, yDepart);

            textFont("Georgia");
            textStyle(BOLD);
            textSize(14.5);
            fill(15, 32, 52);
            const noms = bloc.noms || [];
            for (let i = 0; i < noms.length; i++) {
                text(noms[i], cx, yDepart + 22 + i * 21);
            }
        } else if (bloc.type === "colonnes") {
            const yTitre = yHaut + 14;

            textFont("sans-serif");
            textStyle(BOLD);
            textAlign(CENTER, CENTER);
            textSize(11.5);
            fill(30, 75, 115);
            text(bloc.titre || "", cx, yTitre);

            const cols = bloc.colonnes || [];
            const nbCols = cols.length;
            if (nbCols > 0) {
                const largeurTotale = nbCols > 1 ? min(480, (nbCols - 1) * 240) : 0;
                const pasX = nbCols > 1 ? largeurTotale / (nbCols - 1) : 0;
                const startX = nbCols > 1 ? cx - largeurTotale / 2 : cx;

                textFont("Georgia");
                textStyle(NORMAL);
                textSize(14);
                fill(15, 32, 52);
                for (let c = 0; c < nbCols; c++) {
                    const colX = startX + c * pasX;
                    const lignes = cols[c] || [];
                    for (let l = 0; l < lignes.length; l++) {
                        text(lignes[l], colX, yTitre + 28 + l * 21);
                    }
                }
            }
        } else if (bloc.type === "citation") {
            const boxW = mesure.boxW;
            const boxH = mesure.boxH;
            const boxTop = yHaut + 7;
            const boxCy = boxTop + boxH / 2;

            rectMode(CENTER);
            fill(225, 244, 255);
            stroke(0, 93, 159, 120);
            strokeWeight(1.2);
            rect(cx, boxCy, boxW, boxH, 8);

            noStroke();
            textAlign(CENTER, CENTER);
            textFont("Georgia");
            textStyle(ITALIC);
            textSize(13.5);
            fill(15, 32, 52);
            const lignesTexte = mesure.lignesTexte || [];
            for (let i = 0; i < lignesTexte.length; i++) {
                text(lignesTexte[i], cx, boxTop + 20 + i * 19);
            }

            textStyle(BOLD);
            textFont("sans-serif");
            textSize(11);
            fill(30, 75, 115);
            text("—  " + (bloc.auteur || ""), cx, boxTop + 20 + max(0, lignesTexte.length - 1) * 19 + 26);
        } else if (bloc.type === "final") {
            const yCentre = yHaut + hBloc * 0.5;

            stroke(0, 93, 159, 165);
            strokeWeight(1.2);
            line(cx - 175, yCentre - 38, cx + 175, yCentre - 38);
            line(cx - 175, yCentre + 38, cx + 175, yCentre + 38);

            noStroke();
            textAlign(CENTER, CENTER);
            textFont("Georgia");
            textStyle(BOLD);
            fill(0, 52, 96);
            textSize(24);
            text(bloc.titre, cx, yCentre - 10);

            textStyle(ITALIC);
            fill(30, 75, 115);
            textSize(13);
            text(bloc.sousTitre, cx, yCentre + 16);
        }

        pop();
    }

    afficher() {
        // Sécurité si le bouton souris a été relâché hors de la fenêtre du navigateur
        if (this.enTrainDeScroller && !mouseIsPressed) {
            this.relacherClic();
        }

        const geom = this._obtenirGeometrie();
        const survolFermer = this._estSurFermer(mouseX, mouseY);
        const survolThumb = this._estSurThumb(mouseX, mouseY, geom);
        const survolTrack = this._estSurTrack(mouseX, mouseY, geom);

        push();
        textFont("sans-serif");

        cursor((this.enTrainDeScroller || survolFermer || survolThumb || survolTrack) ? HAND : ARROW);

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
        rect(width / 2, height / 2, geom.modalW, geom.modalH, 6);

        // Zone des crédits découpée (clipping) pour rester à l'intérieur de la modale
        push();
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.rect(geom.clipX, geom.clipY, geom.clipW, geom.clipH);
        ctx.clip();

        let curseurY = geom.clipY + geom.padHaut - this.scrollY;
        for (let mesure of geom.blocsMesures) {
            if (curseurY + mesure.h >= geom.clipY - 20 && curseurY <= geom.clipY + geom.clipH + 20) {
                this._dessinerBloc(mesure, curseurY, geom.cx);
            }
            curseurY += mesure.h;
        }

        // Fondus discrets en haut et en bas lorsque du contenu dépasse
        const hFondu = 24;
        if (this.scrollY > 2) {
            const gHaut = ctx.createLinearGradient(0, geom.clipY, 0, geom.clipY + hFondu);
            gHaut.addColorStop(0, "rgba(195, 230, 255, 1)");
            gHaut.addColorStop(1, "rgba(195, 230, 255, 0)");
            ctx.fillStyle = gHaut;
            ctx.fillRect(geom.clipX, geom.clipY, geom.clipW, hFondu);
        }
        if (this.scrollY < geom.maxScroll - 2) {
            const yBas = geom.clipY + geom.clipH - hFondu;
            const gBas = ctx.createLinearGradient(0, yBas, 0, geom.clipY + geom.clipH);
            gBas.addColorStop(0, "rgba(195, 230, 255, 0)");
            gBas.addColorStop(1, "rgba(195, 230, 255, 1)");
            ctx.fillStyle = gBas;
            ctx.fillRect(geom.clipX, yBas, geom.clipW, hFondu);
        }

        ctx.restore();
        pop();

        // Scrollbar verticale à droite
        if (geom.maxScroll > 0) {
            rectMode(CORNER);

            // Rail
            fill(155, 200, 235);
            stroke(0, 65, 115, 95);
            strokeWeight(1);
            rect(geom.trackX, geom.trackY, geom.trackW, geom.trackH, 6);

            // Curseur (thumb)
            noStroke();
            if (this.enTrainDeScroller) {
                fill(0, 65, 115);
            } else if (survolThumb) {
                fill(0, 118, 198);
            } else {
                fill(0, 93, 159);
            }
            rect(geom.trackX + 1, geom.thumbY + 1, geom.trackW - 2, max(20, geom.thumbH - 2), 5);

            // Trois petits traits de préhension au centre du curseur
            const gripCx = geom.trackX + geom.trackW / 2;
            const gripCy = geom.thumbY + geom.thumbH / 2;
            stroke(220, 240, 255, 190);
            strokeWeight(1);
            line(gripCx - 2.5, gripCy - 4, gripCx + 2.5, gripCy - 4);
            line(gripCx - 2.5, gripCy, gripCx + 2.5, gripCy);
            line(gripCx - 2.5, gripCy + 4, gripCx + 2.5, gripCy + 4);
        }

        // Bandeau d'en-tête
        noStroke();
        fill(0, 93, 159);
        rectMode(CENTER);
        rect(width / 2, geom.headerY, geom.modalW, geom.headerH, 6, 6, 0, 0);

        // Séparateur net sous l'en-tête
        stroke("rgb(0, 65, 115)");
        strokeWeight(1.5);
        line(geom.modalX, geom.headerBottom, geom.modalX + geom.modalW, geom.headerBottom);

        // Contour externe net de la fenêtre
        noFill();
        stroke("rgb(0, 65, 115)");
        strokeWeight(2);
        rect(width / 2, height / 2, geom.modalW, geom.modalH, 6);

        // Titre centré dans l'en-tête
        noStroke();
        textSize(28);
        textStyle(BOLD);
        textAlign(CENTER, CENTER);
        fill("white");
        text("Crédits", width / 2, geom.headerY);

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

        pop();
    }
}