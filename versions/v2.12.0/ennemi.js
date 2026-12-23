// Représente un ennemi instancié par Vagues.spawn() (vagues.js) et stocké dans v.tabEnnemi
/*
class Ennemi {
  constructor(x, y, taille, type) {
    // Coordonnées monde et dimensions de la hitbox (y est aligné sur les 8 lignes de tourelles dans vagues.js)
    this.x = x;
    this.y = y;
    this.vitY = 10; // Non utilisé actuellement (déplacement uniquement horizontal sur X)
    this.couleur = 0;
    this.taille = taille;

    this.spriteEnnemi = null;

    this.chrono = 0;
    this.chronoFleche = 0;

    // États de vie et de mort de l'ennemi (lus dans sketch.js et tourelles.js)
    this.vivant = true;
    this.vie = 100; // Valeur par défaut écrasée ci-dessous selon this.type
    this.tuee = false; // Reste à false s'il atteint le bord droit (sketch.js retire alors ses dégâts au mur), passe à true si un ennemi fou sort à gauche ou attaque
    this.coins = 0;
    this.tombe = false; // Passe à true à sa mort (dans sketch.js, tourelles.js ou ici via Folie) pour afficher sa tombe
    this.opacite = 0; // Opacité progressive à l'apparition (0 à 255)
    this.estFou = false; // Passe à true via la capacité Folie (capacites.js) : l'ennemi fait demi-tour et attaque les siens

    // Liste des instances de Projectile (projectile.js) ayant déjà touché cet ennemi pour éviter les dégâts multiples par frame
    this.projectileIgnores = [];

    // Identifiant de la dernière explosion de tourelle bombardier (type 7 dans tourelles.js) subie
    this.toucheParExplosion = 0;

    // Noms affichés au survol de la souris (indexés par this.type - 1)
    this.names = ["Chauve-souris", "Loup-garou", "Zombie", "Momie", "Archet Squelette"];

    // Passe à true lorsqu'il est touché par une tourelle lance-flammes (type 8 dans tourelles.js)
    this.enflamme = false;

    // Compteur d'animation (0 à 30 frames) pour la sortie de terre de la pierre tombale
    this.ageTombe = 0;

    // Archétype de l'ennemi (1 à 4) définissant sa vitesse (lue aussi par tourelles.js), sa vie, sa récompense et ses dégâts au mur
    this.type = type;

    if (this.type == 1) {
      this.vitX = 5 / 2.5;
      this.vie = 40;
      this.coins = 10;
      this.degats = 20;
    } else if (this.type == 2) {
      this.vitX = 10 / 2.5;
      this.vie = 30;
      this.coins = 20;
      this.degats = 20;
    } else if (this.type == 3) {
      this.vitX = 2 / 2.5;
      this.vie = 120;
      this.coins = 50;
      this.degats = 50;
    } else if (this.type == 4) {
      this.vitX = 1 / 2.5;
      this.vie = 300;
      this.coins = 100;
      this.degats = 100;
    } else if (this.type == 5) {
      this.vitX = 4 / 2.5;
      this.vie = 200;
      this.coins = 100;
      this.degats = 10;
    }

    // Sauvegarde des PV initiaux et variables d'animation de la barre de vie
    this.vieDepart = this.vie;
    this.vieFantome = this.vie;
    this.viePrecedente = this.vie;
    this.vieDepartFantome = this.vie;
    this.delaiFantome = 0;
    this.chronoFantome = 0;
    this.dureeAnimFantome = 18;
  }

  // Dessine le sprite orienté selon le sens de marche (retourné horizontalement si estFou)
  dessinerSpriteOriente(img, yPos = this.y, alpha = 255) {
    push();
    translate(this.x + scrollTerrain, yPos);
    if (this.estFou) {
      scale(-1, 1);
    }
    imageMode(CENTER);
    if (alpha < 255) {
      tint(255, alpha);
    }
    image(img, 0, 0, this.taille * 2 * taillesImagesENN[this.type - 1], this.taille * 2 * taillesImagesENN[this.type - 1]);
    pop();
  }

  // Dessine la barre de vie unifiée au-dessus de l'ennemi (vidage de droite à gauche + traînée fantôme)
  dessinerBarreDeVie(yVisuel, alpha = 255) {
    push();

    let vieActuelle = constrain(this.vie, 0, this.vieDepart);
    let alphaRatio = constrain(alpha / 255, 0, 1);

    // Détection d'une perte de PV pour déclencher la traînée fantôme
    if (vieActuelle < this.viePrecedente) {
      this.vieDepartFantome = this.vieFantome;
      this.delaiFantome = 10;
      this.chronoFantome = 0;
    } else if (vieActuelle > this.vieFantome) {
      this.vieFantome = vieActuelle;
      this.vieDepartFantome = vieActuelle;
      this.delaiFantome = 0;
      this.chronoFantome = this.dureeAnimFantome;
    }
    this.viePrecedente = vieActuelle;

    // Mise à jour du délai puis de la courbe Easing("easeOutCubic", t)
    if (this.delaiFantome > 0) {
      this.delaiFantome -= 1 * deltemps * vitJeu;
    } else if (this.chronoFantome < this.dureeAnimFantome) {
      this.chronoFantome = min(this.chronoFantome + 1 * deltemps * vitJeu, this.dureeAnimFantome);
      let t = this.chronoFantome / this.dureeAnimFantome;
      let progression = (typeof Easing === "function")
        ? Easing("easeOutCubic", t)
        : 1 - Math.pow(1 - t, 3);
      this.vieFantome = lerp(this.vieDepartFantome, vieActuelle, progression);
    } else {
      this.vieFantome = vieActuelle;
    }

    let ratioVie = this.vieDepart > 0 ? constrain(vieActuelle / this.vieDepart, 0, 1) : 0;
    let ratioFantome = this.vieDepart > 0 ? constrain(this.vieFantome / this.vieDepart, 0, 1) : 0;

    let largeurBarre = 40;
    let hauteurBarre = 10;
    let margeInt = 1.5;
    let largeurIntMax = largeurBarre - margeInt * 2;
    let hauteurIntMax = hauteurBarre - margeInt * 2;

    let barreX = this.x + scrollTerrain - largeurBarre / 2;
    let barreY = yVisuel - this.taille / 2 - 15;

    rectMode(CORNER);

    // 1. Fond sombre (dessiné EN PREMIER pour ne pas recouvrir la barre de vie)
    noStroke();
    fill(35, 26, 19, 195 * alphaRatio);
    rect(barreX, barreY, largeurBarre, hauteurBarre, 2);

    // 2. Traînée fantôme des dégâts récents
    let largeurFantome = largeurIntMax * ratioFantome;
    if (largeurFantome > 0.5 && ratioFantome > ratioVie) {
      fill(245, 225, 195, 190 * alphaRatio);
      rect(barreX + margeInt, barreY + margeInt, largeurFantome, hauteurIntMax, 1.5);
    }

    // 3. Barre de vie principale (ancrée à gauche, se vide de droite à gauche)
    let largeurVie = largeurIntMax * ratioVie;
    if (largeurVie > 0.5) {
      fill(
        this.estFou
          ? color(195, 70, 255, 255 * alphaRatio)
          : color(220, 38, 38, 255 * alphaRatio)
      );
      rect(barreX + margeInt, barreY + margeInt, largeurVie, hauteurIntMax, 1.5);

      // 4. Reflet lumineux calé strictement à l'intérieur de la barre
      fill(
        this.estFou
          ? color(230, 155, 255, 210 * alphaRatio)
          : color(242, 115, 115, 210 * alphaRatio)
      );
      rect(barreX + margeInt, barreY + margeInt, largeurVie, 2.8, 1);
    }

    // 5. Bordure dorée nette dessinée en dernier
    noFill();
    stroke(203, 162, 0, 255 * alphaRatio);
    strokeWeight(1.5);
    rect(barreX, barreY, largeurBarre, hauteurBarre, 2);

    pop();
  }

  // Retourne la hauteur réelle à l'écran (inclut l'oscillation de vol de la chauve-souris)
  getYVisuel() {
    let decalageY = (this.type == 1) ? Math.sin((this.chrono / vitesseRefFPS) * 2) * 20 : 0;
    return this.y + decalageY;
  }

  // Gère l'affichage de l'ennemi vivant (barre de vie, flammes, sprite, infobulle) ou de sa pierre tombale
  afficher() {
    // Fondu d'apparition progressif
    if (this.opacite < 255) {
      this.opacite = min(255, this.opacite + 3 * deltemps * vitJeu);
    }

    if (this.type == 5) {
      // Gestion du tir de flèches par l'archer squelette (type 5)
      this.chronoFleche += 1 * deltemps * vitJeu;

      if (this.chronoFleche >= vitesseRefFPS) {
        this.chronoFleche -= vitesseRefFPS;

        let angleTir = 0;

        let proj = new Projectile(
          this.x,
          this.y,
          20,
          couleur2,
          6,
          this.degats,
          this.x,
          this.y,
          angleTir,
          imgFleche
        );

        tabProjectile.push(proj);
      }
    }

    this.chrono += 1 * deltemps * vitJeu;

    if (this.tombe == false) {
      // Décalage visuel de vol pour la chauve-souris
      let yVisuel = this.getYVisuel();
      let alphaEntite = (this.type == 1) ? this.opacite : 255;

      // Affiche l'effet de flammes (imgFeu chargé dans sketch.js) si l'ennemi brûle
      if (this.enflamme == true) {
        push();
        imageMode(CENTER);
        image(imgFeu, this.x + scrollTerrain, yVisuel - this.taille / 2, this.taille * 3, this.taille * 3);
        pop();
      }

      // Indicateur visuel violet lorsque l'ennemi est sous l'effet de la Folie (placé à gauche de la barre sans chevauchement)
      if (this.estFou == true) {
        push();
        noFill();
        stroke(195, 70, 255, 210);
        strokeWeight(2.5);
        ellipse(this.x + scrollTerrain, yVisuel, this.taille * 2.1, this.taille * 2.1);

        noStroke();
        fill(215, 110, 255);
        textStyle(BOLD);
        textAlign(RIGHT, CENTER);
        textFont(Police_8);
        textSize(12);
        text("?!", this.x + scrollTerrain - 24, yVisuel - this.taille / 2 - 10);
        pop();
      }

      // Affichage du sprite selon le type
      if (this.spriteEnnemi == null) {
        if (this.type == 1) this.spriteEnnemi = imgCS;
        else if (this.type == 2) this.spriteEnnemi = imgLG;
        else if (this.type == 3) this.spriteEnnemi = imgZB;
        else if (this.type == 4) this.spriteEnnemi = imgMM;
        else if (this.type == 5) this.spriteEnnemi = imgSA;
      }

      this.dessinerSpriteOriente(this.spriteEnnemi, yVisuel, alphaEntite);

      // Affichage de la barre de vie unifiée au-dessus du sprite
      this.dessinerBarreDeVie(yVisuel, alphaEntite);

      // Infobulle au survol de la souris : affiche les PV restants au-dessus de la barre, le nom et la vitesse en dessous
      if (verifContact(sourisMondeX() - scrollTerrain, sourisMondeY(), 0, 0, this.x, yVisuel, this.taille * 2, this.taille * 2) == true) {
        push();

        let pvAffiches = Math.round(max(0, this.vie) * 10) / 10;
        let textePV = pvAffiches + " / " + this.vieDepart;

        textFont("sans-serif");
        textSize(11.5);
        textStyle(BOLD);
        let largeurBadge = textWidth(textePV) + 12;
        let badgeY = yVisuel - this.taille / 2 - 27;

        rectMode(CENTER);
        fill(20, 16, 14, 220);
        stroke(203, 162, 0, 220);
        strokeWeight(1.2);
        rect(this.x + scrollTerrain, badgeY, largeurBadge, 17, 4);

        noStroke();
        fill(255, 245, 220);
        textAlign(CENTER, CENTER);
        textFont(Police_8);
        text(textePV, this.x + scrollTerrain, badgeY + 0.5);

        stroke(0);
        strokeWeight(0.5);
        textStyle(NORMAL);
        textAlign(CENTER, CENTER);
        textSize(12);
        fill("black");
        text(this.names[this.type - 1], this.x + scrollTerrain, yVisuel + this.taille / 2 + 14);
        text("Vitesse : " + (this.vitX * 2.5), this.x + scrollTerrain, yVisuel + this.taille / 2 + 28);

        pop();
      }
    } else {
      // Animation d'émergence progressive de la tombe (imgTombe chargé dans sketch.js) sur 30 frames
      let dureeAnim = 30;
      let ratio = min(this.ageTombe / dureeAnim, 1.0);

      let largeurAffichee = this.taille * 4;

      let ySol = this.y + this.taille / 2;
      let yHautTombe = this.y - this.taille * 2 - 6;

      let hauteurMaxAffichee = ySol - yHautTombe;
      let proportionSource = hauteurMaxAffichee / (this.taille * 4);
      let hauteurMaxSource = imgTombe.height * proportionSource;

      let hVisibleAffichee = hauteurMaxAffichee * ratio;
      let hVisibleSource = hauteurMaxSource * ratio;

      // Découpe et dessine uniquement la portion déjà sortie du sol
      if (hVisibleAffichee > 0) {
        push();
        imageMode(CORNER);
        image(
          imgTombe,
          this.x + scrollTerrain - largeurAffichee / 2,
          ySol - hVisibleAffichee,
          largeurAffichee,
          hVisibleAffichee,
          0,
          0,
          imgTombe.width,
          hVisibleSource
        );
        pop();
      }

      if (this.ageTombe < dureeAnim) {
        this.ageTombe += 1 * deltemps * vitJeu;
      }
    }
  }

  // Déplace l'ennemi en coordonnées monde (vers la gauche s'il est fou, sinon vers la droite) et nettoie la liste des projectiles ignorés
  bouger() {
    if (this.estFou) {
      // 1. Va dans l'autre sens (vers la gauche, x = 0)
      this.x -= this.vitX * deltemps * vitJeu;

      // 2. Disparaît s'il atteint la position x <= 0
      if (this.x <= 0) {
        this.tuee = true;
        this.vivant = false;
        return;
      }

      // 3. Vérifie s'il touche un autre ennemi normal pour l'attaquer
      let monY = this.getYVisuel();
      for (let j = v.tabEnnemi.length - 1; j >= 0; j--) {
        let autre = v.tabEnnemi[j];
        if (!autre || autre === this || autre.tombe || autre.estFou) continue;

        let autreY = (typeof autre.getYVisuel === "function") ? autre.getYVisuel() : autre.y;
        if (verifContact(this.x, monY, this.taille * 2, this.taille * 2, autre.x, autreY, autre.taille * 2, autre.taille * 2)) {
          let baseDegats = (this.degatsFolie !== undefined) ? this.degatsFolie : (this.degats / 3);
          let degatsInfliges = Math.round(baseDegats * 100) / 100;

          // Affichage des dégâts flottants
          ui.tabDegatsOpa[ui.tabDegats.length] = 100;
          ui.tabDegatsX[ui.tabDegats.length] = autre.x;
          ui.tabDegatsY[ui.tabDegats.length] = autreY;
          ui.tabDegats[ui.tabDegats.length] = Math.round(degatsInfliges * 10) / 10;

          // Inflige les dégâts ou tue l'ennemi touché
          if (autre.vie <= degatsInfliges) {
            coins += autre.coins;
            ui.tabRewardsOpa[ui.tabRewards.length] = 100;
            ui.tabRewardsX[ui.tabRewards.length] = autre.x;
            ui.tabRewardsY[ui.tabRewards.length] = autreY;
            ui.tabRewards[ui.tabRewards.length] = autre.coins;

            autre.tombe = true;
            v.tabTombes[j] = chrono8 + 180;
          } else {
            autre.vie -= Math.round(degatsInfliges * 100) / 100;
          }

          // L'ennemi fou disparaît après son attaque
          this.tuee = true;
          this.vivant = false;
          return;
        }
      }
      return; // Empêche d'exécuter le déplacement normal vers la droite
    }

    if (this.tombe == false) {
      this.y = constrain(this.y, 0, height - this.taille);

      this.x = this.x + this.vitX * deltemps * vitJeu;

      // Si l'ennemi atteint le bord droit (rempart), il disparaît et sketch.js retire this.degats à vieMur
      if (this.x > largeurTerrain() - this.taille / 2) {
        this.tuee = false;
        this.vivant = false;
      }
    }

    // Retire un projectile de projectileIgnores dès qu'il n'est plus en contact avec la hitbox de l'ennemi
    let yHitbox = this.getYVisuel();
    let demiTailleEnnemi = this.taille;
    for (let i = this.projectileIgnores.length - 1; i >= 0; i--) {
      let proj = this.projectileIgnores[i];
      let demiLargeurProj = (proj.type == 5) ? 2.5 : proj.taille / 2;
      let demiHauteurProj = (proj.type == 5) ? proj.taille : proj.taille / 2;

      if (!(
        yHitbox + demiTailleEnnemi > proj.y - demiHauteurProj &&
        yHitbox - demiTailleEnnemi < proj.y + demiHauteurProj &&
        this.x + demiTailleEnnemi > proj.x - demiLargeurProj &&
        this.x - demiTailleEnnemi < proj.x + demiLargeurProj &&
        this.vivant == true &&
        this.tombe == false
      )) {
        this.projectileIgnores.splice(i, 1);
      }
    }
  }

  // Méthode générique de prise de dégâts (non appelée par sketch.js ni tourelles.js qui gèrent directement les PV, textes UI et tombes)
  touche() {
    if (this.vie < 11) {
      this.tuee = true;
      this.vivant = false;
      this.tombe = false;
      coins += this.coins;
    } else {
      this.vie -= 10;
    }
  }
}

// Détecte le chevauchement entre deux rectangles centrés (également définie dans sketch.js)
function verifContact(
  objet1x,
  objet1y,
  objet1taillex,
  objet1tailley,
  objet2x,
  objet2y,
  objet2taillex,
  objet2tailley
) {
  if (
    objet1y + objet1tailley / 2 > objet2y - objet2tailley / 2 &&
    objet1y - objet1tailley / 2 < objet2y + objet2tailley / 2 &&
    objet1x + objet1taillex / 2 > objet2x - objet2taillex / 2 &&
    objet1x - objet1taillex / 2 < objet2x + objet2taillex / 2
  ) {
    return true;
  }
}
  */