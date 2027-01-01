// Gestion du menu d'accueil, de la cinématique d'intro et de la transition vers le jeu
class Intro {
  constructor() {
    // États du menu d'accueil et de la cinématique (synchronisés avec enMenuIntro et enIntro dans sketch.js)
    this.enMenuIntro = true;
    this.enIntro = false;
    this.introPassees = false;
    this.skipEnCours = false;
    this.introSkippee = false;

    // Opacités des fondus et timer pour la transition vers le jeu (gameRevealAlpha est aussi lu dans mouseClicked() de sketch.js)
    this.menuIntroFadeAlpha = 255;
    this.introSkipBlackAlpha = 0;
    this.gameRevealAlpha = 0;
    this.finIntroTimer = 0;
    this.fadeSonActive = false;

    // Horodatage utilisé pour éviter qu'un clic de fermeture du journal ne traverse vers le menu
    this.journalVuOuvert = 0;

    // Équilibrage sonore de musiqueIntro.mp3
    this.volumeBaseIntro = 0.62;
    this.volumeDepartFade = 0.62;

    // Éléments animés du décor du menu d'accueil
    this.etoiles = [];
    this.particules = [];
    this.yeuxOmbre = [];

    this._initDecorMenu();
  }

  _initDecorMenu() {
    // Place 85 étoiles aléatoires sur les 62 % supérieurs de l'écran
    this.etoiles = [];
    for (let i = 0; i < 85; i++) {
      this.etoiles.push({
        x: random(width),
        y: random(height * 0.62),
        taille: random(1, 2.8),
        phase: random(TWO_PI),
        vitesse: random(0.02, 0.06)
      });
    }

    // Crée 45 braises/lucioles : 22 à gauche côté forêt d'Ombrane, 23 à droite côté château
    this.particules = [];
    for (let i = 0; i < 45; i++) {
      let coteOmbrane = i < 22;
      this.particules.push({
        x: coteOmbrane ? random(20, width * 0.45) : random(width * 0.55, width - 20),
        y: random(height * 0.35, height),
        vx: coteOmbrane ? random(0.15, 0.55) : random(-0.4, -0.1),
        vy: random(-0.7, -0.2),
        taille: random(2, 4.5),
        phase: random(TWO_PI),
        ombrane: coteOmbrane
      });
    }

    // Trois paires d'yeux cachées dans les arbres à gauche, chacune avec son propre décalage de clignement
    this.yeuxOmbre = [
      { x: 95, y: 455, decalage: 0.0, couleur: [255, 60, 40] },
      { x: 165, y: 495, decalage: 2.1, couleur: [255, 190, 30] },
      { x: 65, y: 525, decalage: 4.2, couleur: [230, 40, 60] }
    ];
  }

  // Calcule le volume maximal autorisé pour l'intro en tenant compte des réglages
  _obtenirVolumeMaxIntro() {
    let volReglage = (typeof reglages !== "undefined" && reglages && typeof reglages.volumeMusique === "number")
      ? constrain(reglages.volumeMusique, 0, 1)
      : 1.0;
    return this.volumeBaseIntro * volReglage;
  }

  // Calcule l'opacité (0 à 255) d'une scène avec un fondu d'entrée et de sortie lissé
  _calculerOpaciteScene(t, tDebut, tFin, dureeFade = 1.4) {
    if (t < tDebut || t > tFin) return 0;
    let ecoule = t - tDebut;
    let restant = tFin - t;
    let entree = constrain(ecoule / dureeFade, 0, 1);
    let sortie = constrain(restant / dureeFade, 0, 1);
    // Courbe smoothstep pour adoucir le début et la fin du fondu
    entree = entree * entree * (3 - 2 * entree);
    sortie = sortie * sortie * (3 - 2 * sortie);
    return 255 * min(entree, sortie);
  }

  // Détecte si une fenêtre DOM du journal ou de mise à jour (.lj-fond) est ouverte
  _journalEstOuvert() {
    if (typeof document === "undefined") return false;
    let fenetres = document.querySelectorAll(".lj-fond");
    for (let f of fenetres) {
      if (!f.hidden) return true;
    }
    return false;
  }

  // Centralise les positions et dimensions des boutons du menu d'accueil (rendu et détection des clics)
  _obtenirBoutonsMenu() {
    let cx = width / 2;
    let btnY = height / 2 + 48;
    let btnW = 240;
    let btnH = 64;
    let secW = 200;
    let secH = 44;

    return {
      commencer: { x: cx, y: btnY, w: btnW, h: btnH },
      aide: { x: cx, y: btnY + 72, w: secW, h: secH },
      reglages: { x: cx, y: btnY + 128, w: secW, h: secH },
      journal: { x: cx, y: btnY + 184, w: secW, h: secH }
    };
  }

  // Dessine un bouton secondaire du menu d'accueil en adaptant la taille du texte si nécessaire
  _dessinerBoutonSecondaire(btn, texte, survol) {
    push();
    rectMode(CENTER);

    if (survol) {
      noStroke();
      fill(255, 210, 80, 35);
      rect(btn.x, btn.y, btn.w + 12, btn.h + 12, 8);
    }

    strokeWeight(survol ? 2.5 : 2);
    stroke(survol ? color(255, 230, 130) : color(212, 175, 55));
    fill(survol ? color(68, 42, 24, 245) : color(34, 24, 22, 235));
    rect(btn.x, btn.y, btn.w, btn.h, 4);

    noStroke();
    let tailleTexte = 20;
    textSize(tailleTexte);
    let largeurMax = btn.w - 20;
    if (textWidth(texte) > largeurMax) {
      textSize(tailleTexte * (largeurMax / textWidth(texte)));
    }
    fill(survol ? color(255, 242, 175) : color(255, 220, 110));
    text(texte, btn.x, btn.y);
    pop();
  }

  // Dessine l'écran titre et son décor animé (appelée dans draw() de sketch.js tant que enMenuIntro vaut true)
  afficherMenu() {
    push();
    rectMode(CORNER);
    textAlign(LEFT, BASELINE);

    // Dégradé du ciel
    noStroke();
    for (let y = 0; y < height; y += 2) {
      let t = y / height;
      let r = lerp(8, 36, pow(t, 1.4));
      let g = lerp(11, 18, pow(t, 1.4));
      let b = lerp(28, 44, pow(t, 1.2));
      fill(r, g, b);
      rect(0, y, width, 2);
    }

    // Étoiles scintillantes (rythmées par chrono8 de sketch.js)
    for (let e of this.etoiles) {
      let alphaEtoile = 120 + sin(chrono8 * e.vitesse + e.phase) * 110;
      fill(245, 240, 220, alphaEtoile);
      circle(e.x, e.y, e.taille);
    }

    // Lune et son halo
    let luneX = width * 0.72;
    let luneY = 125;
    for (let r = 130; r > 35; r -= 18) {
      fill(255, 235, 175, map(r, 35, 130, 22, 2));
      circle(luneX, luneY, r * 2);
    }
    fill(255, 244, 205, 235);
    circle(luneX, luneY, 68);
    fill(230, 215, 170, 90);
    circle(luneX - 10, luneY - 6, 16);
    circle(luneX + 12, luneY + 8, 11);

    // Chaîne de montagnes en arrière-plan
    fill(16, 18, 32);
    beginShape();
    vertex(0, height);
    vertex(0, 360);
    vertex(120, 285);
    vertex(250, 340);
    vertex(390, 255);
    vertex(530, 330);
    vertex(680, 265);
    vertex(820, 320);
    vertex(1000, 270);
    vertex(1000, height);
    endShape(CLOSE);

    // Nappes de brume défilantes
    let decalageBrume = (chrono8 * 0.35) % width;
    for (let i = -1; i <= 1; i++) {
      let bx = i * width + decalageBrume;
      fill(140, 150, 185, 16);
      ellipse(bx + 250, 415, 520, 95);
      ellipse(bx + 720, 430, 580, 110);
    }

    // Collines au premier plan
    fill(11, 12, 20);
    beginShape();
    vertex(0, height);
    for (let hx = 0; hx <= width; hx += 20) {
      let hy = 430 - sin(hx * 0.008) * 14 + cos(hx * 0.004) * 8;
      vertex(hx, hy);
    }
    vertex(width, height);
    endShape(CLOSE);

    // Silhouette du château de Lansam à droite
    let chateauX = 770;
    let chateauY = 415;
    fill(14, 16, 26);
    rect(chateauX, chateauY - 110, 190, 120);
    rect(chateauX + 55, chateauY - 175, 75, 75);
    triangle(chateauX - 8, chateauY - 110, chateauX + 22, chateauY - 165, chateauX + 52, chateauY - 110);
    triangle(chateauX + 48, chateauY - 175, chateauX + 92.5, chateauY - 235, chateauX + 137, chateauY - 175);
    triangle(chateauX + 142, chateauY - 110, chateauX + 170, chateauY - 160, chateauX + 198, chateauY - 110);
    for (let cx = chateauX + 45; cx < chateauX + 145; cx += 18) {
      rect(cx, chateauY - 122, 10, 14);
    }

    // Fenêtres éclairées
    fill(255, 200, 85, 210);
    rect(chateauX + 86, chateauY - 152, 13, 22, 6);
    rect(chateauX + 20, chateauY - 82, 9, 16, 4);
    rect(chateauX + 166, chateauY - 82, 9, 16, 4);

    // Étendard flottant au sommet du donjon
    let vent = sin(chrono8 * 0.08) * 4;
    fill(170, 45, 45);
    triangle(chateauX + 92.5, chateauY - 235, chateauX + 92.5, chateauY - 221, chateauX + 118 + vent, chateauY - 228 + vent * 0.4);

    // Lueur des torches sur les remparts
    let torchesX = [chateauX + 52, chateauX + 136];
    for (let i = 0; i < torchesX.length; i++) {
      let tx = torchesX[i];
      let fadeTorche = 0.5 + 0.5 * sin(chrono8 * 0.03 + i * 1.8);
      fill(255, 150, 40, lerp(15, 65, fadeTorche));
      circle(tx, chateauY - 125, 20);
      fill(255, 215, 95, lerp(55, 210, fadeTorche));
      circle(tx, chateauY - 125, 8);
    }

    // Arbres d'Ombrane à gauche et yeux qui s'ouvrent dans l'ombre
    fill(8, 9, 15);
    let arbresX = [35, 95, 155, 215];
    let arbresH = [155, 185, 140, 120];
    for (let i = 0; i < arbresX.length; i++) {
      let ax = arbresX[i];
      let ah = arbresH[i];
      let ay = 445;
      rect(ax - 7, ay - ah, 14, ah + 20);
      triangle(ax - 35, ay - ah + 45, ax, ay - ah - 25, ax + 35, ay - ah + 45);
      triangle(ax - 28, ay - ah + 15, ax, ay - ah - 45, ax + 28, ay - ah + 15);
    }

    for (let yx of this.yeuxOmbre) {
      let cycle = sin(chrono8 * 0.03 + yx.decalage);
      if (cycle > 0.15) {
        let ouverture = map(cycle, 0.15, 1, 0, 1);
        fill(yx.couleur[0], yx.couleur[1], yx.couleur[2], 220 * ouverture);
        ellipse(yx.x - 9, yx.y, 10, 6 * ouverture);
        ellipse(yx.x + 9, yx.y, 10, 6 * ouverture);
      }
    }

    // Particules flottantes (braises rouges côté Ombrane, lucioles dorées côté château)
    for (let p of this.particules) {
      p.x += p.vx + sin(chrono8 * 0.03 + p.phase) * 0.25;
      p.y += p.vy * deltemps * vitJeu;
      if (p.y < height * 0.25) {
        p.y = height + 10;
        p.x = p.ombrane ? random(20, width * 0.45) : random(width * 0.55, width - 20);
      }
      let lueur = 130 + sin(chrono8 * 0.08 + p.phase) * 100;
      if (p.ombrane) {
        fill(255, 85, 45, lueur);
      } else {
        fill(255, 225, 115, lueur);
      }
      circle(p.x, p.y, p.taille);
    }

    // Titre et sous-titre du jeu
    let titreY = height / 2 - 115;
    textAlign(CENTER, CENTER);
    textFont(Police_2);

    stroke(212, 175, 55, 160);
    strokeWeight(1.5);
    line(width / 2 - 190, titreY + 56, width / 2 - 75, titreY + 56);
    line(width / 2 + 75, titreY + 56, width / 2 + 190, titreY + 56);
    noStroke();
    fill(255, 215, 90, 200);
    quad(width / 2, titreY + 51, width / 2 + 6, titreY + 56, width / 2, titreY + 61, width / 2 - 6, titreY + 56);

    textSize(82);
    fill(0, 0, 0, 190);
    text("Lansam", width / 2 + 4, titreY + 5);
    fill(255, 190, 60, 45);
    text("Lansam", width / 2, titreY - 2);
    fill(255, 224, 115);
    text("Lansam", width / 2, titreY);

    textFont("Gotham");
    textSize(16);
    fill(225, 210, 175, 210);
    text("Le dernier rempart", width / 2, titreY + 76);

    textFont(Police_2);

    // Boutons "Commencer", "Aide", "Réglages" et "Mises à jour" (actifs dès que menuIntroFadeAlpha < 180 et qu'aucune modale n'est ouverte)
    let journalOuvert = this._journalEstOuvert();
    if (journalOuvert) {
      this.journalVuOuvert = Date.now();
    }

    let modaleOuverte = (typeof menuPrinc !== "undefined" && menuPrinc && menuPrinc.ouvert) ||
      (typeof aide !== "undefined" && aide && aide.ouvert) ||
      (typeof reglages !== "undefined" && reglages && reglages.ouvert) ||
      journalOuvert;

    let btns = this._obtenirBoutonsMenu();
    let actif = !modaleOuverte && this.menuIntroFadeAlpha < 180;
    let survolBtn = actif && verifContact(mouseX, mouseY, 0, 0, btns.commencer.x, btns.commencer.y, btns.commencer.w, btns.commencer.h);
    let survolBtnAide = actif && verifContact(mouseX, mouseY, 0, 0, btns.aide.x, btns.aide.y, btns.aide.w, btns.aide.h);
    let survolBtnReglages = actif && verifContact(mouseX, mouseY, 0, 0, btns.reglages.x, btns.reglages.y, btns.reglages.w, btns.reglages.h);
    let survolBtnJournal = actif && verifContact(mouseX, mouseY, 0, 0, btns.journal.x, btns.journal.y, btns.journal.w, btns.journal.h);

    if (!modaleOuverte) {
      cursor(survolBtn || survolBtnAide || survolBtnReglages || survolBtnJournal ? HAND : ARROW);
    }

    // Bouton Commencer
    let btn = btns.commencer;
    rectMode(CENTER);
    if (survolBtn) {
      noStroke();
      fill(255, 210, 80, 45);
      rect(btn.x, btn.y, btn.w + 18, btn.h + 18, 12);
    }

    stroke(survolBtn ? color(255, 230, 130) : color(212, 175, 55));
    strokeWeight(survolBtn ? 3 : 2);
    fill(survolBtn ? color(68, 42, 24, 245) : color(34, 24, 22, 235));
    rect(btn.x, btn.y, btn.w, btn.h, 8);

    noFill();
    stroke(255, 220, 110, 95);
    strokeWeight(1);
    rect(btn.x, btn.y, btn.w - 10, btn.h - 10, 5);

    noStroke();
    textSize(23);
    fill(survolBtn ? color(255, 242, 175) : color(255, 220, 110));
    text("Commencer", btn.x, btn.y + 1);

    // Boutons secondaires
    this._dessinerBoutonSecondaire(btns.aide, "Aide", survolBtnAide);
    this._dessinerBoutonSecondaire(btns.reglages, "Réglages", survolBtnReglages);
    this._dessinerBoutonSecondaire(btns.journal, "Mises à jour", survolBtnJournal);

    // Voile noir initial qui se dissipe progressivement à l'ouverture
    if (this.menuIntroFadeAlpha > 0) {
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, this.menuIntroFadeAlpha);
      rect(0, 0, width, height);
      this.menuIntroFadeAlpha = max(0, this.menuIntroFadeAlpha - 2.2 * deltemps * vitJeu);
    }

    pop();
  }

  // Joue la cinématique d'intro (appelée dans draw() de sketch.js tant que enIntro vaut true)
  afficherCinematique() {
    push();
    background(0);
    rectMode(CORNER);
    textAlign(CENTER, CENTER);

    // Avance chronometrePrincipal en secondes (base 60 FPS) ; skip dans sketch.js divise les durées des scènes
    let dt = ((typeof deltemps !== "undefined" ? deltemps : 1) / 60) * vitJeu;
    chronometrePrincipal += dt;

    if (musIntro && !this.fadeSonActive && !this.skipEnCours) {
      this._appliquerVolumeIntro(this._obtenirVolumeMaxIntro());
    }

    let debutYeux = 3.2 / skip;
    let finYeux = 11.0 / skip;
    let finCreateur = 20.0 / skip;
    let finTitre = 30.0 / skip;
    let finHistoire = 44.5 / skip;
    let finNoir = 46.0 / skip;

    if (chronometrePrincipal < debutYeux) {
      background(0);

    } else if (chronometrePrincipal < finYeux) {
      // Scène 1 : les yeux qui s'ouvrent dans le noir
      let opa = this._calculerOpaciteScene(chronometrePrincipal, debutYeux, finYeux, 1.3 / skip);

      // Ouverture progressive des paupières puis rapide clignement vers 7,6 / skip s
      let progressionOuverture = constrain((chronometrePrincipal - debutYeux) / (1.6 / skip), 0, 1);
      let ouverturePaupiere = progressionOuverture * progressionOuverture * (3 - 2 * progressionOuverture);

      let tempsClignement = abs(chronometrePrincipal - 7.6 / skip);
      if (tempsClignement < 0.18 / skip) {
        ouverturePaupiere *= map(tempsClignement, 0, 0.18 / skip, 0.1, 1);
      }

      noStroke();
      let ecartYeux = 48;
      let oeilY = height / 2 - 10;
      for (let cote of [-1, 1]) {
        let ex = width / 2 + cote * ecartYeux;

        fill(255, 175, 20, opa * 0.14);
        ellipse(ex, oeilY, 92, 60 * ouverturePaupiere);

        fill(255, 205, 35, opa);
        ellipse(ex, oeilY, 48, max(2, 30 * ouverturePaupiere));

        fill(12, 6, 4, opa);
        ellipse(ex, oeilY, 8, max(1, 24 * ouverturePaupiere));

        fill(255, 250, 220, opa * 0.85);
        circle(ex - 5, oeilY - 4 * ouverturePaupiere, 4 * ouverturePaupiere);
      }

    } else if (chronometrePrincipal < finCreateur) {
      // Scène 2 : crédits des créateurs
      let opa = this._calculerOpaciteScene(chronometrePrincipal, finYeux, finCreateur, 1.5 / skip);
      let progression = (chronometrePrincipal - finYeux) / (finCreateur - finYeux);
      let zoomTexte = 24 + progression * 6;

      textFont("Georgia");
      noStroke();

      fill(195, 180, 150, opa * 0.85);
      textSize(15);
      text("UNE CRÉATION DE", width / 2, height / 2 - 68);

      fill(255, 220, 95, opa);
      textSize(zoomTexte);
      text("Azorio", width / 2, height / 2 - 26);
      text("Batniplayer", width / 2, height / 2 + 10);
      text("Livolant", width / 2, height / 2 + 46);

      // Ligne dorée qui s'élargit puis se rétracte sur la durée de la scène
      let demiLargeur = 130 * sin(constrain(progression * PI, 0, PI));
      stroke(212, 175, 55, opa * 0.8);
      strokeWeight(1.5);
      line(width / 2 - demiLargeur, height / 2 + 76, width / 2 + demiLargeur, height / 2 + 76);

    } else if (chronometrePrincipal < finTitre) {
      // Scène 3 : apparition du titre
      let opa = this._calculerOpaciteScene(chronometrePrincipal, finCreateur, finTitre, 1.6 / skip);
      let progression = (chronometrePrincipal - finCreateur) / (finTitre - finCreateur);
      let tailleTitre = 54 + progression * 14;

      textFont("Georgia");
      noStroke();

      fill(255, 185, 45, opa * 0.14);
      ellipse(width / 2, height / 2 - 6, 450, 145);

      fill(255, 222, 100, opa);
      textSize(tailleTitre);
      text("LANSAM", width / 2, height / 2 - 8);

      fill(215, 200, 170, opa * 0.9);
      textSize(17);
      text("La Dernière Muraille", width / 2, height / 2 + 42);

    } else if (chronometrePrincipal < finHistoire) {
      // Scène 4 : texte narratif sur fond de braises
      let opaGlobale = this._calculerOpaciteScene(chronometrePrincipal, finTitre, finHistoire, 1.8 / skip);
      let ecouleHistoire = chronometrePrincipal - finTitre;

      noStroke();
      for (let i = 0; i < 18; i++) {
        let bx = ((i * 137 + chrono8 * 0.4) % width);
        let by = height - ((i * 73 + chrono8 * 0.8) % height);
        fill(255, 120, 35, opaGlobale * 0.25);
        circle(bx, by, 3);
      }

      // Les trois blocs de texte apparaissent l'un après l'autre
      let opaBloc1 = min(opaGlobale, constrain((ecouleHistoire / (1.5 / skip)) * 255, 0, 255));
      let opaBloc2 = min(opaGlobale, constrain(((ecouleHistoire - 3.6 / skip) / (1.5 / skip)) * 255, 0, 255));
      let opaBloc3 = min(opaGlobale, constrain(((ecouleHistoire - 7.8 / skip) / (1.5 / skip)) * 255, 0, 255));

      textFont("Georgia");
      noStroke();

      fill(245, 228, 185, opaBloc1);
      textSize(21);
      text(
        "Depuis les terres maudites d'Ombrane, une armée des ténèbres marche sur le royaume de Lansam.\nSon dessein est funeste : corrompre chaque habitant pour en faire un monstre et grossir ses rangs.",
        width / 2,
        height / 2 - 75
      );

      fill(255, 212, 95, opaBloc2);
      textSize(22);
      text(
        "Vous êtes le dernier rempart de la cité.\nÉrigez vos tourelles, défendez la muraille... et repoussez l'invasion.",
        width / 2,
        height / 2 + 25
      );

      fill(220, 195, 145, opaBloc3);
      textSize(19);
      text("À vous de jouer.", width / 2, height / 2 + 105);

    } else if (chronometrePrincipal < finNoir) {
      // Écran noir final avant de basculer vers finIntro() dans sketch.js
      background(0);
    } else {
      this._terminerCinematique();
      pop();
      return;
    }

    // Barre de chargement pendant le préchargement des assets, puis bouton "Passer" une fois terminé
    if (!this.skipEnCours) {
      rectMode(CENTER);
      textAlign(CENTER, CENTER);
      textFont("sans-serif");

      if (!loadingTermine) {
        // Affiche l'avancement de mettreAJourChargement() (sketch.js : sons, images, terrain.js...)
        let p = constrain(Math.floor(stepProgress), 0, 100);
        let texteActuel = nomsEtapes[currentLoadStep] + " : [" + p + " %]";

        fill(15, 15, 20, 220);
        stroke(212, 175, 55, 110);
        strokeWeight(1);
        rect(width / 2, height - 45, 420, 46, 6);

        noStroke();
        fill(60, 60, 70);
        rect(width / 2, height - 28, 380, 4, 2);
        fill(255, 210, 80);
        rectMode(CORNER);
        rect(width / 2 - 190, height - 30, (380 * p) / 100, 4, 2);

        fill(245);
        textFont(Police_8);
        textSize(15);
        text(texteActuel, width / 2, height - 49);
      } else if (!this.introPassees) {
        // Une fois tout chargé, affiche le bouton "Passer" (détecté via verifContact de sketch.js)
        let survol = verifContact(mouseX, mouseY, 0, 0, width / 2, height - 42, 200, 40);
        cursor(survol ? HAND : ARROW);

        fill(survol ? color("rgb(77, 61, 23)") : color("rgb(74, 59, 27)"));
        stroke(survol ? color("rgb(119, 91, 25)") : color("rgb(89, 70, 26)"));
        strokeWeight(2);
        rect(width / 2, height - 42, 200, 40, 6);

        noStroke();
        fill(255);
        textFont(Police_8);
        textSize(18);
        text("Passer", width / 2, height - 42);
      }
    }

    // Fondu au noir quand le joueur choisit de passer l'intro
    if (this.skipEnCours) {
      cursor(ARROW);
      this.introSkipBlackAlpha = min(255, this.introSkipBlackAlpha + 8.5 * deltemps * vitJeu);
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, this.introSkipBlackAlpha);
      rect(0, 0, width, height);

      // Une fois l'écran tout noir, marque l'intro comme skippée pour couper la musique en douceur en jeu
      if (this.introSkipBlackAlpha >= 255) {
        this.skipEnCours = false;
        this.introSkippee = true;
        this._terminerCinematique();
      }
    }

    pop();
  }

  // Applique le volume (0 à 1) quel que soit le type d'objet audio retourné par loadSound()
  _appliquerVolumeIntro(vol) {
    if (!musIntro) return;
    let v = constrain(vol, 0, 1);

    // 1. Accès direct au GainNode Web Audio de p5.SoundFile (évite les conflits de rampe frame par frame)
    if (musIntro.output && musIntro.output.gain) {
      let ctx = musIntro.output.context;
      if (ctx && typeof musIntro.output.gain.cancelScheduledValues === "function") {
        musIntro.output.gain.cancelScheduledValues(ctx.currentTime);
      }
      musIntro.output.gain.value = v;
    } else if (typeof musIntro.setVolume === "function") {
      // 2. Fallback p5.SoundFile avec une micro-rampe lissée
      musIntro.setVolume(v, 0.05);
    }

    // 3. Compatibilité p5.MediaElement / balise HTML5 <audio>
    if (typeof musIntro.volume === "function") {
      musIntro.volume(v);
    }
    if (musIntro.elt && typeof musIntro.elt.volume === "number") {
      musIntro.elt.volume = v;
    }
  }

  // Lance la transition noire vers le jeu (et active la baisse du son seulement si l'intro a été skippée)
  demarrerTransitionJeu() {
    cursor(ARROW);
    // Appelée par finIntro() dans sketch.js ; fadeLance évite de réinitialiser le fondu à chaque frame
    if (!fadeLance) {
      this.gameRevealAlpha = 255;
      this.finIntroTimer = 0;
      this.fadeSonActive = this.introSkippee;
      this.volumeDepartFade = this._obtenirVolumeMaxIntro();
      fadeLance = true;
    }
    enJeu = true;
  }

  // Dessine le fondu noir d'entrée en jeu et baisse progressivement musiqueIntro.mp3 (appelée à la fin de jeu() dans sketch.js)
  afficherTransitionJeu() {
    if (!this.fadeSonActive && this.gameRevealAlpha <= 0) return;

    this.finIntroTimer += 1 * deltemps * vitJeu;

    // Voile noir qui disparaît en 150 frames (2,5 secondes à 60 FPS)
    let dureeFade = 150;
    this.gameRevealAlpha = constrain(255 * (1 - this.finIntroTimer / dureeFade), 0, 255);

    if (this.gameRevealAlpha > 0) {
      push();
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, this.gameRevealAlpha);
      rect(0, 0, width, height);
      pop();
    }

    // Baisse progressive du volume dès le début de la transition vers le jeu (uniquement si l'intro a été passée)
    if (this.fadeSonActive && musIntro) {
      let progression = constrain(this.finIntroTimer / dureeFade, 0, 1);
      // Courbe douce (ease-out) pour une extinction naturelle à l'oreille
      let nouveauVolume = this.volumeDepartFade * pow(1 - progression, 1.6);

      this._appliquerVolumeIntro(nouveauVolume);

      if (progression >= 1 || nouveauVolume <= 0.005) {
        this._appliquerVolumeIntro(0);
        if (typeof musIntro.stop === "function") {
          musIntro.stop();
        }
        this.fadeSonActive = false;
      }
    }
  }

  // Démarre la cinématique depuis le menu d'accueil
  lancerIntro() {
    cursor(ARROW);
    this.enMenuIntro = false;
    this.enIntro = true;
    this.introPassees = false;
    this.skipEnCours = false;
    this.introSkippee = false;
    this.introSkipBlackAlpha = 0;
    this.fadeSonActive = false;

    // Passe du menu d'accueil à la cinématique et active sonPlay pour lancer la musique dans chargerSons() (sketch.js)
    enMenuIntro = false;
    enIntro = true;
    enJeu = false;
    sonPlay = true;
    fadeLance = false;

    // Lance la musique d'intro (le clic sur COMMENCER débloque l'audio du navigateur)
    lancerMusiqueIntro();

    // Remet tous les chronos de sketch.js à zéro avant de démarrer
    chronometrePrincipal = 0;
    chrono1 = 0;
    chrono2 = 0;
    chrono3 = 0;
    chrono4 = 0;
    chrono5 = 0;
    chrono6 = 0;
  }

  // Termine la cinématique : au prochain draw() de sketch.js, enIntro et enJeu étant à false, finIntro() prendra le relais
  _terminerCinematique() {
    this.introPassees = true;
    this.enIntro = false;
    enIntro = false;
    enJeu = false;
  }

  // Gère les clics sur le menu d'accueil et l'intro (appelée dans mouseClicked() de sketch.js)
  gererClic(mx, my) {
    // Clic sur les boutons du menu d'accueil une fois le fondu d'entrée assez dissipé ; renvoie true pour bloquer les clics du jeu derrière
    if (this.enMenuIntro) {
      if (this._journalEstOuvert() || (this.journalVuOuvert > 0 && Date.now() - this.journalVuOuvert < 150)) {
        return true;
      }

      if (this.menuIntroFadeAlpha < 180) {
        let btns = this._obtenirBoutonsMenu();

        if (verifContact(mx, my, 0, 0, btns.commencer.x, btns.commencer.y, btns.commencer.w, btns.commencer.h)) {
          jouerSonClic();
          this.lancerIntro();
        } else if (verifContact(mx, my, 0, 0, btns.aide.x, btns.aide.y, btns.aide.w, btns.aide.h)) {
          jouerSonClic();
          feOuvrir(3);
        } else if (verifContact(mx, my, 0, 0, btns.reglages.x, btns.reglages.y, btns.reglages.w, btns.reglages.h)) {
          jouerSonClic();
          feOuvrir(5);
        } else if (verifContact(mx, my, 0, 0, btns.journal.x, btns.journal.y, btns.journal.w, btns.journal.h)) {
          jouerSonClic();
          if (typeof window !== "undefined" && window.LansamJournal && typeof window.LansamJournal.ouvrir === "function") {
            cursor(ARROW);
            this.journalVuOuvert = Date.now();
            window.LansamJournal.ouvrir();
          }
        }
      }
      return true;
    }

    // Clic sur "Passer" une fois le chargement terminé (loadingTermine dans sketch.js)
    if (this.enIntro) {
      if (loadingTermine && !this.introPassees && !this.skipEnCours) {
        if (verifContact(mx, my, 0, 0, width / 2, height - 42, 200, 40)) {
          jouerSonClic();
          this.skipEnCours = true;
        }
      }
      return true;
    }

    return false;
  }

  // Gère la touche S (code 83, listée dans aide.js) via keyTyped() de sketch.js pour lancer ou passer l'intro
  gererTouche(kCode) {
    if (kCode === 83) {
      if (this.enMenuIntro && this.menuIntroFadeAlpha < 180 && !this._journalEstOuvert()) {
        this.lancerIntro();
        return true;
      } else if (this.enIntro && loadingTermine && !this.introPassees && !this.skipEnCours) {
        this.skipEnCours = true;
        return true;
      }
    }
    return false;
  }

  // Réinitialise l'état de l'intro lors d'un skip de dev (sketch.js) ou d'un clic sur "Recommencer" (newGame() dans sketch.js)
  resetPourNouvellePartie() {
    this.enMenuIntro = false;
    this.enIntro = false;
    this.introPassees = true;
    this.skipEnCours = false;
    this.introSkippee = false;
    this.gameRevealAlpha = 0;
    this.finIntroTimer = 0;
    this.fadeSonActive = false;
    this.journalVuOuvert = 0;
  }
}