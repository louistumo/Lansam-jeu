// Représente un projectile ou un piège stocké dans le tableau global tabProjectile (sketch.js)
// Instancié par le canon du joueur (sketch.js) ou par les tourelles 1, 2, 3, 5 et 6 (tourelles.js)
class Projectile {
  constructor(x, y, taille, couleur, type, degats, tourelleX, tourelleY, angle = 0, image = null) {
    // Position actuelle du projectile en coordonnées monde
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;

    // Vitesse de base en pixels par frame de référence (doit rester synchronisée avec vitesseProjectile = 10 dans tourelles.js)
    this.vitesse = 10;

    // Angle de tir en radians (0 par défaut pour les tirs horizontaux ; calculé par obtenirAngleCible() pour la tourelle rotative)
    this.angle = angle;
    this.vitX = cos(this.angle) * this.vitesse;
    this.vitY = sin(this.angle) * this.vitesse;

    // Coordonnées d'origine de la tourelle tireuse (non renseignées lors d'un tir manuel du joueur dans sketch.js)
    this.tourelleX = tourelleX;
    this.tourelleY = tourelleY;

    // Type de projectile :
    // 1 = tir classique (joueur dans sketch.js et tourelle 1 dans tourelles.js)
    // 2 = rafale dispersée (tourelle minigun, type 2 dans tourelles.js)
    // 3 = tir orienté prédictif (tourelle rotative, type 3 dans tourelles.js)
    // 4 = tir sniper allongé horizontalement (tourelle sniper, type 5 dans tourelles.js ; même vitesse, détruit dès le premier impact)
    // 5 = piège fixe posé sur la ligne (générateur de pièges, type 6 dans tourelles.js)
    this.type = type;

    this.couleur = couleur;
    this.image = image; // Image du projectile (tourelle 1, 2 et 3) ou null pour les autres types

    // Diamètre (ou largeur pour le tir sniper) utilisé pour l'affichage et les collisions dans sketch.js et ennemi.js
    this.taille = taille;

    // Tant que true, le projectile reste actif ; passe à false hors terrain dans bouger() ou via touche() (sur impact, sketch.js retire directement l'objet avec splice, sauf pour le type 5)
    this.vivant = true;

    // Dégâts retirés à l'ennemi lors d'un impact dans sketch.js (affichés via ui.tabDegats)
    this.degats = Math.round(degats * 100) / 100;

    // Déviation verticale aléatoire (-0,5 à +0,5 px par frame de référence) appliquée uniquement aux tirs du minigun (type 2)
    this.deport = (random((-10), (10))) / 20
  }

  // Dessine le projectile selon son type (appelée à chaque frame dans jeu() de sketch.js)
  afficher() {
    push()

    if (this.type == 1) {
      fill(this.couleur);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille, this.taille);
      } else {
        ellipse(this.x + scrollTerrain, this.y, this.taille);
      }
    } else if (this.type == 2) {
      fill(this.couleur);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille, this.taille);
      } else {
        ellipse(this.x + scrollTerrain, this.y, this.taille);
      }
    } else if (this.type == 3) {
      fill(this.couleur);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille, this.taille);
      } else {
        ellipse(this.x + scrollTerrain, this.y, this.taille);
      }
    } else if (this.type == 4) {
      // Rectangle allongé horizontalement pour la tourelle sniper
      fill(this.couleur);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille, this.taille);
      } else {
        rectMode(CENTER);
        rect(this.x + scrollTerrain, this.y, this.taille, 5, 100);
      }
    } else if (this.type == 5) {
      // Barre verticale pour le piège au sol (rectMode est restauré par pop())
      fill(this.couleur);
      rectMode(CENTER);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille * 2, this.taille * 2);
      } else {
        rect(this.x + scrollTerrain, this.y, 5, this.taille * 2);
      }
    } else if (this.type == 6) {
      fill(this.couleur);
      if (this.image != null) {
        imageMode(CENTER);
        image(this.image, this.x + scrollTerrain, this.y, this.taille * 2.5, this.taille * 2.5);
      } else {
        rect(this.x + scrollTerrain, this.y, this.taille, 5, 100);
      }
    }

    pop()
  }

  // Met à jour la position du projectile en coordonnées monde et vérifie s'il sort des limites du terrain
  bouger() {
    this.prevX = this.x;
    this.prevY = this.y;

    if (this.type == 1) {
      // Déplacement horizontal vers la gauche (vitX est positif quand angle = 0)
      this.y = constrain(this.y, 0, height - this.taille);

      this.x = this.x - this.vitX * deltemps * vitJeu;

      if (this.x < 0 + this.taille / 2) {
        this.vivant = false;
      }
    } else if (this.type == 2) {
      // Déplacement vers la gauche combiné à la légère dispersion verticale (this.deport)
      this.y += this.deport * deltemps * vitJeu;
      this.y = constrain(this.y, 0, height - this.taille);

      this.x = this.x - this.vitX * deltemps * vitJeu;

      if (this.x < 0 + this.taille / 2) {
        this.vivant = false;
      }
    } else if (this.type == 3) {
      // Déplacement libre selon this.angle (calculé avec atan2 dans tourelles.js, d'où l'addition +=)
      this.x += this.vitX * deltemps * vitJeu;
      this.y += this.vitY * deltemps * vitJeu;

      if (this.x < 0 || this.x > largeurTerrain() || this.y < 0 || this.y > height) {
        this.vivant = false;
      }
    } else if (this.type == 4) {
      // Déplacement horizontal vers la gauche pour le projectile sniper
      this.y = constrain(this.y, 0, height - this.taille);

      this.x = this.x - this.vitX * deltemps * vitJeu;

      if (this.x < 0 + this.taille / 2) {
        this.vivant = false;
      }
    } else if (this.type == 5) {
      // Les pièges restent fixes et survivent aux impacts (ignorés ensuite par l'ennemi via projectileIgnores)
      this.y = constrain(this.y, 0, height - this.taille);
    } else if (this.type == 6) {
      this.y = constrain(this.y, 0, height - this.taille);

      this.x = this.x + this.vitX * deltemps * vitJeu;

      if (this.x > largeurTerrain() - this.taille / 2) {
        this.vivant = false;
        vieMur -= 5;
      }
    }
  }

  // Marque le projectile comme détruit (non appelée directement par sketch.js qui gère la suppression dans jeu())
  touche() {
    this.vivant = false;
  }
}