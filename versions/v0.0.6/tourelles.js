// Représente une tourelle posée sur l'un des 40 slots du mur (5 colonnes × 8 lignes) et stockée dans tabTourelles (sketch.js)
// Créée par Magasin.placerTourelle() (magasin.js) sur le slot choisi via ui.colonne et ui.case (ui.js)
class Tourelle {
  constructor(type, position, colonne = 0) {
    // Type de tourelle (1 à 8), numéro de ligne (1 à 8, avec posY = position * 50 + 100)
    // et numéro de colonne (0 = la plus proche du rempart, jusqu'à NB_COLONNES_TOURELLES - 1, voir fonctions.js)
    this.type = type;
    this.position = position;
    this.colonne = colonne;
    this.rotation // Non utilisée
    this.degats;
    this.cout; // Ancien prix en pièces (remplacé par les coûts en minerais tabPrix dans sketch.js)
    this.nom;
    this.setCooldown; // Multiplicateur de délai de base (× 60 frames pour les projectiles, × 12 frames pour laser et lance-flammes)
    this.cooldown; // Compteur de frames avant le prochain tir ou tick de dégâts

    // Référence vers l'ennemi ciblé par la tourelle rotative (type 3) ; cibleX/Y/Vit ne sont pas utilisés
    this.cibleX = 0;
    this.cibleY = 0;
    this.cibleVit = 0;
    this.cible = null;

    // Ennemis actuellement brûlés par cette tourelle lance-flammes (type 8)
    this.tabBrules = [];

    // Pièges posés par ce générateur de pièges (type 6) pour pouvoir les supprimer avec la tourelle
    this.mesPieges = [];

    // Alterne entre 1 et 2 pour éviter qu'une même explosion de bombardier (type 7) touche deux fois le même ennemi
    this.explosion = 0;

    this.survol = false;
    this.survolCapacite = -1;

    this.confirmerSuppr = false

    this.degatsParSeconde = 1

    this.chronoCraft = tabTempsCraft[this.type - 1]
    this.craftTermine = false
    progressCraftTourelles[progressCraftTourelles.length] = String(this.position) + "_" + String(this.colonne)

    this.chronoEtincelle = 0;  // Cadence d'émission des étincelles de forge
    this.particulesCraft = []; // Étincelles en cours (coordonnées monde)
    this.timerFinCraft = 0;    // Durée du flash + onde à l'achèvement (0,45 s)

    // Stats propres à chaque type de tourelle
    if (this.type == 1) {
      this.degats = 10;
      this.cout = 75;
      this.nom = "Tourelle classique";
      this.setCooldown = 1;
      this.cooldown = 60;
      this.degatsParSeconde = 1
    } else if (this.type == 2) {
      this.degats = 5;
      this.cout = 200;
      this.nom = "Tourelle minigun";
      this.setCooldown = 1;
      this.cooldown = 50; // Démarre juste avant le premier palier de rafale (40)
      this.cooldown2 = 0; // Non utilisée
      this.nbTir = 5 // Non utilisée
      this.degatsParSeconde = 5
    } else if (this.type == 3) {
      this.degats = 12;
      this.cout = 150;
      this.nom = "Tourelle rotative";
      this.setCooldown = 1;
      this.cooldown = 60;
      this.degatsParSeconde = 1
    } else if (this.type == 4) {
      this.degats = 3;
      this.cout = 250;
      this.nom = "Tourelle laser";
      this.setCooldown = 1;
      this.cooldown = 12;
      this.degatsParSeconde = 12
    } else if (this.type == 5) {
      this.degats = 50;
      this.cout = 300;
      this.nom = "Tourelle sniper";
      this.setCooldown = 2; // Tire toutes les 2 secondes (120 frames)
      this.cooldown = 60;
      this.degatsParSeconde = 0.5
    } else if (this.type == 6) {
      this.degats = 25;
      this.cout = 350;
      this.nom = "Générateur de pièges";
      this.setCooldown = 1;
      this.cooldown = 60;
      this.mesPieges = [];
      this.degatsParSeconde = 1
    } else if (this.type == 7) {
      this.degats = 25;
      this.cout = 400;
      this.nom = "Tourelle bombardier";
      this.cooldown = 60;
      this.setCooldown = 1;
      this.explosion = 2;
      this.ondeActive = false;
      this.degatsParSeconde = 1
    } else if (this.type == 8) {
      this.degats = 10;
      this.cout = 150;
      this.nom = "Tourelle lance-flammes";
      this.cooldown = 12;
      this.setCooldown = 1;
      this.tabBrules = [];
      this.degatsParSeconde = 12
    }
  }

  // Calcule l'angle de tir pour anticiper le déplacement horizontal et l'oscillation de vol de la cible (en coordonnées monde)
  obtenirAngleCible(posX, posY) {
    if (this.cible == null || this.cible.vivant == false || this.cible.tombe == true) {
      return PI; // Vers la gauche par défaut
    }

    let vitesseProjectile = 10; // Même vitesse que this.vitesse dans projectile.js
    let cibleY = (typeof this.cible.getYVisuel === "function") ? this.cible.getYVisuel() : this.cible.y;
    let dx = this.cible.x - posX;
    let dy = cibleY - posY;

    // Vitesse horizontale de l'ennemi
    let vx = this.cible.vitX || 0;
    let vy = 0;

    // Résolution du temps d'interception entre le projectile et l'ennemi
    let a = (vx * vx + vy * vy) - (vitesseProjectile * vitesseProjectile);
    let b = 2 * (dx * vx + dy * vy);
    let c = dx * dx + dy * dy;

    let delta = b * b - 4 * a * c;

    // Si le tir ne peut pas rattraper la cible, on vise sa position actuelle
    if (delta < 0) {
      return atan2(dy, dx);
    }

    let t1 = (-b - Math.sqrt(delta)) / (2 * a);
    let t2 = (-b + Math.sqrt(delta)) / (2 * a);
    let t = -1;

    // On garde le plus petit temps positif
    if (t1 > 0 && t2 > 0) {
      t = Math.min(t1, t2);
    } else if (t1 > 0) {
      t = t1;
    } else if (t2 > 0) {
      t = t2;
    }

    if (t <= 0) {
      return atan2(dy, dx);
    }

    // Position prévue de l'ennemi au moment de l'impact (inclut la sinusoïde de vol de la chauve-souris)
    let xFutur = this.cible.x + vx * t;
    let yFutur = cibleY;

    if (this.cible.type == 1) {
      for (let iter = 0; iter < 2; iter++) {
        yFutur = this.cible.y + Math.sin(((this.cible.chrono + t) / vitesseRefFPS) * 2) * 20;
        t = dist(posX, posY, xFutur, yFutur) / vitesseProjectile;
        xFutur = this.cible.x + vx * t;
      }
      yFutur = this.cible.y + Math.sin(((this.cible.chrono + t) / vitesseRefFPS) * 2) * 20;
    }

    return atan2(yFutur - posY, xFutur - posX);
  }

  // Dessine la tourelle à sa position écran (posX + scrollTerrain)
  afficher() {
    let posX = this.posXTourelle();
    let posY = this.position * 50 + 100;

    if (this.craftTermine == true) {
      push();

      // Rendu fixe (base blanche + canon à gauche) pour tous les types sauf la rotative
      if (this.type == 1) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 2) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 3) {
        // Tourelle rotative : verrouille l'ennemi valide (vivant, non tombé, non fou) le plus éloigné en coordonnées monde
        if (this.cible == null || this.cible.vivant == false || this.cible.tombe == true || this.cible.estFou == true || v.pause == true) {
          let distanceMax = -1;
          this.cible = null;

          for (let i = 0; i < v.tabEnnemi.length; i++) {
            let ennemiActuel = v.tabEnnemi[i];
            if (ennemiActuel.vivant == true && ennemiActuel.tombe == false && ennemiActuel.estFou == false) {
              let ennemiY = (typeof ennemiActuel.getYVisuel === "function") ? ennemiActuel.getYVisuel() : ennemiActuel.y;
              let distAct = dist(ennemiActuel.x, ennemiY, posX, posY);
              if (distAct > distanceMax) {
                distanceMax = distAct;
                this.cible = ennemiActuel;
              }
            }
          }
        }

        push();
        translate(posX + scrollTerrain, posY);

        let angleRotation = this.obtenirAngleCible(posX, posY);
        rotate(angleRotation);

        ellipseMode(CENTER);
        // Base de la tourelle
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(0, 0, 35, 35);

        // Canon orienté selon angleRotation
        fill("black");
        noStroke();
        ellipse(35 / 2, 0, 10, 10);

        pop();
      } else if (this.type == 4) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 5) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 6) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 7) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      } else if (this.type == 8) {
        ellipseMode(CENTER);
        fill("white");
        stroke("black");
        strokeWeight(1.5);
        ellipse(posX + scrollTerrain, posY, 35, 35);
        fill("black");
        noStroke();
        ellipse(posX - 17 + scrollTerrain, posY, 10, 10);
      }
      if (this.timerFinCraft > 0) {
        let dtFin = (1 / 60) * deltemps * vitJeu;
        this.timerFinCraft = max(0, this.timerFinCraft - dtFin);
        let progFin = 1 - this.timerFinCraft / 0.45;
        let easeFin = 1 - pow(1 - progFin, 3);
        let fx = posX + scrollTerrain;
        let fy = posY;

        push();
        ellipseMode(CENTER);
        // Flash blanc-doré rapide sur la tourelle
        noStroke();
        fill(255, 248, 200, (1 - progFin) * 200);
        circle(fx, fy, 35 * lerp(1.18, 1, easeFin));

        // Onde de choc circulaire or -> émeraude
        noFill();
        let cOnde = lerpColor(color(255, 230, 110), color(80, 235, 115), progFin);
        cOnde.setAlpha((1 - progFin) * 230);
        stroke(cOnde);
        strokeWeight(lerp(3, 0.8, progFin));
        circle(fx, fy, lerp(18, 48, easeFin));
        pop();

        this.mettreAJourEtAfficherParticules(dtFin);
      } else if (this.particulesCraft.length > 0) {
        this.mettreAJourEtAfficherParticules((1 / 60) * deltemps * vitJeu);
      }

      pop();
    } else {
      let cleCraft = String(this.position) + "_" + String(this.colonne);
      let idxCraft = progressCraftTourelles.indexOf(cleCraft);
      let cx = xSlotTourelle(this.colonne) + scrollTerrain;
      let cy = posY;

      if (idxCraft >= 0 && idxCraft < nbFabrications()) {
        if (this.chronoCraft > 0) {
          let dt = (1 / 60) * deltemps * vitJeu * vitesseCraft();
          this.chronoCraft = max(0, this.chronoCraft - dt);

          let dureeTotale = max(0.001, tabTempsCraft[this.type - 1]);
          let tempsEcoule = max(0, dureeTotale - this.chronoCraft);
          let progression = constrain(tempsEcoule / dureeTotale, 0, 1);

          // Légère vibration de forge au-delà de 82 %
          let vibX = 0;
          let vibY = 0;
          if (progression > 0.82) {
            let amp = map(progression, 0.82, 1, 0, 0.85);
            vibX = sin(tempsEcoule * 55) * amp;
            vibY = cos(tempsEcoule * 47) * amp;
          }
          let tx = cx + vibX;
          let ty = cy + vibY;

          push();
          ellipseMode(CENTER);

          // 1. Socle sombre autonome (lisible aussi hors pause)
          rectMode(CENTER);
          fill(26, 20, 10, 205);
          stroke(lerpColor(color(132, 108, 62), color(231, 177, 18), progression));
          strokeWeight(1.5);
          rect(cx, cy, 36, 36, 3);

          // 2. Cuve de progression verticale (ambre -> vert émeraude -> vert vif)
          noStroke();
          fill(14, 18, 12, 220);
          rect(cx, cy, 24, 24, 3);

          let hautJauge = 22 * progression;
          if (hautJauge > 0.5) {
            let couleurJauge = lerpColor(color(185, 118, 16, 215), color(0, 168, 48, 230), progression);
            if (progression > 0.85) {
              couleurJauge = lerpColor(couleurJauge, color(120, 255, 130, 245), map(progression, 0.85, 1, 0, 0.55));
            }
            rectMode(CORNER);
            fill(couleurJauge);
            rect(cx - 11, cy + 11 - hautJauge, 22, hautJauge, 2);

            if (progression < 0.99) {
              stroke(255, 242, 155, 170);
              strokeWeight(1.2);
              line(cx - 10, cy + 11 - hautJauge, cx + 10, cy + 11 - hautJauge);
            }
          }

          // 3. Construction évolutive de la silhouette en 3 étapes
          // Étape A (0 -> 35 %) : tracé circulaire de l'armature
          let progArc = constrain(progression / 0.35, 0, 1);
          noFill();
          stroke(231, 177, 18, 220);
          strokeWeight(1.6);
          arc(tx, ty, 20, 20, -HALF_PI, -HALF_PI + TWO_PI * progArc);

          // Étape B (25 -> 75 %) : forge du corps blanc
          if (progression > 0.25) {
            let progBase = constrain((progression - 0.25) / 0.5, 0, 1);
            let easeBase = 1 - pow(1 - progBase, 3);
            let diamBase = lerp(6, 19, easeBase);
            noStroke();
            fill(255, 255, 255, lerp(70, 255, easeBase));
            circle(tx, ty, diamBase);

            if (progBase < 0.95) {
              fill(255, 200, 75, (1 - progBase) * 150);
              circle(tx, ty, diamBase * 0.55);
            }
          }

          // Étape C (60 -> 100 %) : apparition et glissement du canon vers la gauche
          if (progression > 0.6) {
            let progCanon = constrain((progression - 0.6) / 0.4, 0, 1);
            let easeCanon = 1 - pow(1 - progCanon, 3);
            let canonX = lerp(tx, tx - 9.5, easeCanon);
            noStroke();
            fill(0, 0, 0, lerp(110, 255, easeCanon));
            circle(canonX, ty, lerp(2.5, 6, easeCanon));
          }

          // 4. 16 points alignés sur les rivets de ui_3.js (±15 px -> carré 30 × 30)
          let cote = 30;
          let nbPoints = 16;
          let pas = (cote * 4) / nbPoints; // 7,5 px
          let nbAllumes = floor(progression * nbPoints);

          noStroke();
          for (let i = 0; i < nbPoints; i++) {
            let pt = this.positionSurCarre(cx, cy, cote, i * pas);
            if (i < nbAllumes) {
              let cPt = lerpColor(color(231, 177, 18), color(115, 245, 130), progression);
              let pulse = progression > 0.8 ? sin(tempsEcoule * 18 + i * 0.7) * 0.45 : 0;
              fill(cPt);
              circle(pt.x, pt.y, 3.2 + pulse);
            } else {
              fill(132, 108, 62, 135);
              circle(pt.x, pt.y, 2.2);
            }
          }

          pop();

          // 5. Émission d'étincelles depuis le point en cours de verrouillage
          this.chronoEtincelle += dt;
          let intervalle = lerp(0.32, 0.065, progression);
          if (this.chronoEtincelle >= intervalle) {
            this.chronoEtincelle = 0;
            let source = this.positionSurCarre(cx, cy, cote, min(nbAllumes, nbPoints - 1) * pas);
            let ang = random(TWO_PI);
            let vit = random(14, 34) * lerp(0.7, 1.35, progression);
            let vieP = random(0.2, 0.42);
            this.particulesCraft.push({
              x: source.x - scrollTerrain,
              y: source.y,
              vx: cos(ang) * vit,
              vy: sin(ang) * vit,
              vie: vieP,
              vieMax: vieP,
              taille: random(1.8, 3.0),
              couleur: random(1) < 0.55 ? [255, 225, 110] : [115, 245, 130]
            });
          }

          this.mettreAJourEtAfficherParticules(dt);
        } else if (this.craftTermine == false) {
          this.craftTermine = true;
          this.timerFinCraft = 0.45;
          progressCraftTourelles.splice(idxCraft, 1);

          // Gerbe d'étincelles à l'achèvement
          for (let s = 0; s < 10; s++) {
            let ang = (TWO_PI / 10) * s + random(-0.2, 0.2);
            let vit = random(28, 56);
            let vieP = random(0.28, 0.45);
            this.particulesCraft.push({
              x: posX,
              y: posY,
              vx: cos(ang) * vit,
              vy: sin(ang) * vit,
              vie: vieP,
              vieMax: vieP,
              taille: random(2.2, 3.6),
              couleur: s % 2 == 0 ? [255, 240, 140] : [110, 245, 130]
            });
          }
        }
      } else if (idxCraft > 0) {
        // Tourelle en file d'attente : plan discret + rang (#2, #3...)
        push();
        ellipseMode(CENTER);
        rectMode(CENTER);
        fill(28, 22, 10, 155);
        stroke(132, 108, 62, 150);
        strokeWeight(1.5);
        rect(cx, cy, 36, 36, 3);

        noStroke();
        fill(231, 177, 18, 95);
        circle(cx - 15, cy - 15, 2.2);
        circle(cx + 15, cy - 15, 2.2);
        circle(cx - 15, cy + 15, 2.2);
        circle(cx + 15, cy + 15, 2.2);

        let respiration = 0.5 + 0.5 * sin(chrono8 * 0.08 + idxCraft);
        noFill();
        stroke(231, 177, 18, lerp(65, 130, respiration));
        strokeWeight(1.2);
        circle(cx, cy, 20);

        noStroke();
        fill(231, 177, 18, lerp(160, 230, respiration));
        textFont(Police_8);
        textStyle(NORMAL);
        textAlign(CENTER, CENTER);
        textSize(11);
        text("#" + (idxCraft + 1), cx, cy + 1);
        pop();
      }
    }
  }

  // Position X monde du centre de la tourelle : légèrement à gauche du centre de son slot (xSlotTourelle dans fonctions.js)
  posXTourelle() {
    return xSlotTourelle(this.colonne) - 5;
  }

  // true si la souris est exactement sur le corps de la tourelle
  sourisSurCorps() {
    return verifContact(sourisMondeX() - scrollTerrain, sourisMondeY(), 0, 0, this.posXTourelle(), this.position * 50 + 100, 40, 40) == true;
  }

  // true si la souris est sur le corps, l'infobulle ou la zone des capacités de la tourelle (ces deux dernières seulement si elle est déjà survolée)
  sourisDansZoneSurvol() {
    let posX = this.posXTourelle();
    let posY = this.position * 50 + 100;
    let mx = sourisMondeX() - scrollTerrain;
    let my = sourisMondeY();

    push();
    textFont(Police_8);
    textStyle(NORMAL);
    textSize(15);
    let largeurNom = textWidth(this.nom);
    pop();

    let surInfobulle = verifContact(mx, my, 0, 0, posX - 20 - (5 + largeurNom) / 2, posY + 9, largeurNom + 5, 52) == true && this.survol == true;
    let surZoneCapa = verifContact(mx, my, 0, 0, posX + 11, posY, 62, 64) == true && this.survol == true;

    return this.sourisSurCorps() || surInfobulle || surZoneCapa || this.survolCapacite != -1;
  }

  // Dessine l'infobulle au survol ; actif est décidé dans sketch.js pour qu'une seule tourelle à la fois affiche la sienne
  afficherSurvol(actif = true) {
    let posX = this.posXTourelle();
    let posY = this.position * 50 + 100;

    if (actif) {
      this.survol = true;
      push();

      // Fond de l'infobulle pour rester lisible par-dessus les tourelles voisines
      textFont(Police_8);
      textStyle(NORMAL);
      textSize(15);
      let largeurFond = max(textWidth(this.nom), 70) + 14;
      noStroke();
      fill(255, 215, 90, 215);
      rectMode(CORNER);
      if (v.pause == true) {
        rect(posX + scrollTerrain - 25 - largeurFond + 7, posY - 24, largeurFond, 64, 4);
      } else {
        rect(posX + scrollTerrain - 25 - largeurFond + 7, posY - 24, largeurFond, 39, 4);
      }

      textAlign(RIGHT, BASELINE);
      textSize(15);
      fill("black");
      text(this.nom, posX + scrollTerrain - 25, posY - 7);
      textSize(12);
      text("Dégats : " + (Math.round(this.degats * 10) / 10), posX + scrollTerrain - 25, posY + 7);

      if (v.pause == true) {
        rectMode(CORNER);
        noStroke();
        fill("red");
        rect(posX + scrollTerrain - 95, posY + 13, 70, 20);
        textAlign(CENTER, BASELINE);
        fill("black");
        text(this.confirmerSuppr ? "Confirmer" : "Supprimer", posX + scrollTerrain - 60, posY + 28);

        if (this.capacite && this.capacite.tabTypes.length > 0) {
          let rayon = 38;
          let pasAngle = PI / 6;

          for (let capacitePos = 0; capacitePos < this.capacite.tabTypes.length; capacitePos++) {
            let typeCapa = this.capacite.tabTypes[capacitePos];
            let indexType = typeCapa - 1;
            let angle = (capacitePos - (this.capacite.tabTypes.length - 1) / 2) * pasAngle;
            let canonXFin = posX + scrollTerrain + cos(angle) * rayon;
            let canonYFin = posY + sin(angle) * rayon;

            push();
            textFont("Sans-serif");
            textStyle(NORMAL);
            textSize(10);
            let texteCap = this.capacite.tabNiveauxNoms[indexType] + " " + this.capacite.tabNiveaux[capacitePos];
            let ajout = textWidth(texteCap) + 26;

            if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonXFin, canonYFin, 16, 16) == true || (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonXFin + ajout / 2 - 2, canonYFin, 16 + ajout, 20) == true && this.survolCapacite == capacitePos)) {
              this.survolCapacite = capacitePos;

              stroke("black");
              strokeWeight(1.5);
              fill(255, 215, 90);
              rectMode(CENTER);
              rect(canonXFin + ajout / 2 - 2, canonYFin, 16 + ajout, 20);
              line(canonXFin + ajout - 6, canonYFin - 3, canonXFin + ajout, canonYFin + 3);
              line(canonXFin + ajout - 6, canonYFin + 3, canonXFin + ajout, canonYFin - 3);
              textAlign(LEFT, BASELINE);
              noStroke();
              fill("black");
              text(texteCap, canonXFin + 13, canonYFin + 4);
            } else if (this.survolCapacite == capacitePos) {
              this.survolCapacite = -1;
            }
            fill(255, 215, 90);
            stroke("black");
            strokeWeight(1.5);
            rectMode(CENTER);
            rect(canonXFin, canonYFin, 16, 16);

            imageMode(CENTER);
            image(imgCapacites[indexType], canonXFin, canonYFin, 12, 12);
            pop();
          }
        }
      } else {
        this.survolCapacite = -1;
      }

      pop();
    } else {
      this.survol = false;
      this.confirmerSuppr = false;
      this.survolCapacite = -1;
    }
  }

  // Gère le tir ou l'attaque de zone de la tourelle pendant les vagues (physique en coordonnées monde, rendu avec + scrollTerrain)
  tirer() {
    if (this.craftTermine == true) {
      let posX = this.posXTourelle();
      let posY = this.position * 50 + 100;
      this.degats = Math.round(this.degats * 100) / 100;

      // Active uniquement quand la vague est lancée (v.pause == false dans vagues.js)
      if (v.pause == false) {
        if (this.type == 1) {
          // Tourelle classique : tire un projectile de type 1 toutes les 60 frames
          if (this.cooldown < 1) {
            this.cooldown = this.setCooldown * 60;

            let angleTir = 0;

            let proj = new Projectile(
              posX - taille / 2,
              this.position * 50 + 100,
              20,
              couleur2,
              1,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj.capacite = this.capacite;
            tabProjectile.push(proj);
          }
          this.cooldown -= 1 * deltemps * vitJeu;
        } else if (this.type == 2) {
          // Tourelle minigun : envoie 5 projectiles de type 2 (aux paliers 40, 30, 20, 10, 0) sur un cycle de 100 frames
          if (this.prochainTirRafale === undefined) {
            this.prochainTirRafale = 40; // Premier tir déclenché dès que cooldown passe sous 40
          }

          this.cooldown -= 1 * deltemps * vitJeu;

          // Tant qu'on franchit un palier de rafale (40 -> 30 -> 20 -> 10 -> 0)
          while (this.cooldown <= this.prochainTirRafale && this.prochainTirRafale >= 0) {
            let angleTir = 0;

            let proj = new Projectile(
              posX - taille / 2,
              this.position * 50 + 100,
              20,
              couleur2,
              2,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj.capacite = this.capacite;
            tabProjectile.push(proj);

            this.prochainTirRafale -= 10; // Passe au palier suivant (40 -> 30 -> 20 -> 10 -> 0)
          }

          // Fin de la rafale et du temps de recharge : on relance un cycle de 100 frames
          if (this.cooldown < 0) {
            this.cooldown += 100;
            this.prochainTirRafale = 40;
          }
        } else if (this.type == 3) {
          // Tourelle rotative : envoie un projectile de type 3 vers la position anticipée de sa cible toutes les 60 frames
          if (this.cooldown < 1) {
            this.cooldown = this.setCooldown * 60;

            if (this.cible != null && (this.cible.vivant == false || this.cible.tombe == true || this.cible.estFou == true)) {
              this.cible = null;
            }

            let angleTir = this.obtenirAngleCible(posX, posY);

            let proj = new Projectile(
              posX,
              posY,
              20,
              color(200, 50, 50),
              3,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj.capacite = this.capacite;
            tabProjectile.push(proj);
          }
          this.cooldown -= 1 * deltemps * vitJeu;
        } else if (this.type == 4) {
          // Tourelle laser : traverse toute la rangée jusqu'à X = 0 (monde) et retire this.degats toutes les 12 frames aux ennemis touchés
          let demiEpaisseurLaser = 5; // strokeWeight(10) / 2
          let rayonAffiche = false;
          let tickDegats = (this.cooldown <= 1);

          if (tickDegats) {
            this.cooldown = this.setCooldown * 12;
          }

          for (let a = v.tabEnnemi.length - 1; a >= 0; a--) {
            if (!v.tabEnnemi[a]) continue;
            if (v.tabEnnemi[a].tombe == true || v.tabEnnemi[a].estFou == true) continue;

            let ennemiY = (typeof v.tabEnnemi[a].getYVisuel === "function")
              ? v.tabEnnemi[a].getYVisuel()
              : v.tabEnnemi[a].y;
            let dansFaisceau = Math.abs(ennemiY - posY) <= v.tabEnnemi[a].taille + demiEpaisseurLaser;

            if (dansFaisceau && v.tabEnnemi[a].x < posX - 20) {
              if (!rayonAffiche) {
                rayonAffiche = true;
                push();
                fill("red");
                stroke("red");
                strokeWeight(10);
                strokeCap(ROUND);
                line(posX + scrollTerrain - 20, posY, 0 + scrollTerrain, posY);
                pop();
              }

              // Applique les dégâts et affiche le texte flottant dans ui.js
              if (tickDegats) {
                ui.tabDegatsOpa[ui.tabDegats.length] = 100;
                ui.tabDegatsX[ui.tabDegats.length] = v.tabEnnemi[a].x;
                ui.tabDegatsY[ui.tabDegats.length] = ennemiY;
                ui.tabDegats[ui.tabDegats.length] = Math.round(this.degats * 10) / 10;

                if (v.tabEnnemi[a].vie <= this.degats) {
                  coins += v.tabEnnemi[a].coins;

                  ui.tabRewardsOpa[ui.tabRewards.length] = 100;
                  ui.tabRewardsX[ui.tabRewards.length] = v.tabEnnemi[a].x;
                  ui.tabRewardsY[ui.tabRewards.length] = ennemiY;
                  ui.tabRewards[ui.tabRewards.length] = v.tabEnnemi[a].coins;

                  v.tabEnnemi[a].tombe = true;
                  v.tabTombes[a] = chrono8 + 180;
                } else {
                  v.tabEnnemi[a].vie -= this.degats;
                  if (this.capacite) {
                    this.capacite.appliquerEffetImpact(v.tabEnnemi[a]);
                  }
                }
              }
            }
          }
          this.cooldown -= 1 * deltemps * vitJeu;
        } else if (this.type == 5) {
          // Tourelle sniper : tire un projectile de type 4 toutes les 120 frames (setCooldown = 2)
          if (this.cooldown < 1) {
            this.cooldown = this.setCooldown * 60;

            let angleTir = 0;

            let proj = new Projectile(
              posX - taille / 2,
              this.position * 50 + 100,
              20,
              couleur2,
              4,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj.capacite = this.capacite;
            tabProjectile.push(proj);
          }
          this.cooldown -= 1 * deltemps * vitJeu;
        } else if (this.type == 6) {
          // Générateur de pièges : pose une seule fois deux pièges fixes (type 5) devant la ligne
          if (this.cooldown >= 60) {
            let angleTir = 0;
            let decalageColonne = this.colonne * 15 - 200;
            this.mesPieges = [];

            let proj1 = new Projectile(
              decalageChateau() + width / 3 + decalageColonne,
              this.position * 50 + 100,
              20,
              couleur2,
              5,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj1.capacite = this.capacite;
            tabProjectile.push(proj1);
            this.mesPieges.push(proj1);

            let proj2 = new Projectile(
              decalageChateau() + (width / 3) * 1.8 + decalageColonne,
              this.position * 50 + 100,
              20,
              couleur2,
              5,
              this.degats,
              posX,
              posY,
              angleTir,
              null
            );

            proj2.capacite = this.capacite;
            tabProjectile.push(proj2);
            this.mesPieges.push(proj2);

            this.cooldown = 0;
          }
        } else if (this.type == 7) {
          // Tourelle bombardier : déclenche une onde de choc circulaire (rayon max 150 px) toutes les 60 frames
          let dureeCycle = this.setCooldown * 60;

          if (this.cooldown <= 0) {
            this.cooldown += dureeCycle;
            // Alterne l'ID d'explosion pour qu'un ennemi ne prenne des dégâts qu'une fois par onde
            this.explosion = (this.explosion == 2) ? 1 : 2;
            // Garantit au moins un calcul d'explosion même si deltemps * vitJeu dépasse 20 frames
            this.ondeActive = true;
          }

          this.cooldown -= 1 * deltemps * vitJeu;
          let cooldownInverse = dureeCycle - this.cooldown;

          if (this.ondeActive || cooldownInverse <= 20) {
            this.ondeActive = false;
            let progOnde = constrain(cooldownInverse / 20, 0, 1);
            let rayonOnde = 150 * progOnde;

            if (cooldownInverse <= 20) {
              push();
              ellipseMode(CENTER);
              noFill();
              strokeWeight(3);
              let alphaOnde = cooldownInverse <= 10 ? 255 : (100 - (100 * (cooldownInverse - 10) / 10));
              stroke(255, 165, 0, alphaOnde);
              ellipse(posX + scrollTerrain, posY, rayonOnde * 2);
              fill("white");
              stroke("black");
              strokeWeight(1.5);
              ellipse(posX + scrollTerrain, posY, 35, 35);
              noStroke();
              fill("black");
              ellipse(posX + scrollTerrain - 17, posY, 10, 10);
              pop();
            }

            for (let a = v.tabEnnemi.length - 1; a >= 0; a--) {
              let ennemi = v.tabEnnemi[a];
              if (!ennemi) continue;
              if (ennemi.tombe == true || ennemi.estFou == true) continue;

              let ennemiY = (typeof ennemi.getYVisuel === "function")
                ? ennemi.getYVisuel()
                : ennemi.y;

              if (dist(ennemi.x, ennemiY, posX, posY) <= rayonOnde + ennemi.taille) {
                if (ennemi.toucheParExplosion != this.explosion) {
                  ennemi.toucheParExplosion = this.explosion;
                  ui.tabDegatsOpa[ui.tabDegats.length] = 100;
                  ui.tabDegatsX[ui.tabDegats.length] = ennemi.x;
                  ui.tabDegatsY[ui.tabDegats.length] = ennemiY;
                  ui.tabDegats[ui.tabDegats.length] = Math.round(this.degats * 10) / 10;

                  if (ennemi.vie <= this.degats) {
                    coins += ennemi.coins;

                    ui.tabRewardsOpa[ui.tabRewards.length] = 100;
                    ui.tabRewardsX[ui.tabRewards.length] = ennemi.x;
                    ui.tabRewardsY[ui.tabRewards.length] = ennemiY;
                    ui.tabRewards[ui.tabRewards.length] = ennemi.coins;

                    ennemi.tombe = true;
                    v.tabTombes[a] = chrono8 + 180;
                  } else {
                    ennemi.vie -= this.degats;
                    if (this.capacite) {
                      this.capacite.appliquerEffetImpact(ennemi);
                    }
                  }
                }
              }
            }
          }
        } else if (this.type == 8) {
          // Tourelle lance-flammes : projette un jet de flammes de posX - 20 jusqu'à X = 200 + decalageChateau() (monde, la portée ne change pas avec la longueur du terrain)
          let demiEpaisseurFlammes = 12.5; // strokeWeight(25) / 2
          let tickDegats = (this.cooldown <= 1);

          if (tickDegats) {
            this.cooldown = this.setCooldown * 12;
          }

          push();
          fill(255, 165, 0, 80);
          stroke(255, 165, 0, 80);
          strokeWeight(25);
          strokeCap(ROUND);
          line(posX + scrollTerrain - 20, posY, 200 + decalageChateau() + scrollTerrain, posY);
          pop();

          // Enflamme et enregistre chaque ennemi valide qui entre dans le jet
          for (let a = v.tabEnnemi.length - 1; a >= 0; a--) {
            if (!v.tabEnnemi[a]) continue;
            if (v.tabEnnemi[a].tombe == true || v.tabEnnemi[a].estFou == true) continue;

            let ennemiY = (typeof v.tabEnnemi[a].getYVisuel === "function")
              ? v.tabEnnemi[a].getYVisuel()
              : v.tabEnnemi[a].y;
            let dansJetFlammes = Math.abs(ennemiY - posY) <= v.tabEnnemi[a].taille + demiEpaisseurFlammes;

            if (dansJetFlammes && v.tabEnnemi[a].x > 200 + decalageChateau() && v.tabEnnemi[a].x < posX - 20 && this.tabBrules.indexOf(v.tabEnnemi[a]) == -1) {
              this.tabBrules[this.tabBrules.length] = v.tabEnnemi[a];
              v.tabEnnemi[a].enflamme = true;
            }
          }

          // Inflige des dégâts toutes les 12 frames à tous les ennemis enregistrés dans tabBrules
          for (let a = this.tabBrules.length - 1; a >= 0; a--) {
            let ennemi = this.tabBrules[a];

            // Retire l'ennemi s'il n'existe plus, est déjà mort ou est devenu fou
            if (!ennemi || ennemi.coins === undefined || ennemi.tombe == true || ennemi.estFou == true) {
              this.tabBrules.splice(a, 1);
              continue;
            }

            if (tickDegats) {
              let ennemiY = (typeof ennemi.getYVisuel === "function")
                ? ennemi.getYVisuel()
                : ennemi.y;
              let dansJetFlammes = Math.abs(ennemiY - posY) <= ennemi.taille + demiEpaisseurFlammes;

              // Dégâts complets dans le jet de flammes, moitié en brûlure résiduelle une fois sorti de la portée
              let degatsFinaux = this.degats;
              if (dansJetFlammes && ennemi.x > 200 + decalageChateau() && ennemi.x < posX - 20) {
                degatsFinaux = Math.round(this.degats * 100) / 100;
              } else {
                degatsFinaux = Math.round((this.degats / 2) * 100) / 100;
              }

              ui.tabDegatsOpa[ui.tabDegats.length] = 100;
              ui.tabDegatsX[ui.tabDegats.length] = ennemi.x;
              ui.tabDegatsY[ui.tabDegats.length] = ennemiY;
              ui.tabDegats[ui.tabDegats.length] = Math.round(degatsFinaux * 10) / 10;

              if (ennemi.vie <= degatsFinaux) {
                // Retire l'ennemi de tabBrules avant de créditer les pièces et de poser sa tombe
                this.tabBrules.splice(a, 1);

                coins += ennemi.coins;

                ui.tabRewardsOpa[ui.tabRewards.length] = 100;
                ui.tabRewardsX[ui.tabRewards.length] = ennemi.x;
                ui.tabRewardsY[ui.tabRewards.length] = ennemiY;
                ui.tabRewards[ui.tabRewards.length] = ennemi.coins;

                ennemi.tombe = true;

                let indexReel = v.tabEnnemi.indexOf(ennemi);
                if (indexReel !== -1) {
                  v.tabTombes[indexReel] = chrono8 + 180;
                }
              } else {
                ennemi.vie -= degatsFinaux;
                if (this.capacite) {
                  this.capacite.appliquerEffetImpact(ennemi);
                  if (ennemi.estFou == true) {
                    ennemi.enflamme = false;
                    this.tabBrules.splice(a, 1);
                  }
                }
              }
            }
          }

          this.cooldown -= 1 * deltemps * vitJeu;
        }
      }
    }
  }

  // Renvoie la position (x, y) à une distance donnée sur le périmètre d'un carré (sens horaire)
  positionSurCarre(cx, cy, cote, distance) {
    let demi = cote / 2;
    let perimetre = cote * 4;
    let d = ((distance % perimetre) + perimetre) % perimetre;

    if (d < cote) {
      return { x: cx - demi + d, y: cy - demi };
    } else if (d < cote * 2) {
      return { x: cx + demi, y: cy - demi + (d - cote) };
    } else if (d < cote * 3) {
      return { x: cx + demi - (d - cote * 2), y: cy + demi };
    } else {
      return { x: cx - demi, y: cy + demi - (d - cote * 3) };
    }
  }

  // Met à jour et affiche les étincelles de craft (stockées en coordonnées monde)
  mettreAJourEtAfficherParticules(dt) {
    if (!this.particulesCraft || this.particulesCraft.length == 0) return;

    push();
    noStroke();
    ellipseMode(CENTER);
    for (let i = this.particulesCraft.length - 1; i >= 0; i--) {
      let p = this.particulesCraft[i];
      p.vie -= dt;
      if (p.vie <= 0) {
        this.particulesCraft.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= pow(0.08, dt);
      p.vy *= pow(0.08, dt);

      let ratio = constrain(p.vie / p.vieMax, 0, 1);
      fill(p.couleur[0], p.couleur[1], p.couleur[2], ratio * 255);
      circle(p.x + scrollTerrain, p.y, p.taille * lerp(0.4, 1, ratio));
    }
    pop();
  }

  // Méthode vide appelée dans jeu() de sketch.js (les collisions sont gérées dans sketch.js et dans tirer())
  verifierTouche() { }
}