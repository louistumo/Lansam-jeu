// ============================================================
// defaite.js — Cinématique de défaite, Générique & Bilan de bataille
// Royaume de Lansam — Le Dernier Rempart
// ============================================================

// Fallback autonome au cas où defaite.js serait chargé avant victoire.js
const ClassePlaylistFinDefaite = (typeof GestionnairePlaylistFin !== "undefined")
  ? GestionnairePlaylistFin
  : class {
    constructor(obtenirPistesFn, obtenirCheminsFn) {
      this.obtenirPistes = obtenirPistesFn;
      this.obtenirChemins = obtenirCheminsFn;
      this.pistes = [];
      this.indexPiste = 0;
      this.actif = false;
      this.enFonduSortie = false;
      this.volumeActuel = 0;
      this.volumeCible = 0.85;
      this.tempsEcoulPiste = 0;
      this.bouclerDernierePiste = true;
      this.chargementEnCours = false;
    }

    _recupererPistesDisponibles() {
      let liste = typeof this.obtenirPistes === "function" ? this.obtenirPistes() : [];
      return Array.isArray(liste) ? liste.filter(p => p !== null && p !== undefined) : [];
    }

    _chargerALaVoleeSiBesoin() {
      if (this.pistes.length > 0 || this.chargementEnCours) return;
      let chemins = typeof this.obtenirChemins === "function" ? this.obtenirChemins() : [];
      if (!Array.isArray(chemins) || chemins.length === 0 || typeof loadSound !== "function") return;

      this.chargementEnCours = true;
      for (let chemin of chemins) {
        if (!chemin) continue;
        try {
          let res = loadSound(chemin, (sonCharge) => {
            if (sonCharge && !this.pistes.includes(sonCharge)) {
              this.pistes.push(sonCharge);
              if (this.actif && this.pistes.length === 1) this._lancerPiste(0, 1.0);
            }
          });
          if (res && typeof res.then === "function") {
            res.then((son) => {
              if (son && !this.pistes.includes(son)) {
                this.pistes.push(son);
                if (this.actif && this.pistes.length === 1) this._lancerPiste(0, 1.0);
              }
            }).catch(() => { });
          }
        } catch (e) { }
      }
    }

    _volumeMaxAutorise() {
      if (typeof reglages !== "undefined" && reglages && typeof reglages.volumeMusique === "number") {
        return this.volumeCible * constrain(reglages.volumeMusique, 0, 1);
      }
      return this.volumeCible;
    }

    _appliquerVolume(vol) {
      let piste = this.pistes[this.indexPiste];
      if (!piste) return;
      let v = constrain(vol, 0, 1);

      if (piste.output && piste.output.gain) {
        let ctx = piste.output.context;
        if (ctx && typeof piste.output.gain.cancelScheduledValues === "function") {
          piste.output.gain.cancelScheduledValues(ctx.currentTime);
        }
        piste.output.gain.value = v;
      } else if (typeof piste.setVolume === "function") {
        piste.setVolume(v, 0.05);
      }

      if (typeof piste.volume === "function") {
        piste.volume(v);
      }
      if (piste.elt && typeof piste.elt.volume === "number") {
        piste.elt.volume = v;
      }
    }

    _lancerPiste(index, dureeFonduEntree = 0.8) {
      if (index < 0 || index >= this.pistes.length) return;
      for (let i = 0; i < this.pistes.length; i++) {
        if (i !== index && this.pistes[i] && typeof this.pistes[i].stop === "function") {
          try { this.pistes[i].stop(); } catch (e) { }
        }
      }
      this.indexPiste = index;
      this.tempsEcoulPiste = 0;
      this.dureeFonduEntree = max(0.05, dureeFonduEntree);
      this.volumeActuel = 0.01;
      let piste = this.pistes[this.indexPiste];
      if (!piste) return;
      try {
        if (typeof piste.stop === "function") piste.stop();
        this._appliquerVolume(this.volumeActuel);
        if (typeof piste.play === "function") piste.play();
      } catch (e) { }
    }

    demarrer() {
      this.arreterTout();
      if (typeof introJeu !== "undefined" && introJeu) {
        introJeu.fadeSonActive = false;
      }
      if (typeof musIntro !== "undefined" && musIntro && typeof musIntro.stop === "function") {
        try { musIntro.stop(); } catch (e) { }
      }
      this.pistes = this._recupererPistesDisponibles();
      this.actif = true;
      this.enFonduSortie = false;
      this.indexPiste = 0;
      if (this.pistes.length > 0) this._lancerPiste(0, 1.2);
      else this._chargerALaVoleeSiBesoin();
    }

    arreterAvecFondu(dureeFondu = 1.8) {
      if (!this.actif) return;
      this.enFonduSortie = true;
      this.vitesseFonduSortie = max(0.1, this.volumeActuel / max(0.2, dureeFondu));
    }

    arreterTout() {
      this.actif = false;
      this.enFonduSortie = false;
      this.volumeActuel = 0;
      let toutes = this.pistes.length > 0 ? this.pistes : this._recupererPistesDisponibles();
      for (let p of toutes) {
        if (p && typeof p.stop === "function") {
          try { p.stop(); } catch (e) { }
        }
      }
    }

    mettreAJour(dt) {
      if (!this.actif) return;
      if (this.pistes.length === 0) {
        this.pistes = this._recupererPistesDisponibles();
        if (this.pistes.length > 0) this._lancerPiste(0, 1.0);
        return;
      }
      let piste = this.pistes[this.indexPiste];
      if (!piste) return;
      this.tempsEcoulPiste += dt;

      if (this.enFonduSortie) {
        this.volumeActuel = max(0, this.volumeActuel - this.vitesseFonduSortie * dt);
        this._appliquerVolume(this.volumeActuel);
        if (this.volumeActuel <= 0.005) this.arreterTout();
        return;
      }

      let volMax = this._volumeMaxAutorise();
      if (this.volumeActuel < volMax) {
        this.volumeActuel = min(volMax, this.volumeActuel + (volMax / this.dureeFonduEntree) * dt);
      } else if (this.volumeActuel > volMax) {
        this.volumeActuel = volMax;
      }
      this._appliquerVolume(this.volumeActuel);

      if (this.tempsEcoulPiste > 0.4) {
        let joueEncore = typeof piste.isPlaying === "function" ? piste.isPlaying() : true;
        let duree = typeof piste.duration === "function" ? piste.duration() : 0;
        let pos = typeof piste.currentTime === "function" ? piste.currentTime() : 0;
        if ((!joueEncore) || (duree > 0 && pos >= duree - 0.15)) {
          if (this.indexPiste + 1 < this.pistes.length) {
            this._lancerPiste(this.indexPiste + 1, 0.6);
          } else if (this.bouclerDernierePiste) {
            this._lancerPiste(this.indexPiste, 0.8);
          } else {
            this.arreterTout();
          }
        }
      }
    }
  };

class Defaite {
  constructor() {
    this.musique = new ClassePlaylistFinDefaite(
      () => (typeof musiquesDefaite !== "undefined" ? musiquesDefaite : []),
      () => (typeof cheminsMusiquesDefaite !== "undefined" ? cheminsMusiquesDefaite : [])
    );
    this.reset();
  }

  // Réinitialise l'état complet de la cinématique, des crédits et des éléments animés
  reset(avecFonduMusique = false) {
    if (this.musique) {
      if (avecFonduMusique && this.musique.actif) {
        this.musique.arreterAvecFondu(1.5);
      } else {
        this.musique.arreterTout();
      }
    }

    this.actif = false;
    this.temps = 0;
    // Phases : "impact" -> "cinematique" -> "credits" -> "bilan"
    this.phase = "impact";
    this.cinematiqueTerminee = false;
    this.premiereFrame = true;

    // Transitions (passage cinématique -> crédits et crédits -> bilan)
    this.skipEnCours = false;
    this.skipCible = "credits"; // "credits" ou "bilan"
    this.skipFadeAlpha = 0;

    // Paramètres et état du générique de fin déroulant (lent et 100 % autonome comme au cinéma)
    this.scrollCreditsY = 0;
    this.scrollMaxCredits = 1200;
    this.vitesseBaseCredits = 28; // Pixels par seconde (défilement lent type cinéma)
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0; // Progression (0 -> 1) du fondu vers le pop-up de stats

    // Collections d'objets graphiques pour le décor et les effets atmosphériques
    this.etoiles = [];
    this.nuagesCendre = [];
    this.particulesOmbre = [];
    this.braisesEtCendres = [];
    this.yeuxOmbrane = [];
    this.corbeaux = [];
    this.flammesChateau = [];
    this.fumees = [];
    this.decombresMur = [];

    // Progression (0 -> 1) et valeurs capturées pour le panneau de statistiques final
    this.animStatsProgression = 0;
    this.stats = {
      vagueAtteinte: 1,
      tourellesConstruites: 0,
      pieces: 0,
      acier: 0,
      diamant: 0
    };

    // Découpage narratif des sous-titres synchronisés avec les mouvements de caméra
    this.sousTitres = [
      {
        debut: 2.0,
        fin: 6.8,
        chapitre: "LA CHUTE DU REMPART",
        ligne1: "Sous les coups incessants des hordes, la Dernière Muraille a cédé...",
        ligne2: "Les défenseurs sont submergés ; les ténèbres s'engouffrent dans la brèche."
      },
      {
        debut: 7.2,
        fin: 12.2,
        chapitre: "L'OMBRE DÉFERLE",
        ligne1: "Depuis la forêt d'Ombrane, une marée sans fin envahit les terres du royaume.",
        ligne2: "Les ténèbres engloutissent chaque pouce de terre laissé sans défense."
      },
      {
        debut: 12.6,
        fin: 18.2,
        chapitre: "LANSAM EN FLAMMES",
        ligne1: "Les tours de la citadelle s'embrasent sous un ciel d'éclipse écarlate.",
        ligne2: "La lumière des fenêtres s'éteint, étouffée par la cendre et la fumée."
      },
      {
        debut: 18.6,
        fin: 24.5,
        chapitre: "LE CRÉPUSCULE DU ROYAUME",
        ligne1: "La nuit d'Ombrane recouvre désormais toute la vallée de Lansam.",
        ligne2: "Mais tant qu'il restera un défenseur, l'espoir pourra renaître..."
      }
    ];

    // Contenu du générique de fin (crédits de défaite)
    this.contenuCredits = credits.texteCredits;

    this._initElementsVisuels();
    this._calculerMetriquesCredits();
  }

  _initElementsVisuels() {
    const W = width || 1000;
    const H = height || 600;
    const margeX = 260;

    this.etoiles = [];
    for (let i = 0; i < 120; i++) {
      this.etoiles.push({
        x: random(-margeX, W + margeX),
        y: random(-80, H * 0.52),
        taille: random(1.0, 2.8),
        phase: random(TWO_PI),
        vitesse: random(0.02, 0.05)
      });
    }

    this.nuagesCendre = [];
    for (let i = 0; i < 11; i++) {
      this.nuagesCendre.push({
        x: random(-margeX, W + margeX),
        y: random(45, 225),
        largeur: random(210, 380),
        hauteur: random(34, 62),
        vitesse: random(0.18, 0.42)
      });
    }

    this.particulesOmbre = [];
    for (let i = 0; i < 85; i++) {
      this.particulesOmbre.push({
        x: random(-margeX, W + margeX),
        y: random(H * 0.35, H * 0.88),
        vx: random(0.9, 2.6),
        vy: random(-0.4, 0.35),
        taille: random(5, 15),
        phase: random(TWO_PI)
      });
    }

    this.braisesEtCendres = [];
    for (let i = 0; i < 120; i++) {
      let estBraise = random() > 0.45;
      this.braisesEtCendres.push({
        x: random(-margeX, W + margeX),
        y: random(H),
        vx: random(-0.5, 0.8),
        vy: estBraise ? random(-1.4, -0.45) : random(0.35, 1.05),
        taille: estBraise ? random(2, 4.8) : random(2.5, 5.5),
        phase: random(TWO_PI),
        braise: estBraise
      });
    }

    this.yeuxOmbrane = [
      { x: -165, y: 445, apparitionT: 2.2, couleur: [255, 50, 40] },
      { x: -95, y: 495, apparitionT: 3.0, couleur: [255, 130, 30] },
      { x: -30, y: 420, apparitionT: 3.8, couleur: [235, 35, 65] },
      { x: 55, y: 435, apparitionT: 4.5, couleur: [255, 65, 40] },
      { x: 125, y: 480, apparitionT: 5.3, couleur: [255, 165, 35] },
      { x: 185, y: 440, apparitionT: 6.2, couleur: [235, 45, 70] },
      { x: 265, y: 470, apparitionT: 7.4, couleur: [255, 55, 45] },
      { x: 345, y: 455, apparitionT: 8.6, couleur: [240, 40, 80] },
      { x: 430, y: 475, apparitionT: 9.8, couleur: [255, 90, 35] },
      { x: 695, y: 450, apparitionT: 11.2, couleur: [255, 50, 40] }
    ];

    this.corbeaux = [];
    for (let i = 0; i < 9; i++) {
      this.corbeaux.push({
        x: -240 - i * 46,
        y: 135 + sin(i * 1.4) * 38,
        vitesse: random(1.8, 2.5),
        phaseAile: i * 0.85,
        echelle: random(0.85, 1.25)
      });
    }

    this.flammesChateau = [
      { x: 795, y: 305, taille: 26, phase: 0.4, debutT: 10.5 },
      { x: 862, y: 240, taille: 34, phase: 1.7, debutT: 11.8 },
      { x: 935, y: 305, taille: 24, phase: 2.9, debutT: 12.6 },
      { x: 1010, y: 332, taille: 22, phase: 4.1, debutT: 13.5 },
      { x: 1092, y: 260, taille: 32, phase: 5.2, debutT: 14.2 },
      { x: 1185, y: 352, taille: 24, phase: 6.0, debutT: 15.0 }
    ];

    this.fumees = [];
    for (let i = 0; i < 42; i++) {
      this.fumees.push({
        sourceX: random([545, 795, 862, 935, 1092]),
        sourceY: random([465, 305, 240, 305, 260]),
        offsetX: random(-14, 14),
        age: random(1),
        vitesse: random(0.004, 0.009),
        tailleMax: random(28, 56)
      });
    }

    this.decombresMur = [];
    for (let i = 0; i < 18; i++) {
      this.decombresMur.push({
        x: random(485, 615),
        y: random(462, 515),
        w: random(14, 32),
        h: random(9, 20),
        angle: random(-0.45, 0.45)
      });
    }
  }

  _mesurerBlocCredit(bloc) {
    switch (bloc.type) {
      case "embleme":
        return 175;
      case "chapitre":
        return 74;
      case "duo": {
        let nbLignes = max(1, (bloc.noms ? bloc.noms.length : 1));
        return 22 + nbLignes * 26;
      }
      case "centre": {
        let nbLignes = max(1, (bloc.noms ? bloc.noms.length : 1));
        return 36 + nbLignes * 25;
      }
      case "colonnes": {
        let maxLignes = 1;
        if (Array.isArray(bloc.colonnes)) {
          for (let col of bloc.colonnes) {
            if (Array.isArray(col) && col.length > maxLignes) {
              maxLignes = col.length;
            }
          }
        }
        return 52 + maxLignes * 25;
      }
      case "citation":
        return 115;
      case "espace":
        return bloc.hauteur || 45;
      case "final":
        return 140;
      default:
        return 40;
    }
  }

  _calculerMetriquesCredits() {
    const H = height || 600;
    let cumul = 0;
    let centreFinal = 0;
    let finalTrouve = false;

    for (let bloc of this.contenuCredits) {
      let h = this._mesurerBlocCredit(bloc);
      if (bloc.type === "final") {
        centreFinal = cumul + h * 0.5;
        finalTrouve = true;
      }
      cumul += h;
    }

    if (!finalTrouve) {
      centreFinal = cumul;
    }

    this.scrollMaxCredits = max(200, (H + 70) + centreFinal - H * 0.48);
  }

  demarrer() {
    if (this.actif) return;

    this.reset(false);
    this.actif = true;
    this.phase = "impact";

    // Ferme toute fenêtre ou mode de placement ouvert pour éviter le blocage des clics
    if (typeof aide !== "undefined" && aide) aide.ouvert = false;
    if (typeof reglages !== "undefined" && reglages) reglages.ouvert = false;
    if (typeof menu !== "undefined" && menu) menu.feOuverte = 0;
    if (typeof magasins !== "undefined" && magasins && typeof magasins.annulerPlacement === "function") {
      magasins.annulerPlacement();
    }

    this.stats.vagueAtteinte = typeof v !== "undefined" ? max(1, v.nVague) : 1;
    this.stats.tourellesConstruites = typeof tabTourelles !== "undefined" ? tabTourelles.length : 0;
    this.stats.pieces = typeof coins !== "undefined" ? coins : 0;
    this.stats.acier = (typeof mineraisJoueur !== "undefined" && mineraisJoueur.length > 0) ? mineraisJoueur[0] : 0;
    this.stats.diamant = (typeof mineraisJoueur !== "undefined" && mineraisJoueur.length > 1) ? mineraisJoueur[1] : 0;

    if (typeof v !== "undefined") {
      v.tabEnnemi = [];
      v.tabTombes = [];
      v.tabEnnemiViv = [];
      v.pause = true;
    }
    if (typeof tabProjectile !== "undefined") {
      tabProjectile = [];
    }

    if (this.musique) {
      this.musique.demarrer();
    }
  }

  // Lance directement la phase des crédits
  demarrerCredits(relancerMusique = false) {
    this._calculerMetriquesCredits();
    this.phase = "credits";
    this.cinematiqueTerminee = false;
    this.scrollCreditsY = 0;
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0;
    this.skipEnCours = false;
    this.skipFadeAlpha = 0;

    if (relancerMusique && this.musique) {
      this.musique.demarrer();
    }
  }

  // Passe au Bilan de Défaite final et démarre le fondu de sortie de la musique
  terminerVersBilan() {
    this.phase = "bilan";
    this.cinematiqueTerminee = true;
    this.animStatsProgression = 0;
    this.skipEnCours = false;

    if (this.musique) {
      this.musique.arreterAvecFondu(1.8);
    }
  }

  // Relance la cinématique complète + les crédits + la musique depuis le début
  revoirHistoire() {
    this.temps = 1.6;
    this.phase = "cinematique";
    this.skipEnCours = false;
    this.skipFadeAlpha = 0;
    this.cinematiqueTerminee = false;
    this.animStatsProgression = 0;
    this.scrollCreditsY = 0;
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0;

    for (let i = 0; i < this.corbeaux.length; i++) {
      this.corbeaux[i].x = -240 - i * 46;
    }

    if (this.musique) {
      this.musique.demarrer();
    }
  }

  // --- FONCTIONS DE LISSAGE (EASING) ---

  _easeInOutCubic(t) {
    t = constrain(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2;
  }

  _easeOutCubic(t) {
    t = constrain(t, 0, 1);
    return 1 - pow(1 - t, 3);
  }

  _easeOutBack(t) {
    t = constrain(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2);
  }

  // Boucle principale d'affichage appelée à chaque frame quand vieMur < 1
  afficher() {
    if (!this.actif) {
      this.demarrer();
    }

    push();

    const finTransition = 1.6;
    const finCinematique = 25.2;

    let dt = (typeof deltemps !== "undefined" && deltemps > 0)
      ? min(deltemps / vitesseRefFPS, 0.05)
      : (1 / 60);

    if (this.premiereFrame) {
      dt = 0;
      this.premiereFrame = false;
    }

    const dtFrames = (typeof deltemps !== "undefined" && deltemps > 0) ? deltemps : 1;

    if (this.musique) {
      this.musique.mettreAJour(dt);
    }

    // --- PHASE 0 : Effondrement du mur & onde de choc cramoisie (0s -> 1.6s) ---
    if (this.phase === "impact") {
      this.temps += dt;
      let p = constrain(this.temps / finTransition, 0, 1);

      let shake = (1 - p) * 14;
      translate(random(-shake, shake), random(-shake, shake));

      rectMode(CORNER);
      noStroke();
      fill(10, 4, 8, 255 * this._easeInOutCubic(p));
      rect(-40, -40, width + 80, height + 80);

      let pOnde = this._easeOutCubic(p);
      fill(210, 25, 25, (1 - constrain(p * 2.1, 0, 1)) * 175);
      rect(-40, -40, width + 80, height + 80);

      noFill();
      stroke(235, 55, 45, (1 - pOnde) * 230);
      strokeWeight(18 * (1 - pOnde) + 2);
      circle(width * 0.72, height * 0.55, pOnde * width * 1.9);
      noStroke();

      if (this.temps >= finTransition) {
        this.temps = finTransition;
        this.phase = "cinematique";
      }

      pop();
      return;
    }

    if (typeof jeuTermine !== "undefined") {
      jeuTermine = true;
    }

    let accelere = false;

    if (this.phase === "cinematique") {
      accelere = !this.skipEnCours && (keyIsDown(32) || mouseIsPressed);
      this.temps += dt * (accelere ? 2.5 : 1.0);

      if (this.temps >= finCinematique) {
        this.temps = finCinematique;
        this.demarrerCredits(false);
      }
    } else if (this.phase === "credits") {
      // Défilement 100 % autonome et lent, comme au cinéma
      this.temps += dt;
      this._mettreAJourCredits(dt);
    } else {
      this.temps += dt;
    }

    // Facteur d'emprise d'Ombrane (1.0 pendant les crédits et le bilan)
    let emprise = (this.phase === "credits" || this.phase === "bilan")
      ? 1.0
      : this._easeInOutCubic(constrain(map(this.temps, 4.0, 19.5, 0, 1), 0, 1));

    // --- CAMÉRA CINÉMATOGRAPHIQUE ---
    push();
    if (this.phase === "cinematique") {
      let camZoom = 1.0;
      let camFocusX = width * 0.5;
      let camFocusY = height * 0.5;

      if (this.temps < 8.5) {
        let p1 = this._easeInOutCubic((this.temps - finTransition) / (8.5 - finTransition));
        camZoom = lerp(1.18, 1.13, p1);
        camFocusX = lerp(width * 0.55, width * 0.36, p1);
        camFocusY = lerp(height * 0.62, height * 0.54, p1);
      } else if (this.temps < 18.5) {
        let p2 = this._easeInOutCubic((this.temps - 8.5) / 10.0);
        camZoom = lerp(1.13, 1.15, p2);
        camFocusX = lerp(width * 0.36, width * 0.72, p2);
        camFocusY = lerp(height * 0.54, height * 0.45, p2);
      } else {
        let p3 = this._easeInOutCubic((this.temps - 18.5) / (finCinematique - 18.5));
        camZoom = lerp(1.15, 1.0, p3);
        camFocusX = lerp(width * 0.72, width * 0.5, p3);
        camFocusY = lerp(height * 0.45, height * 0.5, p3);
      }

      translate(width / 2, height / 2);
      scale(camZoom);
      translate(-camFocusX, -camFocusY);
    }

    // 1. Rendu complet du paysage dévasté élargi
    this._dessinerPaysageDevaste(emprise, dtFrames);

    pop();

    // 2. Affichage selon la phase active
    if (this.phase === "cinematique") {
      this._dessinerInterfaceCinema(finTransition, accelere);
    } else if (this.phase === "credits") {
      this._afficherCredits();
    } else {
      this._afficherBilanDefaite(dtFrames);
    }

    // 3. Fondu au noir lorsque le joueur clique sur "Passer"
    if (this.skipEnCours) {
      this.skipFadeAlpha = min(255, this.skipFadeAlpha + 14 * dtFrames);
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, this.skipFadeAlpha);
      rect(0, 0, width, height);

      if (this.skipFadeAlpha >= 255) {
        this.skipEnCours = false;
        if (this.skipCible === "credits") {
          this.temps = finCinematique;
          this.demarrerCredits(false);
        } else {
          this.terminerVersBilan();
        }
      }
    } else if (this.skipFadeAlpha > 0) {
      this.skipFadeAlpha = max(0, this.skipFadeAlpha - 14 * dtFrames);
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, this.skipFadeAlpha);
      rect(0, 0, width, height);
    }

    // 4. Fondu d'ouverture doux juste après l'onde de choc initiale (1.6s -> 2.6s)
    if (this.phase === "cinematique" && this.temps >= finTransition && this.temps < finTransition + 1.0) {
      let alphaOuverture = map(this.temps, finTransition, finTransition + 1.0, 255, 0);
      rectMode(CORNER);
      noStroke();
      fill(0, 0, 0, alphaOuverture);
      rect(0, 0, width, height);
    }

    pop();
  }

  // Met à jour le défilement autonome du générique et déclenche le pop-up de stats à la fin
  _mettreAJourCredits(dt) {
    let distanceRestante = this.scrollMaxCredits - this.scrollCreditsY;

    if (distanceRestante > 0.5) {
      let facteurFreinage = constrain(map(distanceRestante, 0, 120, 0.22, 1.0), 0.22, 1.0);
      let pas = this.vitesseBaseCredits * facteurFreinage * dt;
      this.scrollCreditsY = min(this.scrollMaxCredits, this.scrollCreditsY + pas);
    } else {
      this.tempsPauseFinalCredits += dt;

      if (this.tempsPauseFinalCredits >= 4 && this.musique && !this.musique.enFonduSortie) {
        this.musique.arreterAvecFondu(2.2);
      }

      if (this.tempsPauseFinalCredits >= 2.2) {
        this.alphaTransitionBilan = min(1, this.alphaTransitionBilan + dt / 0.85);
        if (this.alphaTransitionBilan >= 1) {
          this.phase = "bilan";
          this.cinematiqueTerminee = true;
          this.animStatsProgression = 0;
        }
      }
    }
  }

  // Générique de fin déroulant automatiquement dans une ambiance crépusculaire et cendrée
  _afficherCredits() {
    push();

    let fadeOut = 1 - this.alphaTransitionBilan;

    let alphaVoile = constrain(map(this.scrollCreditsY, 0, 70, 130, 205), 130, 205) * fadeOut;
    rectMode(CORNER);
    noStroke();
    fill(12, 5, 10, alphaVoile);
    rect(0, 0, width, height);

    // Liserés latéraux cramoisis
    stroke(195, 55, 50, 65 * fadeOut);
    strokeWeight(1);
    line(36, 28, 36, height - 28);
    line(width - 36, 28, width - 36, height - 28);
    noStroke();

    let curseurY = height + 70 - this.scrollCreditsY;
    for (let bloc of this.contenuCredits) {
      let hBloc = this._mesurerBlocCredit(bloc);
      if (curseurY + hBloc >= -80 && curseurY <= height + 80) {
        this._dessinerBlocCredit(bloc, curseurY, hBloc, fadeOut);
      }
      curseurY += hBloc;
    }

    // Masques dégradés haut et bas pour une apparition/disparition fluide
    const hauteurMasque = 88;
    for (let i = 0; i < hauteurMasque; i += 2) {
      let aHaut = map(i, 0, hauteurMasque, 248, 0) * fadeOut;
      fill(12, 5, 10, aHaut);
      rect(0, i, width, 2);

      let aBas = map(i, 0, hauteurMasque, 0, 248) * fadeOut;
      fill(12, 5, 10, aBas);
      rect(0, height - hauteurMasque + i, width, 2);
    }

    if (fadeOut > 0.2) {
      this._dessinerBoutonPasser("Passer les crédits  »", 190);
    }

    pop();
  }

  _dessinerBlocCredit(bloc, yHaut, hBloc, a = 1) {
    let cx = width / 2;

    push();

    textAlign(CENTER, CENTER);

    if (bloc.type === "embleme") {
      let yCentre = yHaut + hBloc * 0.5;

      noStroke();
      for (let r = 170; r > 30; r -= 35) {
        fill(220, 50, 45, map(r, 30, 170, 24, 2) * a);
        ellipse(cx, yCentre - 8, r * 2.6, r * 0.9);
      }

      textFont("sans-serif");
      textSize(11.5);
      fill(235, 125, 105, 210 * a);
      text(bloc.mention || "", cx, yCentre - 52);

      textFont("Georgia");
      fill(220, 45, 40, 65 * a);
      textSize(56);
      text(bloc.titre, cx, yCentre - 10);

      fill(242, 205, 185, 255 * a);
      textSize(54);
      text(bloc.titre, cx, yCentre - 12);

      textSize(18);
      fill(235, 110, 90, 240 * a);
      text(bloc.sousTitre, cx, yCentre + 32);

      stroke(195, 55, 50, 180 * a);
      strokeWeight(1.4);
      line(cx - 210, yCentre + 56, cx - 18, yCentre + 56);
      line(cx + 18, yCentre + 56, cx + 210, yCentre + 56);
      noStroke();
      fill(225, 65, 55, 230 * a);
      quad(cx, yCentre + 50, cx + 6, yCentre + 56, cx, yCentre + 62, cx - 6, yCentre + 56);
    } else if (bloc.type === "chapitre") {
      let yTitre = yHaut + 34;

      textFont("Georgia");
      textSize(16);
      fill(245, 105, 85, 245 * a);
      text(bloc.titre, cx, yTitre);

      stroke(195, 55, 50, 145 * a);
      strokeWeight(1);
      line(cx - 175, yTitre + 18, cx - 10, yTitre + 18);
      line(cx + 10, yTitre + 18, cx + 175, yTitre + 18);
      noStroke();
      fill(215, 65, 55, 200 * a);
      quad(cx, yTitre + 14, cx + 4, yTitre + 18, cx, yTitre + 22, cx - 4, yTitre + 18);
    } else if (bloc.type === "duo") {
      let yDepart = yHaut + 18;
      let gouttiere = 22;

      textFont("sans-serif");
      textAlign(RIGHT, CENTER);
      textSize(13.5);
      fill(215, 155, 145, 215 * a);
      text(bloc.role, cx - gouttiere, yDepart);

      textFont("Georgia");
      textAlign(LEFT, CENTER);
      textSize(16.5);
      fill(245, 235, 232, 250 * a);
      let noms = bloc.noms || [];
      for (let i = 0; i < noms.length; i++) {
        text(noms[i], cx + gouttiere, yDepart + i * 26);
      }
    } else if (bloc.type === "centre") {
      let yDepart = yHaut + 16;

      textFont("sans-serif");
      textAlign(CENTER, CENTER);
      textSize(12.5);
      fill(215, 155, 145, 215 * a);
      text(bloc.role, cx, yDepart);

      textFont("Georgia");
      textSize(16.5);
      fill(245, 235, 232, 250 * a);
      let noms = bloc.noms || [];
      for (let i = 0; i < noms.length; i++) {
        text(noms[i], cx, yDepart + 24 + i * 25);
      }
    } else if (bloc.type === "colonnes") {
      let yTitre = yHaut + 16;

      textFont("sans-serif");
      textAlign(CENTER, CENTER);
      textSize(12.5);
      fill(215, 155, 145, 220 * a);
      text(bloc.titre || "", cx, yTitre);

      let cols = bloc.colonnes || [];
      let nbCols = cols.length;
      if (nbCols > 0) {
        let largeurTotale = min(640, nbCols * 240);
        let pasX = nbCols > 1 ? largeurTotale / (nbCols - 1) : 0;
        let startX = nbCols > 1 ? cx - largeurTotale / 2 : cx;

        textFont("Georgia");
        textSize(15);
        fill(240, 228, 226, 240 * a);
        for (let c = 0; c < nbCols; c++) {
          let colX = startX + c * pasX;
          let lignes = cols[c] || [];
          for (let l = 0; l < lignes.length; l++) {
            text(lignes[l], colX, yTitre + 28 + l * 25);
          }
        }
      }
    } else if (bloc.type === "citation") {
      let yCentre = yHaut + hBloc * 0.5;

      rectMode(CENTER);
      fill(24, 12, 18, 155 * a);
      stroke(195, 55, 50, 95 * a);
      strokeWeight(1);
      rect(cx, yCentre, 640, 86, 10);

      noStroke();
      textAlign(CENTER, CENTER);
      textFont("Georgia");
      textStyle(ITALIC);
      textSize(14.5);
      fill(242, 225, 220, 235 * a);
      text(bloc.texte, cx, yCentre - 12, 600, 52);

      textStyle(NORMAL);
      textFont("sans-serif");
      textSize(11.5);
      fill(235, 125, 105, 200 * a);
      text("—  " + (bloc.auteur || ""), cx, yCentre + 26);
    } else if (bloc.type === "final") {
      let yCentre = yHaut + hBloc * 0.5;

      noStroke();
      for (let r = 160; r > 30; r -= 35) {
        fill(225, 55, 45, map(r, 30, 160, 26, 2) * a);
        ellipse(cx, yCentre, r * 2.5, r * 0.9);
      }

      stroke(195, 55, 50, 175 * a);
      strokeWeight(1.2);
      line(cx - 180, yCentre - 42, cx + 180, yCentre - 42);
      line(cx - 180, yCentre + 42, cx + 180, yCentre + 42);

      noStroke();
      textAlign(CENTER, CENTER);
      textFont("Georgia");
      fill(245, 110, 90, 255 * a);
      textSize(30);
      text(bloc.titre, cx, yCentre - 12);

      fill(235, 215, 210, 230 * a);
      textSize(15);
      text(bloc.sousTitre, cx, yCentre + 18);
    }

    pop();
  }

  _dessinerInterfaceCinema(finTransition, accelere) {
    let pBandes = this._easeOutCubic(constrain((this.temps - finTransition) / 1.0, 0, 1));
    let hauteurBandeHaut = 54 * pBandes;
    let hauteurBandeBas = 96 * pBandes;

    push();

    rectMode(CORNER);
    noStroke();
    fill(5, 4, 8, 248);
    rect(0, 0, width, hauteurBandeHaut);
    rect(0, height - hauteurBandeBas, width, hauteurBandeBas);

    stroke(185, 50, 45, 130 * pBandes);
    strokeWeight(1);
    line(0, hauteurBandeHaut, width, hauteurBandeHaut);
    line(0, height - hauteurBandeBas, width, height - hauteurBandeBas);
    noStroke();

    for (let st of this.sousTitres) {
      if (this.temps >= st.debut && this.temps <= st.fin) {
        let duree = st.fin - st.debut;
        let localT = this.temps - st.debut;
        let alpha = 255;

        if (localT < 0.65) {
          alpha = map(localT, 0, 0.65, 0, 255);
        } else if (localT > duree - 0.65) {
          alpha = map(localT, duree - 0.65, duree, 255, 0);
        }

        let glissementY = map(localT, 0, duree, 5, -5);

        textFont("Georgia");
        textAlign(CENTER, CENTER);
        fill(235, 85, 70, alpha * 0.95);
        textSize(13);
        text("—  " + st.chapitre + "  —", width / 2, hauteurBandeHaut / 2);

        let centreBasY = height - hauteurBandeBas / 2 + glissementY;
        fill(242, 232, 228, alpha);
        textSize(18);
        text(st.ligne1, width / 2, centreBasY - 14);

        fill(245, 135, 110, alpha * 0.95);
        textSize(17);
        text(st.ligne2, width / 2, centreBasY + 14);
      }
    }

    if (this.temps > 2.2) {
      textAlign(LEFT, CENTER);
      textFont("sans-serif");
      textSize(12);
      fill(accelere ? color(245, 115, 95, 220) : color(185, 175, 185, 110));
      text(accelere ? "⏩ Accéléré (x2.5)" : "Maintenir Espace / Clic pour accélérer", 22, height - 22);
    }

    pop();

    this._dessinerBoutonPasser("Passer  »", 155);
  }

  _dessinerPaysageDevaste(emprise, dtFrames) {
    const margeX = 260;
    const margeY = 120;

    push();

    noStroke();
    rectMode(CORNER);

    let cielHautDebut = color(18, 22, 38);
    let cielBasDebut = color(68, 42, 54);
    let cielHautFin = color(14, 6, 18);
    let cielBasFin = color(128, 24, 28);

    let cHaut = lerpColor(cielHautDebut, cielHautFin, emprise);
    let cBas = lerpColor(cielBasDebut, cielBasFin, emprise);

    for (let y = -margeY; y < height + margeY; y += 3) {
      let t = constrain(pow(max(0, y) / height, 1.25), 0, 1);
      fill(lerpColor(cHaut, cBas, t));
      rect(-margeX, y, width + margeX * 2, 3);
    }

    let facteurEtoiles = 1 - emprise * 0.75;
    if (facteurEtoiles > 0.05) {
      for (let e of this.etoiles) {
        let scintillement = 90 + sin(this.temps * 60 * e.vitesse + e.phase) * 85;
        fill(235, 220, 220, scintillement * facteurEtoiles);
        circle(e.x, e.y, e.taille);
      }
    }

    let luneX = width * 0.72;
    let luneY = lerp(215, 145, emprise);
    for (let r = 190; r > 45; r -= 24) {
      fill(210, 35, 35, map(r, 45, 190, 32, 3) * (0.4 + emprise * 0.6));
      circle(luneX, luneY, r * 2);
    }
    fill(225, 55, 45, 230);
    circle(luneX, luneY, 74);

    let decalageEclipse = lerp(42, 12, emprise);
    fill(16, 7, 18, 240);
    circle(luneX - decalageEclipse, luneY - decalageEclipse * 0.3, 70);

    let couleurNuage = lerpColor(color(42, 36, 48, 125), color(72, 22, 26, 165), emprise);
    fill(couleurNuage);
    for (let n of this.nuagesCendre) {
      n.x += n.vitesse * dtFrames;
      if (n.x - n.largeur / 2 > width + margeX) n.x = -margeX - n.largeur / 2;
      ellipse(n.x, n.y, n.largeur, n.hauteur);
      ellipse(n.x - n.largeur * 0.25, n.y + 7, n.largeur * 0.6, n.hauteur * 0.8);
      ellipse(n.x + n.largeur * 0.25, n.y + 6, n.largeur * 0.65, n.hauteur * 0.85);
    }

    let couleurMontagne = lerpColor(color(22, 20, 32), color(28, 12, 18), emprise);
    fill(couleurMontagne);
    beginShape();
    vertex(-margeX, height + margeY);
    vertex(-margeX, 340);
    vertex(-140, 275);
    vertex(-20, 335);
    vertex(120, 285);
    vertex(250, 340);
    vertex(390, 255);
    vertex(530, 330);
    vertex(680, 265);
    vertex(820, 320);
    vertex(965, 260);
    vertex(1115, 315);
    vertex(width + margeX, 265);
    vertex(width + margeX, height + margeY);
    endShape(CLOSE);

    if (emprise > 0.15) {
      let pulsFeu = 0.85 + 0.15 * sin(this.temps * 60 * 0.08);
      for (let r = 280; r > 60; r -= 35) {
        fill(255, 85, 25, map(r, 60, 280, 32, 3) * emprise * pulsFeu);
        circle(width * 0.86, 360, r * 2);
      }
    }

    let largeurCycle = width + margeX * 2;
    let decalageBrume = (this.temps * 60 * 0.55) % largeurCycle;
    for (let i = -1; i <= 1; i++) {
      let bx = -margeX + i * largeurCycle + decalageBrume;
      fill(48, 28, 36, 42);
      ellipse(bx + 260, 420, 560, 95);
      ellipse(bx + 820, 432, 620, 105);
      ellipse(bx + 1280, 412, 500, 90);
    }

    let couleurColline = lerpColor(color(16, 15, 22), color(14, 8, 12), emprise);
    fill(couleurColline);
    beginShape();
    vertex(-margeX, height + margeY);
    for (let hx = -margeX; hx <= width + margeX; hx += 20) {
      let hy = 430 - sin(hx * 0.008) * 14 + cos(hx * 0.004) * 8;
      vertex(hx, hy);
    }
    vertex(width + margeX, height + margeY);
    endShape(CLOSE);

    this._dessinerChateauEnFlammes(emprise, dtFrames);
    this._dessinerForetOmbraneEnvahissante(emprise);
    this._dessinerRempartEffondre(emprise);

    for (let p of this.particulesOmbre) {
      p.x += p.vx * (0.7 + emprise * 0.6) * dtFrames;
      p.y += (p.vy + sin(this.temps * 60 * 0.06 + p.phase) * 0.5) * dtFrames;
      if (p.x > width + margeX) {
        p.x = random(-margeX, width * 0.25);
        p.y = random(height * 0.35, height * 0.86);
      }
      fill(95, 18, 48, 140 + emprise * 75);
      circle(p.x, p.y, p.taille);
    }

    for (let b of this.braisesEtCendres) {
      b.x += (b.vx + sin(this.temps * 60 * 0.04 + b.phase) * 0.35) * dtFrames;
      b.y += b.vy * dtFrames;
      if (b.braise && b.y < -10) {
        b.y = height + 10;
        b.x = random(-margeX, width + margeX);
      } else if (!b.braise && b.y > height + 10) {
        b.y = -10;
        b.x = random(-margeX, width + margeX);
      }

      if (b.braise) {
        let puls = 0.65 + 0.35 * sin(this.temps * 60 * 0.1 + b.phase);
        fill(255, 95, 25, 210 * puls);
        circle(b.x, b.y, b.taille);
      } else {
        fill(175, 165, 170, 125);
        ellipse(b.x, b.y, b.taille * 1.4, b.taille * 0.7);
      }
    }

    if (this.temps > 5.0) {
      this._dessinerCorbeaux(dtFrames);
    }

    pop();
  }

  _dessinerChateauEnFlammes(emprise, dtFrames) {
    let chateauX = 770;
    let chateauY = 415;

    push();

    let murChateau = lerpColor(color(20, 18, 28), color(15, 10, 14), emprise);
    let murChateauEst = lerpColor(color(16, 15, 24), color(12, 8, 12), emprise);
    rectMode(CORNER);

    fill(murChateau);
    rect(chateauX, chateauY - 110, 190, 130);
    rect(chateauX + 55, chateauY - 175, 75, 75);

    triangle(chateauX - 8, chateauY - 110, chateauX + 18, chateauY - 148, chateauX + 52, chateauY - 110);
    triangle(chateauX + 48, chateauY - 175, chateauX + 92.5, chateauY - 235, chateauX + 137, chateauY - 175);
    triangle(chateauX + 142, chateauY - 110, chateauX + 170, chateauY - 160, chateauX + 198, chateauY - 110);

    for (let cx = chateauX + 45; cx < chateauX + 145; cx += 18) {
      if (cx !== chateauX + 81) {
        rect(cx, chateauY - 122, 10, 14);
      }
    }

    fill(murChateauEst);
    rect(958, chateauY - 82, 98, 105);
    for (let cx = 964; cx < 1052; cx += 18) {
      rect(cx, chateauY - 94, 10, 13);
    }

    fill(murChateau);
    rect(1054, chateauY - 155, 76, 178);
    triangle(1046, chateauY - 155, 1092, chateauY - 218, 1138, chateauY - 155);

    fill(murChateauEst);
    rect(1128, chateauY - 62, 135, 90);
    for (let cx = 1134; cx < 1255; cx += 20) {
      rect(cx, chateauY - 73, 11, 12);
    }

    let fenetres = [
      { x: chateauX + 86, y: chateauY - 152, w: 13, h: 22, r: 6, extinctionT: 9.0 },
      { x: chateauX + 20, y: chateauY - 82, w: 9, h: 16, r: 4, extinctionT: 10.2 },
      { x: chateauX + 166, y: chateauY - 82, w: 9, h: 16, r: 4, extinctionT: 11.4 },
      { x: chateauX + 65, y: chateauY - 75, w: 10, h: 18, r: 4, extinctionT: 12.5 },
      { x: chateauX + 115, y: chateauY - 75, w: 10, h: 18, r: 4, extinctionT: 13.4 },
      { x: 985, y: chateauY - 58, w: 9, h: 16, r: 4, extinctionT: 14.2 },
      { x: 1085, y: chateauY - 128, w: 14, h: 24, r: 7, extinctionT: 15.1 },
      { x: 1165, y: chateauY - 40, w: 10, h: 16, r: 4, extinctionT: 16.0 }
    ];

    for (let f of fenetres) {
      if (this.temps < f.extinctionT) {
        fill(255, 195, 85, 210);
      } else {
        let feuFen = 0.5 + 0.5 * sin(this.temps * 60 * 0.16 + f.x);
        fill(180 * feuFen, 35 * feuFen, 15, 220);
      }
      rect(f.x, f.y, f.w, f.h, f.r);
    }

    let vent = sin(this.temps * 60 * 0.06) * 3;
    fill(120, 95, 45);
    rect(chateauX + 91.5, chateauY - 242, 2.5, 14);
    fill(135, 28, 32);
    triangle(
      chateauX + 93, chateauY - 241,
      chateauX + 93, chateauY - 224,
      chateauX + 114 + vent, chateauY - 221
    );

    for (let fum of this.fumees) {
      fum.age += fum.vitesse * dtFrames;
      if (fum.age > 1) {
        fum.age = 0;
      }
      let fy = fum.sourceY - fum.age * 165;
      let fx = fum.sourceX + fum.offsetX + sin(this.temps * 60 * 0.03 + fum.age * 6) * 14 + fum.age * 24;
      let fTaille = lerp(10, fum.tailleMax, fum.age);
      let fAlpha = sin(fum.age * PI) * 135;
      fill(22, 18, 24, fAlpha);
      circle(fx, fy, fTaille);
    }

    for (let fl of this.flammesChateau) {
      if (this.temps >= fl.debutT) {
        let intensite = constrain((this.temps - fl.debutT) / 1.5, 0, 1);
        let oscillation = sin(this.temps * 60 * 0.22 + fl.phase) * 5;
        let hauteur = fl.taille * intensite * (0.85 + 0.2 * sin(this.temps * 60 * 0.18 + fl.phase));

        fill(255, 90, 20, 45 * intensite);
        circle(fl.x, fl.y - hauteur * 0.4, hauteur * 2.2);

        fill(245, 75, 20, 220 * intensite);
        triangle(
          fl.x - fl.taille * 0.45 * intensite, fl.y,
          fl.x + fl.taille * 0.45 * intensite, fl.y,
          fl.x + oscillation, fl.y - hauteur * 1.4
        );

        fill(255, 205, 65, 235 * intensite);
        triangle(
          fl.x - fl.taille * 0.22 * intensite, fl.y,
          fl.x + fl.taille * 0.22 * intensite, fl.y,
          fl.x + oscillation * 0.6, fl.y - hauteur * 0.85
        );
      }
    }

    fill(10, 8, 12);
    let cypresX = [1195, 1235];
    for (let cx of cypresX) {
      ellipse(cx, chateauY - 78, 16, 66);
      rect(cx - 2, chateauY - 46, 4, 24);
    }

    pop();
  }

  _dessinerRempartEffondre(emprise) {
    let murX = 420;
    let murY = 465;

    push();

    let couleurPierre = lerpColor(color(18, 17, 24), color(12, 9, 14), emprise);
    fill(couleurPierre);
    rectMode(CORNER);

    rect(murX, murY, 75, height - murY + 120);
    rect(murX + 6, murY - 12, 14, 14);
    rect(murX + 32, murY - 12, 14, 14);

    rect(murX + 195, murY + 8, 65, height - murY + 120);
    rect(murX + 215, murY - 4, 14, 14);
    rect(murX + 240, murY - 4, 14, 14);

    beginShape();
    vertex(murX + 70, height + 120);
    vertex(murX + 70, murY + 4);
    vertex(murX + 95, murY + 26);
    vertex(murX + 120, murY + 38);
    vertex(murX + 145, murY + 44);
    vertex(murX + 172, murY + 30);
    vertex(murX + 198, murY + 12);
    vertex(murX + 198, height + 120);
    endShape(CLOSE);

    let pulsBreche = 0.6 + 0.4 * sin(this.temps * 60 * 0.1);
    fill(220, 55, 20, 110 * pulsBreche);
    ellipse(murX + 140, murY + 42, 75, 16);

    fill(couleurPierre);
    rectMode(CENTER);
    for (let d of this.decombresMur) {
      push();
      translate(d.x, d.y);
      rotate(d.angle);
      rect(0, 0, d.w, d.h, 2);
      pop();
    }
    rectMode(CORNER);

    stroke(couleurPierre);
    strokeWeight(2.5);
    line(murX + 108, murY + 32, murX + 96, murY - 16);
    noStroke();
    fill(145, 32, 35, 210);
    triangle(murX + 96, murY - 16, murX + 98, murY - 6, murX + 112 + sin(this.temps * 60 * 0.08) * 3, murY - 8);

    pop();
  }

  _dessinerForetOmbraneEnvahissante(emprise) {
    push();

    let couleurArbres = lerpColor(color(10, 9, 16), color(6, 5, 10), emprise);
    fill(couleurArbres);
    rectMode(CORNER);

    let arbresX = [-230, -175, -120, -65, -15, 35, 95, 155, 225];
    let arbresH = [180, 150, 200, 165, 135, 160, 190, 145, 125];
    for (let i = 0; i < arbresX.length; i++) {
      let ax = arbresX[i];
      let ah = arbresH[i];
      let ay = 445;
      rect(ax - 7, ay - ah, 14, ah + 35);
      triangle(ax - 35, ay - ah + 45, ax, ay - ah - 25, ax + 35, ay - ah + 45);
      triangle(ax - 28, ay - ah + 15, ax, ay - ah - 45, ax + 28, ay - ah + 15);
    }

    ellipse(-150, 455, 140, 55);
    ellipse(-45, 458, 120, 48);
    ellipse(65, 460, 110, 42);

    for (let yx of this.yeuxOmbrane) {
      if (this.temps >= yx.apparitionT) {
        let opaciteYeux = constrain(map(this.temps, yx.apparitionT, yx.apparitionT + 1.1, 0, 240), 0, 240);
        let avanceX = min(140, max(0, (this.temps - yx.apparitionT) * 7.5));
        let clignement = sin(this.temps * 60 * 0.09 + yx.apparitionT * 3) > 0.96 ? 1.5 : 6;

        fill(yx.couleur[0], yx.couleur[1], yx.couleur[2], opaciteYeux * 0.25);
        ellipse(yx.x - 9 + avanceX, yx.y, 18, 12);
        ellipse(yx.x + 9 + avanceX, yx.y, 18, 12);

        fill(yx.couleur[0], yx.couleur[1], yx.couleur[2], opaciteYeux);
        ellipse(yx.x - 9 + avanceX, yx.y, 10, clignement);
        ellipse(yx.x + 9 + avanceX, yx.y, 10, clignement);
      }
    }

    pop();
  }

  _dessinerCorbeaux(dtFrames) {
    push();
    stroke(12, 8, 14, 235);
    strokeWeight(2.6);
    noFill();

    for (let c of this.corbeaux) {
      c.x += c.vitesse * dtFrames;
      if (c.x > width + 260) {
        c.x = -260;
      }
      let s = c.echelle;
      let battement = sin(this.temps * 60 * 0.17 + c.phaseAile) * 8 * s;
      let cy = c.y + sin(this.temps * 60 * 0.04 + c.phaseAile) * 7;

      let x0 = c.x - 11 * s, y0 = cy - battement;
      let cx1 = c.x - 4 * s, cy1 = cy - 5 * s;
      let x1 = c.x, y1 = cy;
      bezier(
        x0, y0,
        x0 + (2 / 3) * (cx1 - x0), y0 + (2 / 3) * (cy1 - y0),
        x1 + (2 / 3) * (cx1 - x1), y1 + (2 / 3) * (cy1 - y1),
        x1, y1
      );

      let cx2 = c.x + 4 * s, cy2 = cy - 5 * s;
      let x2 = c.x + 11 * s, y2 = cy - battement;
      bezier(
        x1, y1,
        x1 + (2 / 3) * (cx2 - x1), y1 + (2 / 3) * (cy2 - y1),
        x2 + (2 / 3) * (cx2 - x2), y2 + (2 / 3) * (cy2 - y2),
        x2, y2
      );
    }
    pop();
  }

  _estDansZone(mx, my, cx, cy, w, h) {
    if (typeof verifContact === "function") {
      return verifContact(mx, my, 0, 0, cx, cy, w, h);
    }
    return mx > cx - w / 2 && mx < cx + w / 2 && my > cy - h / 2 && my < cy + h / 2;
  }

  _dessinerBoutonPasser(libelle = "Passer  »", btnW = 155) {
    let btnX = width - (btnW / 2) - 24;
    let btnY = height - 26;
    let btnH = 32;
    let survol = this._estDansZone(mouseX, mouseY, btnX, btnY, btnW, btnH);

    cursor(survol ? HAND : ARROW);

    push();
    rectMode(CENTER);
    textAlign(CENTER, CENTER);
    textFont("sans-serif");

    fill(survol ? color(68, 24, 24, 235) : color(22, 14, 18, 215));
    stroke(survol ? color(245, 110, 95) : color(185, 55, 50, 175));
    strokeWeight(survol ? 2 : 1.2);
    rect(btnX, btnY, btnW, btnH, 6);

    noStroke();
    fill(survol ? color(255, 220, 210) : color(230, 195, 190));
    textSize(13);
    text(libelle, btnX, btnY);
    pop();
  }

  // Pop-up récapitulatif des statistiques (affiché après le défilement des crédits)
  _afficherBilanDefaite(dtFrames) {
    this.animStatsProgression = min(1, this.animStatsProgression + 0.022 * dtFrames);
    let ease = this._easeInOutCubic(this.animStatsProgression);
    let popScale = lerp(0.92, 1, this._easeOutBack(this.animStatsProgression));

    push();
    translate(width / 2, height / 2);
    scale(popScale);
    translate(-width / 2, -height / 2);

    rectMode(CENTER);
    textAlign(CENTER, CENTER);

    let panX = width / 2;
    let panY = height / 2;
    let panW = 740;
    let panH = 470;

    noStroke();
    fill(0, 0, 0, 165 * ease);
    rect(panX + 6, panY + 8, panW, panH, 16);

    fill(16, 10, 16, 236 * ease);
    rect(panX, panY, panW, panH, 16);

    noFill();
    stroke(195, 55, 50, 230 * ease);
    strokeWeight(2.5);
    rect(panX, panY, panW, panH, 16);

    stroke(235, 110, 90, 85 * ease);
    strokeWeight(1);
    rect(panX, panY, panW - 14, panH - 14, 11);

    fill(215, 65, 55, 220 * ease);
    noStroke();
    let coinsX = [panX - panW / 2 + 18, panX + panW / 2 - 18];
    let coinsY = [panY - panH / 2 + 18, panY + panH / 2 - 18];
    for (let cx of coinsX) {
      for (let cy of coinsY) {
        quad(cx, cy - 6, cx + 6, cy, cx, cy + 6, cx - 6, cy);
      }
    }

    textFont("Georgia");
    fill(220, 45, 40, 60 * ease);
    textSize(46);
    text("DÉFAITE...", panX, panY - 186);

    fill(235, 75, 65, 255 * ease);
    textSize(44);
    text("DÉFAITE...", panX, panY - 188);

    fill(215, 190, 185, 225 * ease);
    textSize(15);
    text("LE ROYAUME DE LANSAM EST TOMBÉ AUX MAINS D'OMBRANE", panX, panY - 148);

    stroke(195, 55, 50, 165 * ease);
    strokeWeight(1.2);
    line(panX - 260, panY - 128, panX + 260, panY - 128);

    noStroke();
    textAlign(CENTER, CENTER);
    textFont("Georgia");

    fill(220, 55, 45, 55 * ease);
    textSize(44);
    text("LANSAM", panX, panY - 62);

    fill(0, 0, 0, 180 * ease);
    textSize(42);
    text("LANSAM", panX + 2, panY - 61);

    fill(235, 195, 175, 255 * ease);
    textSize(42);
    text("LANSAM", panX, panY - 63);

    let totalVagues = typeof CONFIG_VAGUES !== "undefined" ? CONFIG_VAGUES.length : 8;
    let vagueAnim = round(this.stats.vagueAtteinte * ease);
    let tourellesAnim = round(this.stats.tourellesConstruites * ease);
    let piecesAnim = round(this.stats.pieces * ease);
    let mineraisAnim = round((this.stats.acier + this.stats.diamant) * ease);

    let cartes = [
      {
        label: "VAGUE ATTEINTE",
        valeur: this.stats.vagueAtteinte > totalVagues ? ("" + vagueAnim) : (vagueAnim + " / " + totalVagues),
        couleur: [240, 95, 85]
      },
      {
        label: "TOURELLES ÉRIGÉES",
        valeur: "" + tourellesAnim,
        couleur: [145, 210, 165]
      },
      {
        label: "TRÉSOR AMASSÉ",
        valeur: piecesAnim + " ⛁",
        couleur: [245, 195, 95]
      },
      {
        label: "MINERAIS EXTRAITS",
        valeur: mineraisAnim + " ◆",
        couleur: [135, 195, 245]
      }
    ];

    let cardW = 152;
    let cardH = 88;
    let startCardX = panX - 252;
    let cardY = panY + 46;

    for (let i = 0; i < cartes.length; i++) {
      let cx = startCardX + i * 168;
      let c = cartes[i];

      rectMode(CENTER);
      fill(26, 18, 26, 228 * ease);
      stroke(195, 55, 50, 115 * ease);
      strokeWeight(1.2);
      rect(cx, cardY, cardW, cardH, 8);

      noStroke();
      textAlign(CENTER, CENTER);
      textFont("sans-serif");
      fill(195, 175, 180, 215 * ease);
      textSize(10.5);
      text(c.label, cx, cardY - 22);

      textFont("Georgia");
      fill(c.couleur[0], c.couleur[1], c.couleur[2], 255 * ease);
      textSize(19);
      text(c.valeur, cx, cardY + 10);
    }

    textAlign(CENTER, CENTER);
    textFont("Georgia");
    fill(185, 165, 165, 190 * ease);
    textSize(13);
    text("Une création de Azorio  •  Batniplayer  •  Livolant", panX, panY + 118);

    let btnRevoirX = panX - 215;
    let btnCreditsX = panX;
    let btnRejouerX = panX + 215;
    let btnY = panY + 174;
    let btnSideW = 195;
    let btnMidW = 175;
    let btnH = 48;

    let actifBoutons = this.animStatsProgression > 0.6;
    let survolRevoir = actifBoutons && this._estDansZone(mouseX, mouseY, btnRevoirX, btnY, btnSideW, btnH);
    let survolCredits = actifBoutons && this._estDansZone(mouseX, mouseY, btnCreditsX, btnY, btnMidW, btnH);
    let survolRejouer = actifBoutons && this._estDansZone(mouseX, mouseY, btnRejouerX, btnY, btnSideW, btnH);

    cursor((survolRevoir || survolCredits || survolRejouer) ? HAND : ARROW);

    rectMode(CENTER);
    if (survolRevoir) {
      noStroke();
      fill(185, 145, 165, 35);
      rect(btnRevoirX, btnY, btnSideW + 12, btnH + 12, 10);
    }
    fill(survolRevoir ? color(48, 34, 48, 245) : color(30, 22, 32, 235));
    stroke(survolRevoir ? color(215, 180, 195) : color(155, 125, 140, 190));
    strokeWeight(survolRevoir ? 2.5 : 1.6);
    rect(btnRevoirX, btnY, btnSideW, btnH, 8);

    noStroke();
    textFont("Georgia");
    textSize(16);
    fill(survolRevoir ? color(245, 225, 235) : color(205, 185, 195));
    text("Revoir l'histoire", btnRevoirX, btnY);

    if (survolCredits) {
      noStroke();
      fill(215, 95, 85, 35);
      rect(btnCreditsX, btnY, btnMidW + 12, btnH + 12, 10);
    }
    fill(survolCredits ? color(58, 26, 34, 245) : color(36, 18, 24, 235));
    stroke(survolCredits ? color(245, 130, 115) : color(185, 75, 70, 190));
    strokeWeight(survolCredits ? 2.5 : 1.6);
    rect(btnCreditsX, btnY, btnMidW, btnH, 8);

    noStroke();
    textSize(16);
    fill(survolCredits ? color(255, 210, 200) : color(225, 155, 145));
    text("Crédits", btnCreditsX, btnY);

    if (survolRejouer) {
      noStroke();
      fill(235, 65, 55, 55);
      rect(btnRejouerX, btnY, btnSideW + 14, btnH + 14, 10);
    }
    fill(survolRejouer ? color(105, 28, 28, 250) : color(68, 20, 22, 240));
    stroke(survolRejouer ? color(255, 125, 110) : color(205, 60, 55));
    strokeWeight(survolRejouer ? 3 : 2);
    rect(btnRejouerX, btnY, btnSideW, btnH, 8);

    noStroke();
    textSize(17);
    fill(survolRejouer ? color(255, 220, 210) : color(245, 155, 140));
    text("Réessayer", btnRejouerX, btnY);

    pop();
  }

  // Les crédits défilent de manière 100 % autonome : on ignore la molette
  gererMolette(event) {
    return this.actif && this.phase === "credits";
  }

  gererClic(mx, my) {
    if (!this.actif) return false;

    if (this.phase === "cinematique") {
      if (this.temps > 1.8 && !this.skipEnCours) {
        if (this._estDansZone(mx, my, width - 101.5, height - 26, 155, 32)) {
          jouerSonClic();
          this.skipEnCours = true;
          this.skipCible = "credits";
          return true;
        }
      }
      return true;
    } else if (this.phase === "credits") {
      if (!this.skipEnCours) {
        if (this._estDansZone(mx, my, width - 119, height - 26, 190, 32)) {
          jouerSonClic();
          this.skipEnCours = true;
          this.skipCible = "bilan";
          if (this.musique) {
            this.musique.arreterAvecFondu(1.0);
          }
          return true;
        }
      }
      return true;
    } else if (this.phase === "bilan") {
      if (this.animStatsProgression <= 0.6) return true;

      let panX = width / 2;
      let panY = height / 2;
      let btnRevoirX = panX - 215;
      let btnCreditsX = panX;
      let btnRejouerX = panX + 215;
      let btnY = panY + 174;
      let btnSideW = 195;
      let btnMidW = 175;
      let btnH = 48;

      if (this._estDansZone(mx, my, btnRevoirX, btnY, btnSideW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        this.revoirHistoire();
        return true;
      }

      if (this._estDansZone(mx, my, btnCreditsX, btnY, btnMidW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        this.demarrerCredits(true);
        return true;
      }

      if (this._estDansZone(mx, my, btnRejouerX, btnY, btnSideW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        if (typeof newGame === "function") {
          newGame();
        }
        return true;
      }
      return true;
    }
    return true;
  }

  gererTouche(kCode) {
    if (!this.actif) return false;

    if (this.phase === "cinematique" && this.temps > 1.8 && !this.skipEnCours) {
      if (kCode === 83 || kCode === 115 || kCode === 27) {
        this.skipEnCours = true;
        this.skipCible = "credits";
        return true;
      }
    } else if (this.phase === "credits" && !this.skipEnCours) {
      if (kCode === 83 || kCode === 115 || kCode === 27) {
        this.skipEnCours = true;
        this.skipCible = "bilan";
        if (this.musique) {
          this.musique.arreterAvecFondu(1.0);
        }
        return true;
      }
    } else if (this.phase === "bilan" && this.animStatsProgression > 0.6 && (kCode === 13 || kCode === ENTER || kCode === RETURN)) {
      cursor(ARROW);
      if (typeof newGame === "function") {
        newGame();
      }
      return true;
    }
    return false;
  }
}

// Alias de compatibilité (sketch.js instancie Defaite sous le nom defaiteJeu)
const DefaiteJeu = Defaite;