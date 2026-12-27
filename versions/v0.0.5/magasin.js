// Gère l'interface du magasin latéral (achat/fabrication des tourelles, capacités et inventaire des ressources)
// Instancié dans sketch.js sous le nom magasins
class Magasin {
  constructor(tabNoms, tabDegats, tabPrix, tabPrixCapa, tabSlotsDispo, tabTempsCraft) {
    // Tableaux parallèles remplis par verifierAchat() pour l'infobulle des minerais requis par chaque tourelle
    this.tabRequisNb = [];
    this.tabRequisTy = [];

    // Données du catalogue transmises depuis sketch.js (noms, dégâts, coûts tourelles [Acier, Diamant], prix de base capacités en pièces, cases Y libres)
    this.tabNoms = tabNoms;
    this.tabDegats = tabDegats;
    this.tabPrix = tabPrix;
    this.tabPrixCapa = tabPrixCapa;
    this.tabSlotsDispo = tabSlotsDispo;
    this.tabTempsCraft = tabTempsCraft;
    this.ouvertTour = false;
    this.ouvertCapa = false;

    // Résumés courts affichés sous le nom de chaque capacité dans le magasin
    this.tabResumeCapa = ["+10% dégâts / niv", "Chance de folie"];
    this.achatsCapa = [0, 0];
    this.stockCapa = [0, 0]; // Nombre de capacités achetées et non encore placées par type

    // Variables de défilement vertical du panneau et de sa barre de scroll (offsetX/curseurX gèrent en réalité l'axe Y)
    this.scrollY = 0;
    this.posY = 0;
    this.enTrainDeScroller = false;
    this.offsetX = 0;
    this.barreX = width - 15;
    this.barreLargeur = 8;
    this.margeSupplementaire = 20;
    this.verif = false;

    this.i = 0;

    // Identifiant (1 à 8) de la tourelle en cours d'achat, en attente de placement sur la grille (ui.js)
    this.tourellePlacee = null;

    // Identifiant (1 à N) de la capacité en cours de placement sur un slot (ui.js)
    this.capacitePlacee = null;

    // Onglet actif dans le magasin de tourelles : 1 = "Tourelles", 2 = "Ressources"
    this.ongletOuvert = 1;
  }

  // Calcule la hauteur totale occupée par la liste des articles selon le magasin ouvert
  getLargeurTotaleMax() {
    if (this.ouvertCapa) {
      let nbCapa = (typeof capaciteJoueur !== "undefined" && capaciteJoueur)
        ? capaciteJoueur.tabNiveauxNoms.length
        : 2;
      return nbCapa * 200 + 100;
    }
    return this.tabNoms.length * 200 + 100;
  }

  // Calcule la hauteur visible de la zone défilable à l'écran
  getLargeurDisponible() {
    return height - 100;
  }

  // Ajoute la marge inférieure à la hauteur totale du contenu
  getLargeurTotaleAvecMarge() {
    return this.getLargeurTotaleMax() + this.margeSupplementaire;
  }

  // Détermine la valeur négative minimale de scrollY (butée basse du défilement)
  getLimiteScrollMax() {
    let total = this.getLargeurTotaleAvecMarge();
    let dispo = this.getLargeurDisponible();
    let limite = -(total - dispo);
    return limite < 0 ? limite : 0;
  }

  // Calcule la proportion de contenu visible (entre 10% et 100%) pour dimensionner le curseur de la scrollbar
  getRatioVisibilite() {
    return constrain(this.getLargeurDisponible() / this.getLargeurTotaleAvecMarge(), 0.1, 1);
  }

  // Vérifie s'il existe au moins une cible (joueur ou tourelle posée) pouvant recevoir la capacité d'index donné
  existeCiblePourCapacite(index) {
    let typeCapa = index + 1;
    if (typeof capaciteJoueur !== "undefined" && capaciteJoueur && capaciteJoueur.peutAmeliorer(typeCapa)) {
      return true;
    }
    if (typeof tabCapacites !== "undefined" && Array.isArray(tabCapacites)) {
      for (let k = 0; k < tabCapacites.length; k++) {
        if (tabCapacites[k] && tabCapacites[k].peutAmeliorer(typeCapa) && tabCapacites[k].tourelle.craftTermine == true) {
          return true;
        }
      }
    }
    return false;
  }

  // Renvoie le prix actuel de la capacité d'index donné
  getPrixCapacite(index) {
    if (index < 0 || index >= this.tabPrixCapa.length) return Infinity;
    let nbAchats = this.achatsCapa[index] || 0;
    return this.tabPrixCapa[index] * (nbAchats + 1);
  }

  // Vérifie si le joueur peut acheter la capacité (assez de pièces et plafond non atteint si cible = joueur uniquement)
  peutAcheterCapacite(index) {
    if (index < 0 || index >= this.tabPrixCapa.length) return false;
    let cout = this.getPrixCapacite(index);
    if (coins < cout) return false;

    let typeCapa = index + 1;
    let cibleAutorisee = (typeof CIBLES_CAPACITES !== "undefined" && CIBLES_CAPACITES[index] !== undefined)
      ? CIBLES_CAPACITES[index]
      : 3;

    // Si la capacité ne s'applique qu'au joueur, on empêche d'en acheter plus que son niveau max
    if (cibleAutorisee === 1 && typeof capaciteJoueur !== "undefined" && capaciteJoueur) {
      let stockActuel = this.stockCapa[index] || 0;
      return (capaciteJoueur.getNiveau(typeCapa) + stockActuel) < capaciteJoueur.getNiveauMax(typeCapa);
    }

    return true;
  }

  // Vérifie si le joueur possède au moins 1 capacité en stock et qu'une cible valide existe sur le terrain
  peutPlacerCapacite(index) {
    if (index < 0 || index >= this.tabPrixCapa.length) return false;
    let stockActuel = this.stockCapa[index] || 0;
    return stockActuel > 0 && this.existeCiblePourCapacite(index);
  }

  // Achète immédiatement la capacité et l'ajoute au stock sans lancer le mode placement
  acheterCapacite(index) {
    if (!this.peutAcheterCapacite(index)) return false;

    let cout = this.getPrixCapacite(index);
    coins -= cout;
    this.achatsCapa[index] = (this.achatsCapa[index] || 0) + 1;
    this.stockCapa[index] = (this.stockCapa[index] || 0) + 1;
    return true;
  }

  // Annule un placement de tourelle ou de capacité en cours sans débiter le joueur
  annulerPlacement() {
    if (typeof ui !== "undefined" && ui) {
      ui.placageTourelle = false;
      ui.placageCapa = false;
      ui.caseDispo = false;
      ui.case = null;
      ui.colonne = 0;
    }
    this.tourellePlacee = null;
    this.capacitePlacee = null;
  }

  // Dessine le bouton rouge de fermeture "X" en haut à gauche du panneau latéral
  dessinerBoutonFermer() {
    push();

    noStroke();
    fill("red");
    rectMode(CENTER);
    rect(width - 220, 30, 40, 40, 3);
    textAlign(CENTER);
    textSize(20);
    fill("black");
    text("X", width - 220, 37);

    pop();
  }

  // Dessine la barre de défilement verticale si le contenu dépasse la hauteur disponible (variables *Largeur/*X utilisées sur l'axe Y)
  dessinerBarreScroll() {
    push();

    let largeurDisponible = this.getLargeurDisponible();
    let largeurTotaleAvecMarge = this.getLargeurTotaleAvecMarge();
    let limiteScrollMax = this.getLimiteScrollMax();
    let ratioVisibilite = this.getRatioVisibilite();

    if (largeurTotaleAvecMarge > largeurDisponible) {
      let barreY = 50;
      let barreLargeur = largeurDisponible;

      fill(50, 100);
      noStroke();
      rectMode(CORNER);
      rect(this.barreX, barreY, this.barreLargeur, barreLargeur, 4);

      let curseurLargeur = barreLargeur * ratioVisibilite;
      let progression = (limiteScrollMax !== 0) ? (this.scrollY / limiteScrollMax) : 0;
      let curseurX = barreY + (barreLargeur - curseurLargeur) * progression;

      if (
        this.enTrainDeScroller ||
        (mouseX >= this.barreX - 5 &&
          mouseX <= this.barreX + 15 &&
          mouseY >= curseurX &&
          mouseY <= curseurX + curseurLargeur)
      ) {
        fill(230, 255, 255);
      } else {
        fill(200, 230);
      }

      rect(this.barreX, curseurX, this.barreLargeur, curseurLargeur, 4);
    }

    pop();
  }

  // Affiche le panneau du magasin, ses onglets, les infobulles de coûts et la barre de défilement (appelée dans jeu() de sketch.js)
  afficher() {
    // Synchronise l'ouverture du magasin avec l'état de navigation de menu.js (2 = tourelles, 4 = capacités)
    if (menu.feOuverte == 2) {
      if (!this.ouvertTour) this.scrollY = 0;
      this.ouvertTour = true;
      this.ouvertCapa = false;
    } else if (menu.feOuverte == 4) {
      if (!this.ouvertCapa) this.scrollY = 0;
      this.ouvertTour = false;
      this.ouvertCapa = true;
    } else {
      this.ouvertTour = false;
      this.ouvertCapa = false;
    }

    // Ferme automatiquement le magasin et annule tout placement dès qu'une vague est lancée
    if (v.pause == false) {
      this.ouvertTour = false;
      this.ouvertCapa = false;
      this.annulerPlacement();
      if (menu.feOuverte == 2 || menu.feOuverte == 4) {
        menu.feOuverte = 0;
      }
    }

    // Masque le magasin pendant que le joueur place une tourelle sur une case (ui.placageTourelle dans ui.js)
    if (this.ouvertTour == true && ui.placageTourelle == false) {
      push();

      // Panneau latéral droit gris
      rectMode(RADIUS);
      fill("grey");
      rect(width - 100, 0, 150, height);
      rectMode(CORNER);

      if (this.ongletOuvert == 1) {
        // --- ONGLET 1 : CATALOGUE DES TOURELLES ---
        for (let i = 0; i < this.tabNoms.length; i++) {
          this.posY = ((200 * i) + (190 + this.scrollY));

          // Affichage du nom, des dégâts et de la ligne de prix (le détail des minerais requis apparaît au survol)
          fill(255, 234, 128);
          textFont(Police_8);
          textAlign(CENTER);
          textSize(20);
          text(this.tabNoms[i], width - 132.5, this.posY - 50);
          text("☠️ " + this.tabDegats[i], width - 132.5, this.posY - 25);
          text(this.tabPrix[i] + " ⛁", width - 132.5, this.posY);

          // Bouton "Fabriquer" (doré si le joueur possède assez de minerais, terne sinon)
          rectMode(CENTER);
          if (this.verifierAchat(i) == true) {
            fill(255, 234, 128);
          } else {
            fill("#c5be9a");
          }
          rect(width - 132.5, this.posY + 30, 100, 35, 3);
          fill("black");
          textFont(Police_8);
          text("Fabriquer", width - 132.5, this.posY + 36);

          // Zone de survol de l'article pour afficher l'infobulle des minerais requis
          let articleX = width - 187.5;
          let articleY = this.posY - 65;
          let articleW = 110;
          let articleH = 120;

          if (
            mouseX >= articleX &&
            mouseX <= articleX + articleW &&
            mouseY >= articleY &&
            mouseY <= articleY + articleH
          ) {
            if (this.tabRequisNb[i] && this.tabRequisTy[i]) {
              let nbMineraisDifferents = this.tabRequisNb[i].length;

              if (nbMineraisDifferents > 0) {
                let infoW = 120;
                let espacement = 10;
                let ligneH = 20;
                let infoH = espacement * 2 + (ligneH * nbMineraisDifferents);

                let infoX = width - 200 - infoW;
                let infoY = this.posY - infoH / 2 + 30;

                push();
                fill(40, 40, 40, 230);
                stroke(200);
                strokeWeight(2);
                rectMode(CORNER);
                rect(infoX, infoY, infoW, infoH, 8);

                noStroke();
                textAlign(LEFT, CENTER);
                textSize(14);

                for (let m = 0; m < nbMineraisDifferents; m++) {
                  let quantite = this.tabRequisNb[i][m];
                  let typeMineraiIndex = this.tabRequisTy[i][m];

                  if (mineraisJoueur[typeMineraiIndex] >= quantite) {
                    fill(255);
                  } else {
                    fill(255, 97, 97);
                  }
                  let texteY = infoY + espacement + (ligneH * m) + (ligneH / 2);
                  textFont(Police_8);

                  if (typeof imgMinerais !== "undefined" && imgMinerais[typeMineraiIndex]) {
                    imageMode(CENTER);
                    image(imgMinerais[typeMineraiIndex], infoX + 20, texteY, 15, 15);
                    text("x " + quantite, infoX + 35, texteY);
                  } else {
                    text("Minerai " + typeMineraiIndex + " : " + quantite, infoX + 10, texteY);
                  }
                }
                pop();
              }
            }
          }
        }
      } else if (this.ongletOuvert == 2) {
        // --- ONGLET 2 : INVENTAIRE DES RESSOURCES (mineraisJoueur et nomsMinerais de sketch.js) ---
        for (let mRange = 0; mRange < mineraisJoueur.length; mRange++) {
          fill(255, 234, 128);
          textAlign(LEFT);
          textFont(Police_8);
          text(mineraisJoueur[mRange] + "   " + nomsMinerais[mRange], width - 240, 75 + (mRange * 20) + this.scrollY);
        }
      }

      // Bouton rouge de fermeture "X" en haut à gauche du panneau
      this.dessinerBoutonFermer();

      // Boutons de navigation entre les onglets "Tourelles" et "Ressources" en bas de liste
      textSize(20);
      fill(255, 234, 128);
      rectMode(CENTER);
      rect(width - 187.5, 1800 + this.scrollY, 125, 40, 1);
      rect(width - 62.5, 1800 + this.scrollY, 125, 40, 1);
      textAlign(CENTER);
      textFont(Police_8);
      fill("black");
      text("Tourelles", width - 187.5, 1805 + this.scrollY);
      text("Ressources", width - 62.5, 1805 + this.scrollY);

      // Barre de défilement latérale
      this.dessinerBarreScroll();

      pop();
    } else if (this.ouvertCapa == true && ui.placageCapa == false) {
      push();

      // Panneau latéral droit gris
      rectMode(RADIUS);
      fill("grey");
      rect(width - 100, 0, 150, height);
      rectMode(CORNER);

      let hasCapJoueur = (typeof capaciteJoueur !== "undefined" && capaciteJoueur);
      let nbCapacites = hasCapJoueur ? capaciteJoueur.tabNiveauxNoms.length : 0;

      for (let i = 0; i < nbCapacites; i++) {
        this.posY = ((200 * i) + (190 + this.scrollY));
        let typeCapa = i + 1;
        let resume = this.tabResumeCapa[i] || "";
        let cout = this.getPrixCapacite(i);
        let stock = this.stockCapa[i] || 0;
        let achetable = this.peutAcheterCapacite(i);
        let placable = this.peutPlacerCapacite(i);

        // Affichage du nom, de l'effet, du coût actuel et du nombre de capacités en stock (achetées et non placées)
        fill(255, 234, 128);
        textAlign(CENTER);
        textFont(Police_8);
        textSize(20);
        text(capaciteJoueur.tabNiveauxNoms[i], width - 132.5, this.posY - 55);
        textSize(14);
        text("✨ " + resume, width - 132.5, this.posY - 32);
        textSize(19);
        text(cout + " ⛁", width - 132.5, this.posY - 9);

        fill(stock > 0 ? color(135, 225, 255) : color(220));
        textFont(Police_8);
        textSize(14);
        text("En stock : " + stock, width - 132.5, this.posY + 13);

        // Boutons "Acheter" (à gauche) et "Placer" (à droite)
        let btnY = this.posY + 42;
        let btnW = 92;
        let btnH = 34;
        let btnAcheterX = width - 183;
        let btnPlacerX = width - 82;

        rectMode(CENTER);

        // Bouton Acheter
        fill(achetable ? color(255, 234, 128) : color("#c5be9a"));
        rect(btnAcheterX, btnY, btnW, btnH, 3);
        fill("black");
        textFont(Police_8);
        textSize(16);
        text("Acheter", btnAcheterX, btnY + 5);

        // Bouton Placer (actif uniquement s'il y en a au moins 1 en stock et une cible disponible)
        fill(placable ? color(255, 234, 128) : color("#c5be9a"));
        rect(btnPlacerX, btnY, btnW, btnH, 3);
        fill("black");
        textFont(Police_8);
        textSize(16);
        text("Placer", btnPlacerX, btnY + 5);

        // Zone de survol de la carte pour afficher l'infobulle détaillée des niveaux (capacites.js)
        let articleX = width - 235;
        let articleY = this.posY - 72;
        let articleW = 205;
        let articleH = 136;

        if (
          mouseX >= articleX &&
          mouseX <= articleX + articleW &&
          mouseY >= articleY &&
          mouseY <= articleY + articleH
        ) {
          let valeursNiv = capaciteJoueur.valeursParType[typeCapa] || [];
          let desc = (capaciteJoueur.tabDescriptions && capaciteJoueur.tabDescriptions[i]) || "";
          let libelleCible = capaciteJoueur.getLibelleCible(typeCapa);
          let infoW = 220;
          let ligneH = 18;
          let infoH = 68 + valeursNiv.length * ligneH;
          let infoX = width - 260 - infoW;
          let infoY = constrain(this.posY - infoH / 2 + 10, 75, height - infoH - 15);

          push();
          fill(35, 35, 42, 240);
          stroke(212, 175, 55);
          strokeWeight(2);
          rectMode(CORNER);
          rect(infoX, infoY, infoW, infoH, 8);

          noStroke();
          fill(255, 234, 128);
          textAlign(LEFT, TOP);
          textFont(Police_8);
          textSize(12);
          text(desc, infoX + 10, infoY + 8, infoW - 20, 36);

          fill(130, 210, 255);
          textFont(Police_8);
          textSize(11.5);
          text("Cible : " + libelleCible, infoX + 10, infoY + 46);

          for (let niv = 0; niv < valeursNiv.length; niv++) {
            let yLigne = infoY + 66 + niv * ligneH;
            fill(235);
            let suffixe = (typeCapa == 1) ? "% dégâts" : "% folie";
            let prefixe = (typeCapa == 1) ? "+" : "";
            textFont(Police_8);
            text("Niv. " + (niv + 1) + " : " + prefixe + valeursNiv[niv] + suffixe, infoX + 12, yLigne);
          }
          pop();
        }
      }

      // Bouton rouge de fermeture "X" en haut à gauche du panneau
      this.dessinerBoutonFermer();

      // Barre de défilement latérale
      this.dessinerBarreScroll();

      pop();
    }
  }

  // Détecte le clic initial sur le curseur de la barre de défilement (appelée par mousePressed() dans sketch.js)
  verifierClic(mx, my) {
    if (!this.ouvertTour && !this.ouvertCapa) return;

    let largeurDisponible = this.getLargeurDisponible();
    let largeurTotaleAvecMarge = this.getLargeurTotaleAvecMarge();
    let limiteScrollMax = this.getLimiteScrollMax();
    let ratioVisibilite = this.getRatioVisibilite();

    if (largeurTotaleAvecMarge > largeurDisponible) {
      let barreY = 50;
      let barreLargeur = largeurDisponible;
      let curseurLargeur = barreLargeur * ratioVisibilite;
      let progression = (limiteScrollMax !== 0) ? (this.scrollY / limiteScrollMax) : 0;
      let curseurX = barreY + (barreLargeur - curseurLargeur) * progression;

      if (
        mx >= this.barreX - 5 &&
        mx <= this.barreX + 15 &&
        my >= curseurX &&
        my <= curseurX + curseurLargeur
      ) {
        this.enTrainDeScroller = true;
        this.offsetX = my - curseurX;
      }
    }
  }

  // Met à jour la position du défilement lors du glissement de la souris (appelée par mouseDragged() dans sketch.js)
  gererGlissement() {
    if ((this.ouvertTour || this.ouvertCapa) && this.enTrainDeScroller) {
      let largeurDisponible = this.getLargeurDisponible();
      let limiteScrollMax = this.getLimiteScrollMax();
      let ratioVisibilite = this.getRatioVisibilite();

      let barreY = 50;
      let barreLargeur = largeurDisponible;
      let curseurLargeur = barreLargeur * ratioVisibilite;
      let courseMax = barreLargeur - curseurLargeur;

      if (courseMax > 0) {
        let nouvelleSourisX = constrain(mouseY - this.offsetX, barreY, barreY + courseMax);
        let nouvelleProgression = (nouvelleSourisX - barreY) / courseMax;
        this.scrollY = nouvelleProgression * limiteScrollMax;
      }
    }
  }

  // Stoppe le glissement de la barre de défilement (appelée par mouseReleased() dans sketch.js)
  relacherClic() {
    this.enTrainDeScroller = false;
  }

  // Déclenche le mode placement dans ui.js si le joueur a les ressources pour acheter la tourelle demandée
  key(type) {
    if (typeof type === "string" && type.startsWith("achat") && !type.startsWith("achatCapa")) {
      let index = parseInt(type.substring(5), 10) - 1;

      if (!isNaN(index) && index >= 0 && index < this.tabPrix.length && this.verifierAchat(index) === true) {
        ui.placageTourelle = true;
        this.tourellePlacee = index + 1;
      }
    }
  }

  // Gère l'achat immédiat ("achatCapaX") ou l'entrée en mode placement ("placerCapaX")
  keyCapa(type) {
    if (typeof type !== "string") return;

    if (type.startsWith("achatCapa")) {
      let index = parseInt(type.substring(9), 10) - 1;
      if (!isNaN(index)) {
        this.acheterCapacite(index);
      }
    } else if (type.startsWith("placerCapa")) {
      let index = parseInt(type.substring(10), 10) - 1;
      if (!isNaN(index) && this.peutPlacerCapacite(index)) {
        ui.placageCapa = true;
        this.capacitePlacee = index + 1;
      }
    }
  }

  // Instancie la tourelle et sa Capacite associée sur le slot choisi (ui.colonne, ui.case), déduit son coût en minerais et quitte le mode placement
  placerTourelle() {
    if (this.tourellePlacee >= 1 && this.tourellePlacee <= 8 && ui.case !== null) {
      let index = this.tourellePlacee - 1;

      let nouvelleTourelle = new Tourelle(this.tourellePlacee, ui.case, ui.colonne);
      tabTourelles.push(nouvelleTourelle);
      tabCapacites.push(new Capacite(2, ui.case, nouvelleTourelle));

      let prix = this.tabPrix[index];
      for (let a = 0; a < mineraisJoueur.length; a++) {
        if (prix[a] > 0) {
          mineraisJoueur[a] -= prix[a];
        }
      }
    }

    ui.placageTourelle = false;
    this.tourellePlacee = null;
  }

  // Applique une capacité déjà achetée (en stock) sur le joueur ("joueur") ou une tourelle ("tourelle", indexTourelle)
  placerCapacite(cibleType, indexTourelle = -1) {
    console.log(indexTourelle)
    if (!this.capacitePlacee) return false;

    let indexCapa = this.capacitePlacee - 1;
    if ((this.stockCapa[indexCapa] || 0) <= 0) return false;

    let applique = false;
    if (cibleType === "joueur" && typeof capaciteJoueur !== "undefined" && capaciteJoueur) {
      applique = capaciteJoueur.ameliorerCapacite(this.capacitePlacee);
    } else if (cibleType === "tourelle" && tabCapacites[indexTourelle]) {
      applique = tabCapacites[indexTourelle].ameliorerCapacite(this.capacitePlacee);
    }

    if (applique) {
      this.stockCapa[indexCapa] -= 1;
      ui.placageCapa = false;
      this.capacitePlacee = null;
      return true;
    }

    return false;
  }

  // Gère le défilement à la molette (appelée par mouseWheel() dans sketch.js)
  gererScroll(event) {
    if (this.ouvertTour || this.ouvertCapa) {
      this.scrollY -= event.deltaY * 1.2;
      let limiteScrollMax = this.getLimiteScrollMax();
      this.scrollY = constrain(this.scrollY, limiteScrollMax, 0);
    }
  }

  // Vérifie si mineraisJoueur (sketch.js) couvre le coût de la tourelle et mémorise les minerais requis pour l'infobulle
  verifierAchat(type) {
    if (type < 0 || type >= this.tabPrix.length) return false;

    let prix = this.tabPrix[type];
    let achatImpossible = false;

    this.tabRequisNb[type] = [];
    this.tabRequisTy[type] = [];

    for (let a = 0; a < mineraisJoueur.length; a++) {
      if (prix[a] > mineraisJoueur[a]) {
        achatImpossible = true;
      }
      if (prix[a] > 0) {
        this.tabRequisNb[type].push(prix[a]);
        this.tabRequisTy[type].push(a);
      }
    }

    return !achatImpossible;
  }
}