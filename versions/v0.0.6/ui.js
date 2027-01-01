// Gère l'interface en jeu (jauges, pièces, textes flottants, cases de tourelles et pop-up système)
// Instanciée dans sketch.js (setup() et newGame()) sous le nom ui
class UI {
  constructor(
    habitantsReste,
    jeuStatut,
    vague,
    ennemisReste,
    pieces,
    magasinStatut
  ) {
    // Valeurs synchronisées à chaque frame dans jeu() de sketch.js avec vieMur, v.ennemisRestants et v.nVague
    this.habitantsReste = vieMurMax;
    this.ennemisReste = 0;
    this.vague = 1;
    this.texteVague = "";

    // États des transitions et de fin de partie
    this.debut = false;
    this.introOpa = 255;
    this.finOpa = 0;
    this.fin = false;
    this.verifFin = false;

    // Pièces du joueur synchronisées avec coins (sketch.js)
    this.pieces = 0;

    // Textes flottants des dégâts subis par les ennemis (remplis dans sketch.js, tourelles.js et ennemi.js)
    this.tabDegatsX = [];
    this.tabDegatsY = [];
    this.tabDegatsOpa = [];
    this.tabDegats = [];

    // Variables d'animation de la barre bleue (habitants / mur)
    this.vieAffichee = vieMurMax;
    this.vieFantome = vieMurMax;
    this.viePrecedente = vieMurMax;
    this.vieDepartFantome = vieMurMax;
    this.delaiFantome = 0;
    this.chronoFantome = 0;
    this.dureeAnimFantome = 24; // 0,4 s à 60 FPS
    this.flashDegatsMur = 0;

    // Variables d'animation de la barre rouge (ennemis restants)
    this.ennemisAffichesAnim = 0;
    this.ennemisFantome = 0;
    this.ennemisPrecedents = 0;
    this.ennemisDepartFantome = 0;
    this.delaiFantomeEnnemis = 0;
    this.chronoFantomeEnnemis = 0;
    this.dureeAnimFantomeEnnemis = 20;
    this.vaguePrecedenteBarre = 0;

    // Textes flottants des pièces gagnées à la mort d'un ennemi (remplis dans sketch.js, tourelles.js et ennemi.js)
    this.tabRewardsX = [];
    this.tabRewardsY = [];
    this.tabRewardsOpa = [];
    this.tabRewards = [];

    // Propriétés héritées du constructeur non utilisées
    this.jeuStatut = true;
    this.magasinStatut = false;

    // Variables de placement d'une tourelle ou d'une capacité achetée dans magasin.js
    this.caseSelect = null;
    this.placageTourelle = false; // true entre le clic sur "Fabriquer" et la pose sur une case valide dans sketch.js
    this.placageCapa = false;     // true entre le clic sur "Acheter" (capacité) et le clic sur un slot valide
    this.caseProcheX = 0;
    this.caseProcheY = 0;
    this.case = null;    // Ligne (1 à 8) du slot le plus proche du curseur pendant le placement
    this.colonne = 0;    // Colonne (0 à NB_COLONNES_TOURELLES - 1) de ce même slot
    this.distMin = 100000000000;
    this.caseDispo = false;

    // Coordonnées d'immobilisation et de clic du canon du joueur pendant le placement d'une capacité
    this.joueurCapaX = 900; // Recalculé avec largeurTerrain() - 100 dans afficherMonde()
    this.joueurCapaY = 550;

    // Opacité progressive (0 à 255) du texte et du bouton de fin de partie
    this.i = 0;

    this.popup = {
      actif: false,
      bloqueClicSuivant: false,
      titre: "",
      message: "",
      texteConfirmer: "Confirmer",
      texteAnnuler: "Annuler",
      onConfirmer: null,
      onAnnuler: null,
      anim: 0
    };
  }

  // Dessine les trois barres horizontales du bouton menu en haut à gauche
  iconeMenu(x, y) {
    push();

    stroke("black")
    strokeWeight(1.5)
    fill("black");
    line(x - 10, y + 8, x + 10, y + 8);
    line(x - 10, y, x + 10, y);
    line(x - 10, y - 8, x + 10, y - 8);

    pop();
  }

  // Dessine une icône de bouclier
  iconeBouclier(x, y) {
    push();

    translate(x, y);

    fill(100, 150, 220);
    stroke(30, 60, 120);
    strokeWeight(1);
    beginShape();
    vertex(0, -10);
    vertex(8, -7);
    vertex(8, 2);
    vertex(0, 10);
    vertex(-8, 2);
    vertex(-8, -7);
    endShape(CLOSE);
    stroke(255);
    line(0, -8, 0, 8);

    pop();
  }

  // Dessine une icône de pièce avec opacité réglable
  iconePiece(x, y, opa = 255) {
    iconePiece(x, y, opa);
  }

  // Dessine le carré autour d'un slot lors du placement d'une capacité selon son état :
  // - "possible"     : carré vert + 4 flèches vertes
  // - "max"          : carré jaune sans flèches
  // - "incompatible" : carré rouge sans flèches
  dessinerIndicateursQuatreCotes(cx, cy, largeurSlot, hauteurSlot, etat, survole) {
    push();

    let hw = largeurSlot / 2;
    let hh = hauteurSlot / 2;
    let pulsation = survole ? 0 : sin(chrono8 * 0.14) * 2.5;
    let ecart = 6 + pulsation;

    let couleurPrincipale;
    if (etat === "possible") {
      couleurPrincipale = survole ? color(34, 255, 110) : color(74, 222, 128);
    } else if (etat === "max") {
      couleurPrincipale = survole ? color(255, 238, 88) : color(250, 204, 21);
    } else {
      couleurPrincipale = survole ? color(255, 90, 90) : color(239, 68, 68);
    }

    // Contour du carré autour du slot
    rectMode(CENTER);
    noFill();
    stroke(couleurPrincipale);
    strokeWeight(survole ? 3 : 2.5);
    rect(cx, cy, largeurSlot, hauteurSlot, 4);

    // Les 4 flèches vertes ne s'affichent que si le placement est possible
    if (etat === "possible") {
      noStroke();
      fill(couleurPrincipale);

      let tailleTriangle = survole ? 6 : 5;
      let longueurBarre = survole ? 12 : 9;
      let epaisseurBarre = 2.5;

      // 1. Côté HAUT (pointe vers le bas)
      let yHaut = cy - hh - ecart;
      triangle(
        cx, yHaut + tailleTriangle,
        cx - tailleTriangle, yHaut - 1,
        cx + tailleTriangle, yHaut - 1
      );
      rect(cx, yHaut - 3, longueurBarre, epaisseurBarre, 1);

      // 2. Côté BAS (pointe vers le haut)
      let yBas = cy + hh + ecart;
      triangle(
        cx, yBas - tailleTriangle,
        cx - tailleTriangle, yBas + 1,
        cx + tailleTriangle, yBas + 1
      );
      rect(cx, yBas + 3, longueurBarre, epaisseurBarre, 1);

      // 3. Côté GAUCHE (pointe vers la droite)
      let xGauche = cx - hw - ecart;
      triangle(
        xGauche + tailleTriangle, cy,
        xGauche - 1, cy - tailleTriangle,
        xGauche - 1, cy + tailleTriangle
      );
      rect(xGauche - 3, cy, epaisseurBarre, longueurBarre, 1);

      // 4. Côté DROIT (pointe vers la gauche)
      let xDroit = cx + hw + ecart;
      triangle(
        xDroit - tailleTriangle, cy,
        xDroit + 1, cy - tailleTriangle,
        xDroit + 1, cy + tailleTriangle
      );
      rect(xDroit + 3, cy, epaisseurBarre, longueurBarre, 1);
    }

    pop();
  }

  // ============================================================
  // CALQUE 7 : POP-UP SYSTÈME (MODE DE JEU / CONFIRMATION)
  // ============================================================

  afficherPopup({
    titre = "Information",
    message = "",
    texteConfirmer = "Confirmer",
    texteAnnuler = "Annuler",
    onConfirmer = null,
    onAnnuler = null
  } = {}) {
    this.popup.titre = titre;
    this.popup.message = message;
    this.popup.texteConfirmer = texteConfirmer;
    this.popup.texteAnnuler = texteAnnuler;
    this.popup.onConfirmer = onConfirmer;
    this.popup.onAnnuler = onAnnuler;
    this.popup.anim = 0;
    this.popup.actif = true;
  }

  fermerPopup(confirme) {
    this.popup.actif = false;
    this.popup.bloqueClicSuivant = true; // Empêche mouseClicked() de tirer derrière le pop-up
    cursor(ARROW);
    if (confirme && typeof this.popup.onConfirmer === "function") {
      this.popup.onConfirmer();
    } else if (!confirme && typeof this.popup.onAnnuler === "function") {
      this.popup.onAnnuler();
    }
  }

  getDimensionsPopup() {
    const w = min(width - 40, 420);
    const h = 250;
    const cx = width / 2;
    const cy = height / 2;
    const btnW = (w - 60) / 2;
    const btnH = 40;
    const btnY = cy + h / 2 - 36;
    const gap = 12;

    return {
      w, h, cx, cy,
      btnAnnuler: { x: cx - btnW / 2 - gap / 2, y: btnY, w: btnW, h: btnH },
      btnConfirmer: { x: cx + btnW / 2 + gap / 2, y: btnY, w: btnW, h: btnH }
    };
  }

  sourisSurBouton(btn) {
    return (
      mouseX >= btn.x - btn.w / 2 &&
      mouseX <= btn.x + btn.w / 2 &&
      mouseY >= btn.y - btn.h / 2 &&
      mouseY <= btn.y + btn.h / 2
    );
  }

  // À appeler tout à la fin de draw() (Calque 7)
  dessinerPopup() {
    if (!this.popup.actif) return;

    this.popup.anim = lerp(this.popup.anim, 1, 0.22);
    const d = this.getDimensionsPopup();
    const surAnnuler = this.sourisSurBouton(d.btnAnnuler);
    const surConfirmer = this.sourisSurBouton(d.btnConfirmer);

    push();
    // Fond sombre semi-transparent
    rectMode(CORNER);
    noStroke();
    fill(0, 0, 0, 175 * this.popup.anim);
    rect(0, 0, width, height);

    // Animation de zoom léger à l'ouverture
    translate(d.cx, d.cy);
    scale(0.9 + 0.1 * this.popup.anim);
    translate(-d.cx, -d.cy);

    // Boîte principale
    rectMode(CENTER);
    fill(24, 24, 27);
    stroke(255, 255, 255, 30);
    strokeWeight(1.5);
    rect(d.cx, d.cy, d.w, d.h, 16);

    // Titre
    noStroke();
    fill(244, 244, 245);
    textAlign(CENTER, CENTER);
    textFont(Police_8);
    textStyle(BOLD);
    textSize(21);
    text(this.popup.titre, d.cx, d.cy - d.h / 2 + 40);

    // Ornement décoratif sous le titre
    const divY = d.cy - d.h / 2 + 68;
    strokeWeight(2);
    for (let i = 0; i < 60; i++) {
      const alpha = map(i, 0, 60, 230, 0);
      stroke(99, 102, 241, alpha);
      line(d.cx - 12 - i, divY, d.cx - 13 - i, divY);
      line(d.cx + 12 + i, divY, d.cx + 13 + i, divY);
    }

    noStroke();
    fill(99, 102, 241, 65);
    circle(d.cx, divY, 16);

    push();
    translate(d.cx, divY);
    rotate(PI / 4);
    fill(99, 102, 241);
    rect(0, 0, 7, 7, 1.5);
    pop();

    // Texte d'explication au centre
    fill(161, 161, 170);
    textStyle(NORMAL);
    textFont(Police_8);
    textSize(15);
    textLeading(22);
    text(this.popup.message, d.cx, d.cy - 2, d.w - 48, 95);

    // Bouton Annuler (gauche)
    fill(surAnnuler ? color(63, 63, 70) : color(39, 39, 42));
    rect(d.btnAnnuler.x, d.btnAnnuler.y, d.btnAnnuler.w, d.btnAnnuler.h, 10);
    fill(244, 244, 245);
    textFont(Police_8);
    textStyle(BOLD);
    textSize(14);
    text(this.popup.texteAnnuler, d.btnAnnuler.x, d.btnAnnuler.y);

    // Bouton Confirmer (droite)
    fill(surConfirmer ? color(79, 70, 229) : color(99, 102, 241));
    rect(d.btnConfirmer.x, d.btnConfirmer.y, d.btnConfirmer.w, d.btnConfirmer.h, 10);
    fill(255);
    textFont(Police_8);
    text(this.popup.texteConfirmer, d.btnConfirmer.x, d.btnConfirmer.y);

    cursor(surAnnuler || surConfirmer ? HAND : ARROW);
    pop();
  }

  // À appeler au tout début de mousePressed() dans sketch.js
  clicPopup() {
    if (!this.popup.actif) return false;

    const d = this.getDimensionsPopup();
    if (this.sourisSurBouton(d.btnConfirmer)) {
      this.fermerPopup(true);
    } else if (this.sourisSurBouton(d.btnAnnuler)) {
      this.fermerPopup(false);
    }
    return true; // Bloque les clics derrière le pop-up
  }

  // ============================================================
  // LOGIQUE DE FIN DE VAGUE / PASSAGE EN VAGUES INFINIES
  // ============================================================

  verifierConditionFin() {
    let aucuneVaguePrioritaire = (typeof CONFIG_VAGUES_PRIORITAIRES === "undefined" || CONFIG_VAGUES_PRIORITAIRES.length === 0);
    let nbVaguesTotal = (typeof CONFIG_VAGUES !== "undefined" && CONFIG_VAGUES.length > 0) ? CONFIG_VAGUES.length : 8;

    if ((aucuneVaguePrioritaire && v.nVague >= nbVaguesTotal && this.ennemisReste == 0 && !this.fin && vieMur >= 1) || this.verifFin == true) {
      this.verifFin = false;

      if (modeVague == 1) {
        this.fin = true;
        if (typeof victoireJeu !== "undefined" && victoireJeu) {
          victoireJeu.demarrer();
        }
      } else if (modeVague == 0) {
        this.fin = false;
        if (v.nVague <= nbVaguesTotal) {
          v.nVague = nbVaguesTotal;
        }
        modeVague = 2;
      } else if (modeVague == 2) {
        this.fin = false;
        if (typeof vInf !== "undefined" && vInf) {
          vInf.vagueInitie = false;
          vInf.update();
          v.pause = true;
          initSpawn(v.nVague, vInf.configVagueGEN, vInf.dernVDEV.delaiMin, vInf.dernVDEV.delaiMax);
        }
      }
    }
  }

  // ============================================================
  // CALQUE 0 : GRILLE DES 40 SLOTS (DESSINÉE SOUS LES TOURELLES AUTO)
  // ============================================================

  afficherSlots() {
    if (v.pause == true) {
      if (this.placageTourelle == true) {
        this.distMin = 10000000000;
      }

      for (let colonne = 0; colonne < NB_COLONNES_TOURELLES; colonne++) {
        for (let i = 1; i <= NB_LIGNES_TOURELLES; i++) {
          let slotX = xSlotTourelle(colonne);
          let slotY = ySlotTourelle(i);
          let slotLibre = (tabSlotsDispo.includes(cleSlot(colonne, i)) && slotCleDebloque(cleSlot(colonne, i)));

          push();
          rectMode(CENTER);
          strokeWeight(2);

          if (slotLibre) {
            // Case libre : or vif + 4 rivets (identique en pause et pendant le placement)
            fill("rgba(60, 48, 11, 0.59)");
            stroke("rgb(231, 177, 18)");
            rect(slotX + scrollTerrain, slotY, 40, 40, 3);

            fill("rgb(231, 177, 18)");
            strokeWeight(1);
            ellipse(slotX + scrollTerrain - 15, slotY - 15, 2, 2);
            ellipse(slotX + scrollTerrain - 15, slotY + 15, 2, 2);
            ellipse(slotX + scrollTerrain + 15, slotY - 15, 2, 2);
            ellipse(slotX + scrollTerrain + 15, slotY + 15, 2, 2);
          } else {
            // Case occupée : bronze mat sans rivets
            fill("rgba(34, 27, 12, 0.75)");
            stroke("rgb(132, 108, 62)");
            rect(slotX + scrollTerrain, slotY, 40, 40, 3);
          }
          pop();

          // Repère la case la plus proche du curseur pendant le placement d'une tourelle
          if (this.placageTourelle == true) {
            let d = dist(slotX + scrollTerrain, slotY, sourisMondeX(), sourisMondeY());
            if (d < this.distMin) {
              this.distMin = d;
              this.caseProcheX = slotX;
              this.caseProcheY = slotY;
              this.case = i;
              this.colonne = colonne;
            }
          }
        }
      }
    }
  }

  // ============================================================
  // CALQUE 2 : UI EN ESPACE MONDE (TEXTES FLOTTANTS & PRÉVISUALISATION DE POSE)
  // ============================================================

  afficherMonde() {
    this.joueurCapaX = largeurTerrain() - 100;
    this.joueurCapaY = 550;

    textStyle(NORMAL)

    // 1. Chiffres de dégâts flottants au-dessus des ennemis touchés
    for (let i = this.tabDegats.length - 1; i >= 0; i--) {
      if (this.tabDegatsOpa[i] > 0) {
        push();

        stroke(255, 34, 0, this.tabDegatsOpa[i] + 20);
        fill(255, 34, 0, this.tabDegatsOpa[i] + 20);
        textSize(20);
        textAlign(CENTER);
        textFont(Police_8);
        text(
          "-" + (Math.round(this.tabDegats[i] * 10) / 10),
          this.tabDegatsX[i] - 40 + scrollTerrain,
          this.tabDegatsY[i]
        );

        this.tabDegatsOpa[i] -= (100 / 60) * deltemps * vitJeu;
        this.tabDegatsY[i] -= 0.5 * deltemps * vitJeu;

        pop();
      } else {
        this.tabDegats.splice(i, 1);
        this.tabDegatsX.splice(i, 1);
        this.tabDegatsY.splice(i, 1);
        this.tabDegatsOpa.splice(i, 1);
      }
    }

    // 2. Gains de pièces flottants quand un ennemi meurt
    for (let i = this.tabRewards.length - 1; i >= 0; i--) {
      if (this.tabRewardsOpa[i] > 0) {
        push();

        stroke(255, 171, 0, this.tabRewardsOpa[i] + 20);
        fill(255, 171, 0, this.tabRewardsOpa[i] + 20);
        textSize(20);
        textAlign(CENTER);
        textFont(Police_8);
        text(
          "+" + this.tabRewards[i],
          this.tabRewardsX[i] + scrollTerrain,
          this.tabRewardsY[i] - 30
        );

        let largeurTexte = textWidth("+" + this.tabRewards[i]);
        iconePiece(
          this.tabRewardsX[i] + scrollTerrain + largeurTexte / 2 + 12,
          this.tabRewardsY[i] - 38,
          this.tabRewardsOpa[i] + 20
        );

        this.tabRewardsOpa[i] -= (100 / 60) * deltemps * vitJeu;
        this.tabRewardsY[i] -= 0.5 * deltemps * vitJeu;

        pop();
      } else {
        this.tabRewards.splice(i, 1);
        this.tabRewardsX.splice(i, 1);
        this.tabRewardsY.splice(i, 1);
        this.tabRewardsOpa.splice(i, 1);
      }
    }

    // 3. Prévisualisation jaune or haute contraste de la case libre survolée lors du placement
    if (this.placageTourelle == true) {
      push();

      if (this.case !== null && (tabSlotsDispo.includes(cleSlot(this.colonne, this.case)) && slotCleDebloque(cleSlot(this.colonne, this.case)))) {
        this.caseDispo = true;
        let survolX = xSlotTourelle(this.colonne) + scrollTerrain;
        let survolY = ySlotTourelle(this.case);

        rectMode(CENTER);

        // Halo externe doré pour faire ressortir la case sur l'herbe
        noFill();
        stroke(255, 205, 40, 120);
        strokeWeight(6);
        rect(survolX, survolY, 42, 42, 4);

        // Contour jaune or vif et épais + remplissage doré lumineux
        fill(255, 215, 50, 65);
        stroke(255, 226, 68);
        strokeWeight(3.5);
        rect(survolX, survolY, 40, 40, 3);

        // 4 rivets jaune or clair dans les coins
        noStroke();
        fill(255, 238, 115);
        ellipse(survolX - 15, survolY - 15, 2.5, 2.5);
        ellipse(survolX - 15, survolY + 15, 2.5, 2.5);
        ellipse(survolX + 15, survolY - 15, 2.5, 2.5);
        ellipse(survolX + 15, survolY + 15, 2.5, 2.5);
      } else {
        this.caseDispo = false;
      }

      pop();
    }

    // 4. Placement d'une capacité : carré vert/jaune/rouge autour des cibles possibles + bulle au survol
    if (this.placageCapa == true && typeof magasins !== "undefined" && magasins && magasins.capacitePlacee) {
      let typeCapa = magasins.capacitePlacee;
      let hasCapJoueur = (typeof capaciteJoueur !== "undefined" && capaciteJoueur);
      let nomCapa = (hasCapJoueur && capaciteJoueur.tabNiveauxNoms[typeCapa - 1]) || "Capacité";

      // 4a. Slots des tourelles automatiques déjà posées
      for (let k = 0; k < tabTourelles.length; k++) {
        let tourelle = tabTourelles[k];
        let cap = tabCapacites[k];
        if (!tourelle || !cap) continue;

        if (tourelle.craftTermine == true) {
          let slotX = xSlotTourelle(tourelle.colonne) + scrollTerrain;
          let slotY = ySlotTourelle(tourelle.position);
          let survole = verifContact(sourisMondeX(), sourisMondeY(), 0, 0, slotX, slotY, 46, 46) == true;
          let compatible = cap.estApplicable(typeCapa);
          let eligible = cap.peutAmeliorer(typeCapa);
          let etatSlot = !compatible ? "incompatible" : (eligible ? "possible" : "max");

          this.dessinerIndicateursQuatreCotes(slotX, slotY, 40, 40, etatSlot, survole);

          if (survole) {
            let nivActuel = cap.getNiveau(typeCapa);
            let label = "";
            let couleurBordure = color(74, 222, 128);

            if (etatSlot === "possible") {
              label = nomCapa + " : Niv. " + nivActuel + " → " + (nivActuel + 1);
              couleurBordure = color(74, 222, 128);
            } else if (etatSlot === "max") {
              label = nomCapa + " : MAX";
              couleurBordure = color(250, 204, 21);
            } else {
              label = nomCapa + " incompatible avec une tourelle automatique";
              couleurBordure = color(239, 68, 68);
            }

            push();
            textFont(Police_8);
            textSize(13);
            let wBox = textWidth(label) + 20;
            rectMode(CENTER);
            fill(25, 25, 32, 235);
            stroke(couleurBordure);
            strokeWeight(1.5);
            rect(slotX - 45 - wBox / 2, slotY, wBox, 26, 5);
            noStroke();
            fill(255);
            textAlign(CENTER, CENTER);
            text(label, slotX - 45 - wBox / 2, slotY);
            pop();
          }
        }
      }

      // 4b. Slot de la tourelle du joueur immobilisée en bas en (width - 100, 550)
      if (hasCapJoueur) {
        let jX = this.joueurCapaX + scrollTerrain;
        let jY = this.joueurCapaY;
        let survoleJoueur = verifContact(sourisMondeX(), sourisMondeY(), 0, 0, jX, jY, 64, 64) == true;
        let compatibleJoueur = capaciteJoueur.estApplicable(typeCapa);
        let eligibleJoueur = capaciteJoueur.peutAmeliorer(typeCapa);
        let etatJoueur = !compatibleJoueur ? "incompatible" : (eligibleJoueur ? "possible" : "max");

        this.dessinerIndicateursQuatreCotes(jX, jY, 58, 58, etatJoueur, survoleJoueur);

        if (survoleJoueur) {
          let nivActuel = capaciteJoueur.getNiveau(typeCapa);
          let label = "";
          let couleurBordure = color(74, 222, 128);

          if (etatJoueur === "possible") {
            label = "Joueur · " + nomCapa + " : Niv. " + nivActuel + " → " + (nivActuel + 1);
            couleurBordure = color(74, 222, 128);
          } else if (etatJoueur === "max") {
            label = "Joueur · " + nomCapa + " : MAX";
            couleurBordure = color(250, 204, 21);
          } else {
            label = nomCapa + " incompatible avec une tourelle de joueur";
            couleurBordure = color(239, 68, 68);
          }

          push();
          textFont(Police_8);
          textSize(13);
          let wBox = textWidth(label) + 20;
          rectMode(CENTER);
          fill(25, 25, 32, 235);
          stroke(couleurBordure);
          strokeWeight(1.5);
          rect(jX - 45 - wBox / 2, jY, wBox, 26, 5);
          noStroke();
          fill(255);
          textAlign(CENTER, CENTER);
          text(label, jX - 45 - wBox / 2, jY);
          pop();
        }
      }
    }
  }

  // ============================================================
  // CALQUE 3 : HUD PERMANENT (JAUGES, PIÈCES, VAGUE & BOUTONS)
  // ============================================================

  afficherHUD() {
    // 1. Barre bleue animée de vie du mur / habitants (liée à vieMur dans sketch.js)
    push();

    let dt = typeof deltemps !== "undefined" ? deltemps : 1;
    let habitantsActuels = vieMurMax > 0 ? constrain(this.habitantsReste, 0, vieMurMax) : 0;

    textStyle(NORMAL)

    // Détection d'une perte ou d'une restauration des habitants
    if (habitantsActuels < this.viePrecedente) {
      this.vieDepartFantome = max(this.vieFantome, this.vieAffichee);
      this.delaiFantome = 12;
      this.chronoFantome = 0;
      this.flashDegatsMur = 1;
    } else if (habitantsActuels > this.viePrecedente) {
      // Remplissage fluide lors d'une restauration (début de vague / soin)
      this.delaiFantome = 0;
      this.chronoFantome = this.dureeAnimFantome;
    }
    this.viePrecedente = habitantsActuels;

    // Glissement rapide de la jauge bleue principale
    if (abs(this.vieAffichee - habitantsActuels) > 0.05) {
      this.vieAffichee = lerp(this.vieAffichee, habitantsActuels, min(1, 0.24 * dt * vitJeu));
    } else {
      this.vieAffichee = habitantsActuels;
    }

    // Mise à jour de la traînée fantôme (délai puis easeOutCubic)
    if (habitantsActuels >= this.vieFantome) {
      this.vieFantome = this.vieAffichee;
    } else if (this.delaiFantome > 0) {
      this.delaiFantome -= 1 * dt * vitJeu;
    } else if (this.chronoFantome < this.dureeAnimFantome) {
      this.chronoFantome = min(this.chronoFantome + 1 * dt * vitJeu, this.dureeAnimFantome);
      let t = this.chronoFantome / this.dureeAnimFantome;
      let prog = typeof Easing === "function" ? Easing("easeOutCubic", t) : 1 - pow(1 - t, 3);
      this.vieFantome = lerp(this.vieDepartFantome, habitantsActuels, prog);
    } else {
      this.vieFantome = habitantsActuels;
    }

    if (this.flashDegatsMur > 0) {
      this.flashDegatsMur = max(0, this.flashDegatsMur - 0.06 * dt * vitJeu);
    }

    let ratioVie = vieMurMax > 0 ? constrain(this.vieAffichee / vieMurMax, 0, 1) : 0;
    let ratioFantomeVie = vieMurMax > 0 ? constrain(this.vieFantome / vieMurMax, 0, 1) : 0;
    let alerteCritique = ratioVie > 0 && ratioVie <= 0.25;
    let pulsCritique = alerteCritique ? 0.5 + 0.5 * sin(chrono8 * 0.22) : 0;

    let barreBleueW = 150;
    let barreBleueH = 20;
    let margeBleue = 2;
    let intBleueW = barreBleueW - margeBleue * 2;
    let intBleueH = barreBleueH - margeBleue * 2;
    let secousseBleueY = sin(this.flashDegatsMur * PI * 3) * 2.5 * this.flashDegatsMur;
    let barreBleueX = width - width / 3 - barreBleueW / 2;
    let barreBleueY = 30 - barreBleueH / 2 + secousseBleueY;

    // Libellé sous la barre
    noStroke();
    fill("rgb(215, 172, 0)");
    textFont(Police_5);
    textSize(15);
    textAlign(CENTER);
    text(Math.ceil(habitantsActuels) + " habitants", width - width / 3, 55);

    rectMode(CORNER);

    // Fond sombre
    fill("#231a1385");
    noStroke();
    rect(barreBleueX, barreBleueY, barreBleueW, barreBleueH, 4);

    // Traînée fantôme des dégâts récents (se vide de droite à gauche)
    let largFantomeBleue = intBleueW * ratioFantomeVie;
    if (largFantomeBleue > 0.5 && ratioFantomeVie > ratioVie) {
      fill(248, 232, 205, 205);
      rect(barreBleueX + margeBleue, barreBleueY + margeBleue, largFantomeBleue, intBleueH, 3);
    }

    // Barre bleue principale + reflet supérieur
    let largBleue = intBleueW * ratioVie;
    if (largBleue > 0.5) {
      let cBaseBleue = alerteCritique
        ? lerpColor(color(37, 99, 235), color(225, 55, 55), pulsCritique * 0.75)
        : color(37, 99, 235);
      let cRefletBleu = alerteCritique
        ? lerpColor(color(90, 145, 245), color(255, 135, 120), pulsCritique * 0.75)
        : color(90, 145, 245);

      fill(cBaseBleue);
      rect(barreBleueX + margeBleue, barreBleueY + margeBleue, largBleue, intBleueH, 3);

      fill(cRefletBleu);
      rect(barreBleueX + margeBleue, barreBleueY + margeBleue, largBleue, 5, 3);

      // Flash blanc d'impact au moment où le mur prend un coup
      if (this.flashDegatsMur > 0.01) {
        fill(255, 255, 255, 140 * this.flashDegatsMur);
        rect(barreBleueX + margeBleue, barreBleueY + margeBleue, largBleue, intBleueH, 3);
      }
    }

    // Bordure dorée (pulse en rouge-or si vie critique)
    noFill();
    stroke(
      alerteCritique
        ? lerpColor(color(215, 172, 0), color(255, 80, 70), pulsCritique)
        : color("rgb(215, 172, 0)")
    );
    strokeWeight(1.5);
    rect(barreBleueX, barreBleueY, barreBleueW, barreBleueH, 4);

    pop();

    // 2. Compteur de pièces en haut à gauche
    push();

    noStroke()
    iconePiece(80, 33, 255);

    textSize(20);
    textFont(Police_6);
    fill(255, 171, 0);
    textAlign(LEFT, CENTER);
    text(this.pieces, 95, 33);

    pop();

    // 3. Numéro de la vague en cours au centre (ou vague prioritaire si CONFIG_VAGUES_PRIORITAIRES est non vide)
    push();

    let vaguePrioActive = (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined" && Array.isArray(CONFIG_VAGUES_PRIORITAIRES) && CONFIG_VAGUES_PRIORITAIRES.length > 0)
      ? CONFIG_VAGUES_PRIORITAIRES[0]
      : null;

    let numeroVagueAffiche = vaguePrioActive ? vaguePrioActive.niveauAffiche : this.vague;
    this.texteVague = "Vague " + numeroVagueAffiche;
    let bulleTexte = (
      vaguePrioActive &&
      vaguePrioActive.type !== 1 &&
      vaguePrioActive.typeAffiche !== false &&
      vaguePrioActive.typeAffiche !== undefined &&
      String(vaguePrioActive.typeAffiche).trim() !== ""
    )
      ? String(vaguePrioActive.typeAffiche)
      : false;

    if (bulleTexte !== false) {
      textSize(23);
      textFont(Police_5);
      let largeurTitre = textWidth(this.texteVague);

      textSize(10.5);
      let paddingH = 12;
      let largeurBulle = textWidth(bulleTexte) + paddingH;
      let hauteurBulle = 20;
      let espacement = 7;

      let largeurTotale = largeurTitre + espacement + largeurBulle;
      let debutX = width / 2 - largeurTotale / 2;

      // Texte "Vague x"
      textSize(23);
      textAlign(LEFT, CENTER);
      fill("rgb(215, 172, 0)");
      textFont(Police_5);
      text(this.texteVague, debutX, 30);

      // Petite bulle à côté de "Vague x"
      let bulleX = debutX + largeurTitre + espacement + largeurBulle / 2;
      let bulleY = 30;

      let couleurFond = color(45, 95, 130, 230);
      let couleurBordure = color(135, 215, 255);
      let couleurTexte = color(238, 250, 255);

      if (vaguePrioActive.type === 2) {
        // Vague obsolète
        couleurFond = color(155, 85, 20, 235);
        couleurBordure = color(255, 195, 85);
        couleurTexte = color(255, 245, 220);
      } else if (vaguePrioActive.type === 3) {
        // Vague générée
        couleurFond = color(85, 48, 150, 235);
        couleurBordure = color(195, 150, 255);
        couleurTexte = color(245, 235, 255);
      }

      rectMode(CENTER);
      fill(couleurFond);
      stroke(couleurBordure);
      strokeWeight(1.3);
      rect(bulleX, bulleY, largeurBulle, hauteurBulle, 10);

      noStroke();
      fill(couleurTexte);
      textAlign(CENTER, CENTER);
      textSize(10.5);
      text(bulleTexte, bulleX, bulleY);
    } else {
      push();
      textSize(25);
      textFont(Police_5);
      textAlign(CENTER, CENTER);
      fill("rgb(215, 172, 0)");
      text(this.texteVague, width / 2, 30);
      pop();
    }

    textSize(15);
    textFont(Police_5);
    textAlign(CENTER);
    fill("rgb(215, 172, 0)");
    text("Tuez tous les ennemis !", width / 2, 55);

    pop();

    // 4. Barre rouge animée des ennemis restants dans la vague (ennemisReste / v.ennemisVague)
    push();

    let dtEnn = (typeof deltemps !== "undefined" ? deltemps : 1) * vitJeu;
    let totalVague = max(0, v.ennemisVague);
    let ennemisActuels = totalVague > 0 ? constrain(this.ennemisReste, 0, totalVague) : 0;

    // Réinitialisation propre lors d'un changement de vague ou d'un restart
    if (v.nVague !== this.vaguePrecedenteBarre || ennemisActuels > this.ennemisPrecedents) {
      this.vaguePrecedenteBarre = v.nVague;
      this.delaiFantomeEnnemis = 0;
      this.chronoFantomeEnnemis = this.dureeAnimFantomeEnnemis;
      if (ennemisActuels === 0) {
        this.ennemisAffichesAnim = 0;
        this.ennemisFantome = 0;
      }
    } else if (ennemisActuels < this.ennemisPrecedents) {
      // Déclenche la traînée fantôme lorsqu'un ennemi est vaincu
      this.ennemisDepartFantome = max(this.ennemisFantome, this.ennemisAffichesAnim);
      this.delaiFantomeEnnemis = 8;
      this.chronoFantomeEnnemis = 0;
    }
    this.ennemisPrecedents = ennemisActuels;

    // Glissement fluide de la barre rouge
    if (abs(this.ennemisAffichesAnim - ennemisActuels) > 0.05) {
      this.ennemisAffichesAnim = lerp(this.ennemisAffichesAnim, ennemisActuels, min(1, 0.26 * dtEnn));
    } else {
      this.ennemisAffichesAnim = ennemisActuels;
    }

    // Mise à jour de la traînée fantôme des ennemis
    if (ennemisActuels >= this.ennemisFantome) {
      this.ennemisFantome = this.ennemisAffichesAnim;
    } else if (this.delaiFantomeEnnemis > 0) {
      this.delaiFantomeEnnemis -= 1 * dtEnn;
    } else if (this.chronoFantomeEnnemis < this.dureeAnimFantomeEnnemis) {
      this.chronoFantomeEnnemis = min(this.chronoFantomeEnnemis + 1 * dtEnn, this.dureeAnimFantomeEnnemis);
      let t = this.chronoFantomeEnnemis / this.dureeAnimFantomeEnnemis;
      let prog = typeof Easing === "function" ? Easing("easeOutCubic", t) : 1 - pow(1 - t, 3);
      this.ennemisFantome = lerp(this.ennemisDepartFantome, ennemisActuels, prog);
    } else {
      this.ennemisFantome = ennemisActuels;
    }

    let ratioEnnemis = totalVague > 0 ? constrain(this.ennemisAffichesAnim / totalVague, 0, 1) : 0;
    let ratioFantomeEnnemis = totalVague > 0 ? constrain(this.ennemisFantome / totalVague, 0, 1) : 0;

    let barreRougeW = 150;
    let barreRougeH = 20;
    let margeRouge = 2;
    let intRougeW = barreRougeW - margeRouge * 2;
    let intRougeH = barreRougeH - margeRouge * 2;
    let barreRougeX = width / 3 - barreRougeW / 2;
    let barreRougeY = 30 - barreRougeH / 2;

    // Libellé sous la barre
    noStroke();
    textAlign(CENTER);
    textFont(Police_5);
    textSize(15);
    fill("rgb(215, 172, 0)");
    text(ennemisActuels + " ennemis", width / 3, 55);

    rectMode(CORNER);

    // Fond sombre
    fill("#231a1375");
    noStroke();
    rect(barreRougeX, barreRougeY, barreRougeW, barreRougeH, 4);

    // Traînée fantôme des ennemis fraîchement éliminés
    let largFantomeRouge = intRougeW * ratioFantomeEnnemis;
    if (largFantomeRouge > 0.5 && ratioFantomeEnnemis > ratioEnnemis) {
      fill(255, 220, 190, 200);
      rect(barreRougeX + margeRouge, barreRougeY + margeRouge, largFantomeRouge, intRougeH, 3);
    }

    // Barre rouge principale + reflet supérieur (ancrée à gauche)
    let largRouge = intRougeW * ratioEnnemis;
    if (largRouge > 0.5) {
      fill(220, 38, 38);
      rect(barreRougeX + margeRouge, barreRougeY + margeRouge, largRouge, intRougeH, 3);

      fill(238, 92, 92);
      rect(barreRougeX + margeRouge, barreRougeY + margeRouge, largRouge, 5, 3);
    }

    // Bordure dorée
    noFill();
    stroke("rgb(215, 172, 0)");
    strokeWeight(1.5);
    rect(barreRougeX, barreRougeY, barreRougeW, barreRougeH, 4);

    pop();

    // 5. Notifications en bas à gauche des minerais ramassés (gérées dans minerai.js)
    if (typeof mineraiGestion !== "undefined" && mineraiGestion) {
      push();
      
      for (let i = 0; i < mineraiGestion.notificationMineraisRamasses.length; i++) {
        textAlign(LEFT);
        textFont(Police_8);
        textSize(15);
        noStroke();
        fill("grey");
        text(mineraiGestion.notificationMineraisRamasses[i], 10, height - 15 * (i + 1));
      }
      pop();
    }

    // 6. Bouton central Play / Restart sous le titre (clic géré dans mouseClicked() de sketch.js)
    push();

    strokeWeight(1.5);
    stroke("black");
    fill(125, 97, 65);
    rectMode(CORNER);
    rect(width / 2 - 20, 70, 40, 40, 2);

    if (v.pause == true && this.fin == false) {
      iconePlay(width / 2, 90);
    } else if (this.fin == false) {
      iconeRestart(width / 2, 90);
    }

    pop();

    // 7. Petites têtes dessinées à côté des jauges habitants (à droite) et ennemis (à gauche)
    push();

    rectMode(CENTER);
    strokeWeight(1);
    stroke("black");
    fill(255, 220, 180);
    rect(width - width / 3 + 90, 30, 20, 20, 2);

    noStroke();
    fill("black");
    circle(width - width / 3 + 86, 27, 2);
    circle(width - width / 3 + 94, 27, 2);

    stroke("black");
    strokeWeight(1.5);
    line(width - width / 3 + 85, 35, width - width / 3 + 95, 35);

    rectMode(CENTER);
    strokeWeight(1);
    stroke("black");
    fill(120, 0, 30);
    rect(width / 3 - 90, 30, 20, 20, 2);

    noStroke();
    fill(255, 0, 0);
    circle(width / 3 - 94, 27, 3);

    strokeWeight(1.5);
    stroke(255, 0, 0);
    line(width / 3 - 88, 24, width / 3 - 84, 28);
    line(width / 3 - 84, 24, width / 3 - 88, 28);

    strokeWeight(1.5);
    stroke(255, 255, 255);
    line(width / 3 - 95, 35, width / 3 - 85, 33);

    pop();

    // 8. Bouton du menu latéral (menu.js) en haut à gauche
    push();

    strokeWeight(1.5);
    stroke("black");
    fill(125, 97, 65);
    rectMode(CORNER);
    rect(20, 20, 40, 40, 2);
    this.iconeMenu(40, 40);

    pop();

    // 9. Bandeaux d'aide fixes en bas de l'écran (non soumis au zoom du monde)
    if (this.placageTourelle == true) {
      push();
      rectMode(CENTER);
      fill(20, 20, 28, 225);
      stroke(212, 175, 55);
      strokeWeight(1.5);
      rect(width / 2, height - 24, 520, 30, 6);
      noStroke();
      fill(255, 234, 128);
      textAlign(CENTER, CENTER);
      textFont(Police_8);
      textSize(14);
      text("Cliquez sur une case libre pour poser la tourelle (Échap pour annuler)", width / 2, height - 24);
      pop();
    } else if (this.placageCapa == true && typeof magasins !== "undefined" && magasins && magasins.capacitePlacee) {
      push();
      rectMode(CENTER);
      fill(20, 20, 28, 225);
      stroke(212, 175, 55);
      strokeWeight(1.5);
      rect(350, height - 24, 590, 30, 6);
      noStroke();
      fill(255, 234, 128);
      textAlign(CENTER, CENTER);
      textFont(Police_8);
      textSize(13.5);
      text("Cliquez sur une tourelle ou sur votre canon en bas (Échap pour annuler)", 350, height - 24);
      pop();
    }
  }

  // Alias complet conservé par compatibilité
  afficher() {
    this.verifierConditionFin();
    this.afficherSlots();
    this.afficherMonde();
    this.afficherHUD();
  }
}

// Dessine le triangle "Play" dans le bouton central quand la vague est en pause
function iconePlay(x, y) {
  push();
  translate(x, y);
  noStroke();
  fill(0);
  triangle(-5, -7, -5, 7, 7, 0);
  pop();
}

// Dessine la flèche circulaire "Restart" dans le bouton central quand le jeu n'est pas en pause
function iconeRestart(x, y) {
  push();
  translate(x, y);
  noFill();
  stroke(0);
  strokeWeight(2);
  arc(0, 0, 14, 14, QUARTER_PI, TWO_PI - QUARTER_PI);

  push();
  rotate(TWO_PI - QUARTER_PI);
  translate(7, 0);
  rotate(HALF_PI);
  noStroke();
  fill(0);
  triangle(3, 0, -1, -3, -1, 3);
  pop();

  pop();
}

// Dessine une pièce d'or avec opacité réglable (pour le compteur en haut et les gains flottants)
function iconePiece(x, y, opa = 255) {
  push();
  translate(x, y);
  fill(255, 200, 0, opa);
  stroke(180, 130, 0, opa);
  strokeWeight(1.5);
  circle(0, 0, 20);
  noFill();
  stroke(180, 130, 0, opa);
  strokeWeight(1);
  circle(0, 0, 12);
  stroke(180, 130, 0, opa);
  strokeWeight(1.5);
  line(0, -4, 0, 4);
  pop();
}