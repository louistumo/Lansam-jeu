class cycleJourNuit {
    constructor() {
        this.statut = 1
        this.texteStatut = "Jour"

        this.heure = 14
        this.multiplicateur = 0.1

        this.heureNuit = 0
        this.heureJour = 8
        this.heureTemps = 0

        this.limiteOpaJour = 0
        this.limiteOpaNuit = 70
        this.limiteOpaTemps = 0
        this.frontOpa = 30

        this.midJour = 8
        this.midNuit = 4
        this.midTemps = 0

        this.ennemisModifies = [2]
        this.MODIFS_ENNEMIS_J = [
            {
                ennemiType: 2,
                vitesseX: 10 / 2.5,
                vieM: 30,
                pieces: 20,
                degatsM: 20,
                get image() { return imgLG; }
            },
        ];
        this.MODIFS_ENNEMIS_N = [
            {
                ennemiType: 2,
                vitesseX: 5 / 2.5,
                vieM: 45,
                pieces: 25,
                degatsM: 25,
                get image() { return imgLGnuit; }
            },
        ];

        this.MODIFS_ENNEMIS_ACT;

        this.opaRect = 0
    }





    // Dessine une icône de soleil centrée en (x, y) de dimensions (w, h)
    iconeJour(x, y, w, h = w) {
        push();
        translate(x, y);
        scale(w / 100, h / 100);

        // 1. Rayons autour du soleil
        stroke(235, 145, 15);
        strokeWeight(5);
        strokeCap(ROUND);
        for (let i = 0; i < 8; i++) {
            let angle = (TWO_PI / 8) * i;
            let x1 = cos(angle) * 31;
            let y1 = sin(angle) * 31;
            let x2 = cos(angle) * 43;
            let y2 = sin(angle) * 43;
            line(x1, y1, x2, y2);
        }

        // 2. Disque solaire principal
        fill(255, 204, 35);
        stroke(215, 125, 10);
        strokeWeight(3);
        circle(0, 0, 46);

        // 3. Reflet lumineux supérieur gauche
        noStroke();
        fill(255, 242, 145, 190);
        arc(-2, -2, 34, 34, PI, PI + HALF_PI);

        pop();
    }

    // Dessine une icône de croissant de lune et étoiles centrée en (x, y) de dimensions (w, h)
    iconeNuit(x, y, w, h = w) {
        push();
        translate(x, y);
        scale(w / 100, h / 100);

        // 1. Croissant de lune tracé par deux arcs de cercle (compatible p5.js 1.x et 2.x)
        fill(245, 226, 130);
        stroke(195, 165, 65);
        strokeWeight(3);
        strokeJoin(ROUND);

        let x1 = -4, y1 = 0, r1 = 36;
        let x2 = 14, y2 = -2, r2 = 30;
        let dx = x2 - x1;
        let dy = y2 - y1;
        let d = Math.hypot(dx, dy);
        let a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
        let hInter = sqrt(max(0, r1 * r1 - a * a));
        let xm = x1 + (a * dx) / d;
        let ym = y1 + (a * dy) / d;

        // Pointes supérieure (P1) et inférieure (P2) du croissant
        let p1x = xm + (hInter * dy) / d;
        let p1y = ym - (hInter * dx) / d;
        let p2x = xm - (hInter * dy) / d;
        let p2y = ym + (hInter * dx) / d;

        let angExt1 = atan2(p1y - y1, p1x - x1);
        let angExt2 = atan2(p2y - y1, p2x - x1);
        if (angExt2 > angExt1) angExt2 -= TWO_PI;

        let angInt2 = atan2(p2y - y2, p2x - x2);
        let angInt1 = atan2(p1y - y2, p1x - x2);
        if (angInt1 < angInt2) angInt1 += TWO_PI;

        beginShape();
        let nbSegments = 24;
        for (let i = 0; i <= nbSegments; i++) {
            let ang = lerp(angExt1, angExt2, i / nbSegments);
            vertex(x1 + cos(ang) * r1, y1 + sin(ang) * r1);
        }
        for (let i = 1; i < nbSegments; i++) {
            let ang = lerp(angInt2, angInt1, i / nbSegments);
            vertex(x2 + cos(ang) * r2, y2 + sin(ang) * r2);
        }
        endShape(CLOSE);

        // 2. Deux petites étoiles scintillantes à 4 branches à droite du croissant
        noStroke();
        fill(255, 248, 200);

        let etoiles = [
            { cx: 20, cy: -12, rExt: 9, rInt: 3 },
            { cx: 29, cy: 10, rExt: 6, rInt: 2 }
        ];

        for (let e of etoiles) {
            beginShape();
            for (let i = 0; i < 8; i++) {
                let r = i % 2 === 0 ? e.rExt : e.rInt;
                let angle = (PI / 4) * i;
                vertex(e.cx + cos(angle) * r, e.cy + sin(angle) * r);
            }
            endShape(CLOSE);
        }

        pop();
    }





    cycleCont() {
        this.heure += (this.multiplicateur / 60) * deltemps * vitJeu;

        if (this.heure >= 24) {
            this.heure -= 24
        }

        if (this.heure >= 22 || this.heure < 6) {
            this.statut = 2

            if (this.heure >= 22) {
                this.heureNuit = this.heure - 22
                this.heureTemps = this.heure - 22
            } else if (this.heure < 6) {
                this.heureNuit = this.heure + 2
                this.heureTemps = this.heure + 2
            }

            this.limiteOpaTemps = this.limiteOpaNuit
            this.midTemps = this.midNuit
        } else if (this.heure >= 6) {
            this.statut = 1

            this.heureJour = 22 - this.heure
            this.heureTemps = 22 - this.heure

            this.limiteOpaTemps = this.limiteOpaJour
            this.midTemps = this.midJour
        }

        if (this.statut == 1) {
            this.texteStatut = "Jour"
        } else if (this.statut == 2) {
            this.texteStatut = "Nuit"
        }
    }

    effetsEnnemis() {
        if (this.statut == 1) {
            this.MODIFS_ENNEMIS_ACT = this.MODIFS_ENNEMIS_J
        } else if (this.statut == 2) {
            this.MODIFS_ENNEMIS_ACT = this.MODIFS_ENNEMIS_N
        }

        for (let i = 0; i < v.tabEnnemi.length; i++) {
            for (let a = 0; a < this.ennemisModifies.length; a++) {
                if (v.tabEnnemi[i].type == this.ennemisModifies[a]) {
                    let ancVieDepart = v.tabEnnemi[i].vieDepart

                    v.tabEnnemi[i].vitX = this.MODIFS_ENNEMIS_ACT[a].vitesseX
                    v.tabEnnemi[i].vieDepart = this.MODIFS_ENNEMIS_ACT[a].vieM
                    v.tabEnnemi[i].vie += (this.MODIFS_ENNEMIS_ACT[a].vieM - ancVieDepart)
                    v.tabEnnemi[i].coins = this.MODIFS_ENNEMIS_ACT[a].pieces
                    v.tabEnnemi[i].degats = this.MODIFS_ENNEMIS_ACT[a].degatsM
                    v.tabEnnemi[i].spriteEnnemi = this.MODIFS_ENNEMIS_ACT[a].image
                }
            }
        }
    }

    eclairage() {
        push();

        if (this.heureTemps <= this.midTemps) {
            this.opaRect = this.frontOpa + ((this.limiteOpaTemps - this.frontOpa) * this.heureTemps / this.midTemps)
        } else {
            this.opaRect = this.frontOpa + ((this.limiteOpaTemps - this.frontOpa) * (2 * this.midTemps - this.heureTemps) / this.midTemps)
        }

        rectMode(CENTER);
        noStroke();
        fill(0, 0, 0, 255 * this.opaRect / 100)
        rect(width / 2, height / 2, width, height)

        textAlign(RIGHT, CENTER)
        fill("rgb(215, 172, 0)")
        textFont(Police_5);
        textSize(30)
        text(this.texteStatut + " · " + Math.floor(this.heure) + " h", width - 20, 30)

        if (this.statut == 1) {
            this.iconeJour(width - 155, 30, 25)
        } else if (this.statut == 2) {
            this.iconeNuit(width - 155, 30, 25)
        }

        pop()
    }
}