// Gère le déroulement d'une vague d'ennemis, leur apparition progressive et la pause entre deux vagues
// Instancié dans sketch.js (au lancement et dans newGame()) sous le nom v (la variable v)
class Vagues {
  constructor() {
    // Numéro de la vague en cours (0 avant le début, puis 1 à CONFIG_VAGUES.length, et au-delà en mode infini ; lu dans sketch.js, ui.js et vaguesInfinies.js)
    this.nVague = 0;

    // Nombre d'ennemis qu'il reste à faire apparaître (additionné aux ennemis vivants pour ui.ennemisReste dans sketch.js)
    this.ennemisRestants = 0;

    // Nombre total d'ennemis prévus au départ de la vague (sert de maximum à la barre rouge dans ui.js)
    this.ennemisVague = 0;

    // Passe à true quand tous les ennemis de la vague sont éliminés (géré dans jeu() de sketch.js)
    this.vagueTerminee = true;

    // Temps d'attente en frames de référence (60 FPS, décrémenté via deltemps) avant l'apparition du prochain ennemi
    this.tempsApparitionEnnemi = 0;

    // Liste des ennemis présents sur le terrain (vivants et tombes temporaires), utilisée dans sketch.js, tourelles.js, ennemi.js, ui.js et commandes.js
    this.tabEnnemi = [];

    // Compteur d'ennemis générés depuis le début (incrémenté avec deltemps, non remis à zéro entre les vagues, inutilisé)
    this.count = 0;

    // Type de l'ennemi tiré au sort (1 = Chauve-souris, 2 = Loup-garou, 3 = Zombie, 4 = Momie dans ennemi.js)
    this.prochainEnnemi = 0;

    // Tableaux alignés sur tabEnnemi :
    // - tabTombes garde la frame de disparition (chrono8 + 180) des tombes dans sketch.js, ennemi.js et tourelles.js
    // - tabEnnemiViv est supprimé en même temps que tabEnnemi dans sketch.js, ui.js et commandes.js (non lu ailleurs)
    this.tabTombes = [];
    this.tabEnnemiViv = [];

    // true = pause entre deux vagues (affiche les cases dans ui.js, bloque les tirs dans tourelles.js et sketch.js)
    // false = vague en cours (ferme automatiquement magasin.js et active les tirs)
    this.pause = false;

    // Passe à true pour recommencer la vague en cours (bouton Restart ou touche 'V' dans sketch.js)
    this.restart = false;

    // Quantités restantes à faire apparaître par type : [Chauve-souris, Loup-garou, Zombie, Momie]
    this.tabQuantites = [];

    // État et avancement de l'animation de la bannière d'annonce de vague (1 = ouverture, 2 = maintien, 3 = fermeture, 4 = terminée)
    this.etatBanniere = 1;
    this.chronoBanniere = 0;
  }

  // Prépare les effectifs et le rythme d'apparition d'une nouvelle vague (appelée par initSpawn() dans sketch.js)
  initSpawn(
    nvague,
    listeQuantites,
    tempsApparition1,
    tempsApparition2
  ) {
    // Copie les quantités par type d'ennemi et garde l'intervalle (en frames) entre deux apparitions
    this.tabQuantites = [...listeQuantites];
    this.app1 = tempsApparition1;
    this.app2 = tempsApparition2;
    this.vagueTerminee = false;

    // Calcule le total d'ennemis de la vague pour sketch.js et la barre rouge de ui.js
    this.ennemisRestants = this.tabQuantites.reduce((a, b) => a + b, 0);
    this.ennemisVague = this.ennemisRestants;

    // Vide les tableaux parallèles des tombes et des états pour la nouvelle vague
    this.tabTombes = [];
    this.tabEnnemiViv = [];
    this.nVague = nvague;

    // Réinitialise l'animation de la bannière au début de chaque vague
    this.etatBanniere = 1;
    this.chronoBanniere = 0;
  }

  // Fait apparaître un ennemi au hasard sur l'une des 8 lignes du terrain (appelée dans jeu() de sketch.js)
  spawn() {
    if (this.tempsApparitionEnnemi < 1) {
      // Récupère les indices des types d'ennemis qu'il reste encore à faire apparaître
      let typesDispos = [];
      for (let i = 0; i < this.tabQuantites.length; i++) {
        if (this.tabQuantites[i] > 0) {
          typesDispos.push(i);
        }
      }

      // Ne fait rien s'il n'y a plus aucun ennemi en attente
      if (typesDispos.length === 0) return;

      // Tire un type au sort parmi ceux disponibles et réduit son stock
      let indexChoisi = random(typesDispos);

      this.tabQuantites[indexChoisi] -= 1;
      this.prochainEnnemi = indexChoisi + 1; // Passe de l'indice (0 à 3) au type d'ennemi (1 à 4 dans ennemi.js)

      this.ennemisRestants -= 1;
      this.count += 1 * deltemps * vitJeu;

      // Crée l'ennemi à gauche (x = 10), aligné sur une des 8 rangées de tourelles (y = 150 à 500)
      this.tabEnnemi.push(new Ennemi(
        10,
        round(random(1, 8)) * 50 + 100,
        20,
        this.prochainEnnemi
      ));
      this.tabEnnemiViv.push(false);
      this.tabTombes.push(false);

      // Tire le délai aléatoire (entre app1 et app2 frames) avant la prochaine apparition
      this.tempsApparitionEnnemi = round(random(this.app1, this.app2));
    } else {
      this.tempsApparitionEnnemi -= 1 * deltemps * vitJeu;
    }
  }

  // Met à jour et affiche la bannière au premier plan (appelée après le HUD dans jeu() de sketch.js)
  afficherBanniere() {
    if (jeuTermine == true) return;

    let dt = (typeof deltemps !== "undefined" ? deltemps : 1);

    if (this.pause == false) {
      if (this.etatBanniere == 1) {
        if (this.chronoBanniere < 1) {
          this.chronoBanniere = min(1, this.chronoBanniere + (1 / 36) * dt); // ~0,6 s à 60 FPS
          this.dessinerBanniere(this.chronoBanniere);

          if (this.chronoBanniere >= 1) {
            this.etatBanniere = 2;
            this.chronoBanniere = 0;
          }
        }
      } else if (this.etatBanniere == 2) {
        if (this.chronoBanniere < 1) {
          this.chronoBanniere += (1 / 60) * dt; // Maintien pendant 1 s
          this.dessinerBanniere(1);

          if (this.chronoBanniere >= 1) {
            this.etatBanniere = 3;
            this.chronoBanniere = 0;
          }
        }
      } else if (this.etatBanniere == 3) {
        if (this.chronoBanniere < 1) {
          this.chronoBanniere = min(1, this.chronoBanniere + (1 / 36) * dt); // ~0,6 s à 60 FPS
          this.dessinerBanniere(1 - this.chronoBanniere);

          if (this.chronoBanniere >= 1) {
            this.etatBanniere = 4;
            this.chronoBanniere = 0;
          }
        }
      }
    } else if (this.pause == true) {
      this.etatBanniere = 1;
      this.chronoBanniere = 0;
    }
  }

  // Dessine la bannière d'annonce de vague selon la progression t (0 = fermée, 1 = totalement ouverte)
  dessinerBanniere(t) {
    // 1. Agrandissement rapide sur les premiers 35 % de l'animation (taille 25 -> 150)
    let tTaille = constrain(t / 0.35, 0, 1);
    let progTaille = sin(tTaille * HALF_PI);
    let taille = lerp(25, 150, progTaille);

    // 2. Déroulement horizontal ample (de 15 % à 100 % de l'animation)
    let tLongueur = constrain((t - 0.15) / 0.85, 0, 1);
    let progLongueur = sin(tLongueur * HALF_PI);

    let texteAffiche = String(ui.texteVague || "")
    let tailleTexteMax = 70;

    push();
    textFont(Police_9)
    textSize(tailleTexteMax);
    let ouvertureMax = textWidth(texteAffiche) / 2 + 20;
    pop();

    let ouverture = lerp(0, ouvertureMax, progLongueur);
    let yCentreRuban = height / 2 - (71 / 495) * taille + (28 / 495);
    let largeurRuban = (taille / 2 + ouverture) * 2 + 10;
    let hauteurRuban = (67 / 99) * taille - (35 / 198);

    // Voile noir d'arrière-plan synchronisé à l'animation
    push();
    rectMode(CENTER);
    noStroke();
    fill(0, 0, 0, (70 / 100) * 255 * sin(t * HALF_PI));
    rect(width / 2, height / 2, width, height);
    pop();

    // Extrémités gauche et droite (miroir) de la bannière
    push();
    imageMode(CENTER);
    image(banniereGauche, width / 2 - taille - ouverture, height / 2, taille, taille);

    translate(width / 2 + taille + ouverture, height / 2);
    scale(-1, 1);
    image(banniereGauche, 0, 0, taille, taille);
    pop();

    // Ruban central doré
    push();
    rectMode(CENTER);
    noStroke();
    fill("rgb(242, 177, 73)");
    rect(width / 2, yCentreRuban, largeurRuban, hauteurRuban);
    pop();

    // Texte fixe à taille 70 + dégradés latéraux découpés à l'intérieur du ruban
    push();
    drawingContext.beginPath();
    drawingContext.rect(
      width / 2 - largeurRuban / 2,
      yCentreRuban - hauteurRuban / 2,
      largeurRuban,
      hauteurRuban
    );
    drawingContext.clip();

    textAlign(CENTER, CENTER);
    noStroke()
    textSize(tailleTexteMax);
    textFont(Police_9);
    fill("rgb(78, 40, 12)");
    text(texteAffiche, width / 2, yCentreRuban);

    // Dégradés de bordure qui s'estompent complètement lorsque la bannière finit de se dérouler
    let alphaCache = 1 - progLongueur;
    if (alphaCache > 0.01 && largeurRuban > 2) {
      let wDegra = min(60, largeurRuban / 2);
      let xBordG = width / 2 - largeurRuban / 2;
      let xBordD = width / 2 + largeurRuban / 2;

      rectMode(CORNER);
      noStroke();

      let degradeG = drawingContext.createLinearGradient(xBordG, yCentreRuban, xBordG + wDegra, yCentreRuban);
      degradeG.addColorStop(0, `rgba(242, 177, 73, ${alphaCache})`);
      degradeG.addColorStop(1, "rgba(242, 177, 73, 0)");
      drawingContext.fillStyle = degradeG;
      rect(xBordG, yCentreRuban - hauteurRuban / 2, wDegra, hauteurRuban);

      let degradeD = drawingContext.createLinearGradient(xBordD - wDegra, yCentreRuban, xBordD, yCentreRuban);
      degradeD.addColorStop(0, "rgba(242, 177, 73, 0)");
      degradeD.addColorStop(1, `rgba(242, 177, 73, ${alphaCache})`);
      drawingContext.fillStyle = degradeD;
      rect(xBordD - wDegra, yCentreRuban - hauteurRuban / 2, wDegra, hauteurRuban);
    }
    pop();
  }
}